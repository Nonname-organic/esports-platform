"""大会ごとの参加の質問（tournaments.entry_form）と、その回答の確かめ（034）。DB は触らない。

entry_form の形:
  {"require_reading": bool,
   "questions": [{"id", "scope": team|member, "answered_by": participant|staff, "kind", "label", "help",
                  "required", "choices", "visibility": staff|public}],
   "rank_points": {"question_id", "points": {ランク: 点}, "team_cap": 上限 or None} or None}
回答は {質問の ID: 値}。質問を消しても回答はデータに残し、画面と書き出しに出さないだけにする。
"""
import re
import secrets
from typing import Annotated, Literal

from pydantic import BaseModel, Field, field_validator

from app.core.exceptions import BusinessRuleError, ForbiddenError, ValidationError
from app.core.ranks import RANK_ORDER

STYLES = ("competitive", "streamer")
Kind = Literal["text", "long_text", "url", "number", "choice", "multi_choice", "agree", "rank"]
_TEXT_MAX = {"text": 200, "long_text": 1000, "url": 500}
_URL = re.compile(r"^https?://[^\s<>\"']+$")
_INT = re.compile(r"^-?\d{1,9}$")
_CHOICE_KINDS = ("choice", "multi_choice")
# 作成画面のランク制限は日本語の表記で保存されている（例: ダイヤモンド1）
_JA_TIERS = {"アイアン": "Iron", "ブロンズ": "Bronze", "シルバー": "Silver", "ゴールド": "Gold",
             "プラチナ": "Platinum", "ダイヤモンド": "Diamond", "アセンダント": "Ascendant",
             "イモータル": "Immortal", "レディアント": "Radiant"}
_RANK_INDEX = {r: i for i, r in enumerate(RANK_ORDER)}


class Question(BaseModel):
    id: str | None = Field(default=None, pattern=r"^q_[0-9a-f]{8}$")  # 新しい質問は空（サーバーが振る）でもよい
    scope: Literal["team", "member"]
    answered_by: Literal["participant", "staff"] = "participant"
    kind: Kind
    label: str = Field(..., min_length=1, max_length=100)
    help: str = Field(default="", max_length=500)
    required: bool = False
    choices: list[Annotated[str, Field(min_length=1, max_length=50)]] = Field(default_factory=list, max_length=20)
    visibility: Literal["staff", "public"] = "staff"

    @field_validator("label", "help")
    @classmethod
    def _strip(cls, v: str) -> str:
        return v.strip()

    @field_validator("choices")
    @classmethod
    def _unique(cls, v: list[str]) -> list[str]:
        v = [c.strip() for c in v]
        if any(not c for c in v) or len(set(v)) != len(v):
            raise ValueError("選択肢は空にせず、同じものを 2 つ入れないでください")
        return v


class RankPoints(BaseModel):
    question_id: str
    points: dict[str, Annotated[int, Field(ge=0, le=1000)]] = Field(default_factory=dict)
    team_cap: int | None = Field(default=None, ge=0, le=100000)


class EntryForm(BaseModel):
    require_reading: bool = False
    questions: list[Question] = Field(default_factory=list, max_length=30)
    rank_points: RankPoints | None = None


def new_id() -> str:
    return f"q_{secrets.token_hex(4)}"


def _q(scope, answered_by, kind, label, *, required=False, choices=(), visibility="staff") -> dict:
    return {"id": new_id(), "scope": scope, "answered_by": answered_by, "kind": kind, "label": label, "help": "",
            "required": required, "choices": list(choices), "visibility": visibility}


def preset(style: str, *, game: str) -> dict:
    """大会を作るときのひな形。種類ごとの違いはここだけに持つ。"""
    qs = [_q("team", "participant", "agree", "ルールと確認事項に同意する", required=True),
          _q("team", "staff", "long_text", "運営メモ")]
    rank_points = None
    if style == "streamer":
        if game == "VALORANT":  # ランクの一覧があるのは VALORANT だけ
            rank = _q("member", "participant", "rank", "最高ランク", required=True)
            qs.append(rank)
            rank_points = {"question_id": rank["id"], "points": {}, "team_cap": None}
        qs += [_q("member", "participant", "choice", "区分", required=True,
                  choices=("配信者", "競技勢", "イラストレーター", "その他")),
               _q("member", "participant", "url", "配信先", visibility="public"),
               _q("member", "staff", "agree", "ランク確認済み")]
    else:
        qs.append(_q("team", "participant", "text", "代表の Discord ユーザー名", required=True))
    return {"require_reading": True, "questions": qs, "rank_points": rank_points}


def with_rank_points(form: dict | None, rank_points: dict, *, game: str, rank_restriction: dict | None) -> dict:
    """作成画面のポイント制をランクの質問に付ける。質問が無い種類なら、ランクと「ランク確認済み」を足す。"""
    if game != "VALORANT":
        raise ValidationError("ランクのポイントは VALORANT の大会で使えます")
    form = form or {"require_reading": False, "questions": [], "rank_points": None}
    qs = list(form["questions"])
    qid = (form.get("rank_points") or {}).get("question_id")
    if not any(q["id"] == qid and q["kind"] == "rank" for q in qs):
        label = "現在ランク" if (rank_restriction or {}).get("rank_type") == "current" else "最高ランク"
        rank = _q("member", "participant", "rank", label, required=True)
        qs += [rank, _q("member", "staff", "agree", "ランク確認済み")]
        qid = rank["id"]
    points = {to_rank(k) or k: v for k, v in rank_points["points"].items()}
    data = EntryForm(require_reading=form["require_reading"], questions=qs,
                     rank_points={"question_id": qid, "points": points, "team_cap": rank_points.get("team_cap")})
    # 知らないランクと、範囲の中で点数の無いランクは、管理画面で保存するときと同じに断る
    return normalize_form(data, old=None, answered_ids=set(), game=game, legacy=False,
                          rank_restriction=rank_restriction)


# ── ランク ────────────────────────────────────────────────────────────────

def to_rank(value: str | None) -> str | None:
    """"Diamond 1" と作成画面の "ダイヤモンド1" のどちらも RANK_ORDER の表記にする。知らない表記は None。"""
    if not value:
        return None
    if value in _RANK_INDEX:
        return value
    m = re.fullmatch(r"(\D+?)\s*([123])?", value.strip())
    tier = _JA_TIERS.get(m.group(1)) if m else None
    if tier == "Radiant":
        return "Radiant"
    if tier and m.group(2):
        return f"{tier} {m.group(2)}"
    return None


def rank_range(rank_restriction: dict | None) -> list[str]:
    """大会のランク制限の中のランク（下限・上限が無ければその端まで）。"""
    rr = rank_restriction or {}
    lo, hi = to_rank(rr.get("min_rank")), to_rank(rr.get("max_rank"))
    i = _RANK_INDEX[lo] if lo else 0
    j = _RANK_INDEX[hi] if hi else len(RANK_ORDER) - 1
    i, j = min(i, j), max(i, j)
    return RANK_ORDER[i:j + 1]


# ── 質問の設定 ────────────────────────────────────────────────────────────

def questions(form: dict | None, scope: str | None = None) -> list[dict]:
    return [q for q in (form or {}).get("questions") or [] if scope is None or q["scope"] == scope]


def normalize_form(data: EntryForm, *, old: dict | None, answered_ids: set[str], game: str,
                   legacy: bool, rank_restriction: dict | None) -> dict:
    """保存する前の確かめ。ID を振り、回答がある質問の形を守る。"""
    old_by_id = {q["id"]: q for q in questions(old)}
    seen: set[str] = set()
    out = []
    for q in data.questions:
        d = q.model_dump()
        if d["kind"] not in _CHOICE_KINDS:
            d["choices"] = []
        elif not d["choices"]:
            raise ValidationError(f"「{d['label']}」に選択肢を入れてください")
        if d["kind"] == "rank" and (game != "VALORANT" or d["scope"] != "member"):
            raise ValidationError("ランクの質問は、VALORANT の大会の選手への質問だけで使えます")
        if d["scope"] == "member" and legacy:
            raise BusinessRuleError("選手への質問は、名簿の方式の大会で使えます。名簿の方式に切り替えてください")
        if d["id"] is None:
            d["id"] = new_id()
        elif d["id"] in seen:
            raise ValidationError("同じ ID の質問が 2 つあります")
        elif d["id"] in answered_ids:
            prev = old_by_id.get(d["id"])
            if prev is None:
                raise ValidationError("消した質問の ID は使えません。新しい質問として足してください")
            if any(prev[k] != d[k] for k in ("kind", "scope", "answered_by")):
                raise BusinessRuleError(f"「{prev['label']}」には回答があるため、形式・対象・答える人を変えられません。"
                                        "新しい質問を足してください")
            if not set(prev["choices"]) <= set(d["choices"]):
                raise BusinessRuleError(f"「{prev['label']}」には回答があるため、選択肢は足すことだけができます")
        seen.add(d["id"])
        out.append(d)

    rank_points = None
    if data.rank_points is not None:
        rp = data.rank_points.model_dump()
        target = next((q for q in out if q["id"] == rp["question_id"]), None)
        if target is None or target["kind"] != "rank":
            raise ValidationError("ポイントの対象には、選手へのランクの質問を選んでください")
        unknown = [r for r in rp["points"] if r not in _RANK_INDEX]
        if unknown:
            raise ValidationError(f"知らないランクです: {', '.join(unknown)}")
        if rp["points"]:
            lacking = [r for r in rank_range(rank_restriction) if r not in rp["points"]]
            if lacking:
                raise ValidationError(f"ランク制限の中のランクに点数がありません: {', '.join(lacking)}（0 点も入れられます）")
        rank_points = rp
    return {"require_reading": data.require_reading, "questions": out, "rank_points": rank_points}


def visible_form(form: dict | None, *, staff: bool) -> dict:
    """運営でない人に返す形。運営の欄は、公開のものだけ見出しを返す。"""
    form = form or {"require_reading": False, "questions": [], "rank_points": None}
    if staff:
        return form
    return {**form, "questions": [q for q in questions(form)
                                  if q["answered_by"] == "participant" or q["visibility"] == "public"]}


# ── 回答 ──────────────────────────────────────────────────────────────────

def _bad(q: dict, message: str):
    return ValidationError(f"「{q['label']}」: {message}")


def clean_value(q: dict, value):
    """回答を確かめて、保存する値にする。空は None（未回答）。"""
    kind = q["kind"]
    if value is None or value == "" or value == []:
        return None
    if kind in _TEXT_MAX:
        if not isinstance(value, str):
            raise _bad(q, "文字で入れてください")
        v = value.strip()
        if len(v) > _TEXT_MAX[kind]:
            raise _bad(q, f"{_TEXT_MAX[kind]} 文字までです")
        if kind == "url" and v and not _URL.match(v):
            raise _bad(q, "http か https で始まる URL を入れてください")
        return v or None
    if kind == "number":
        if isinstance(value, str) and _INT.match(value.strip()):
            return int(value.strip())
        if isinstance(value, int) and not isinstance(value, bool) and abs(value) < 10**9:
            return value
        raise _bad(q, "整数を入れてください")
    if kind == "choice":
        if value not in q["choices"]:
            raise _bad(q, "選択肢から選んでください")
        return value
    if kind == "multi_choice":
        if not isinstance(value, list) or any(v not in q["choices"] for v in value):
            raise _bad(q, "選択肢から選んでください")
        return [c for c in q["choices"] if c in value]
    if kind == "agree":
        if not isinstance(value, bool):
            raise _bad(q, "はい・いいえで答えてください")
        return True if value else None
    assert kind == "rank"
    if value not in _RANK_INDEX:
        raise _bad(q, "ランクの一覧から選んでください")
    return value


def merge_answers(form: dict | None, scope: str, current: dict | None, incoming: dict | None, *,
                  staff: bool) -> dict:
    """incoming を確かめて current に重ねた回答を返す。参加者は運営の欄を書けない。"""
    by_id = {q["id"]: q for q in questions(form, scope)}
    result = dict(current or {})
    for qid, value in (incoming or {}).items():
        q = by_id.get(qid)
        if q is None:
            raise ValidationError("この大会に無い質問への回答があります。画面を読み込み直してください")
        if q["answered_by"] == "staff" and not staff:
            raise ForbiddenError("運営の欄は運営だけが書けます")
        v = clean_value(q, value)
        if v is None:
            result.pop(qid, None)
        else:
            result[qid] = v
    return result


def missing(form: dict | None, scope: str, answers: dict | None) -> list[str]:
    """参加者が答えていない必須の質問の見出し。"""
    answers = answers or {}
    return [q["label"] for q in questions(form, scope)
            if q["required"] and q["answered_by"] == "participant" and q["id"] not in answers]


def visible_answers(form: dict | None, scope: str, answers: dict | None, *, staff: bool,
                    public_only: bool = False) -> dict:
    """見せてよい回答だけ。消した質問の回答は誰にも返さない。"""
    by_id = {q["id"]: q for q in questions(form, scope)}
    return {k: v for k, v in (answers or {}).items() if k in by_id and (
        by_id[k]["visibility"] == "public"
        or (not public_only and (staff or by_id[k]["answered_by"] == "participant")))}


def changed_labels(form: dict | None, scope: str, before: dict, after: dict) -> tuple[dict, dict]:
    """監査に残す差分（見出しをキーにする）。"""
    labels = {q["id"]: q["label"] for q in questions(form, scope)}
    keys = [k for k in labels if before.get(k) != after.get(k)]
    return ({labels[k]: before.get(k) for k in keys}, {labels[k]: after.get(k) for k in keys})


# ── ポイント ──────────────────────────────────────────────────────────────

def rank_question_id(form: dict | None) -> str | None:
    rp = (form or {}).get("rank_points") or {}
    qid = rp.get("question_id")
    return qid if any(q["id"] == qid and q["kind"] == "rank" for q in questions(form, "member")) else None


def points_of(form: dict | None, answers: dict | None) -> int | None:
    """選手の点数。ポイントを使わない大会と、表に無いランクは None。答えていなければ 0。"""
    qid = rank_question_id(form)
    table = ((form or {}).get("rank_points") or {}).get("points") or {}
    if qid is None or not table:
        return None
    rank = (answers or {}).get(qid)
    return 0 if rank is None else table.get(rank)


def team_cap(form: dict | None) -> int | None:
    if rank_question_id(form) is None:
        return None
    return ((form or {}).get("rank_points") or {}).get("team_cap")


def check_rank(form: dict | None, rank_restriction: dict | None, answers: dict, *, others: int) -> None:
    """参加者が回答を変えるときだけ呼ぶ。範囲の外と、上限を超える合計を断る（運営の修正では呼ばない）。"""
    qid = rank_question_id(form)
    if qid is None:
        return
    rank = answers.get(qid)
    allowed = rank_range(rank_restriction)
    if rank is not None and rank not in allowed:
        raise BusinessRuleError(f"この大会に出られるランクは {allowed[0]} 〜 {allowed[-1]} です")
    table = (form.get("rank_points") or {}).get("points") or {}
    if not table:
        return
    mine = points_of(form, answers)
    if mine is None:
        raise BusinessRuleError("このランクの点数が決まっていません。主催者に連絡してください")
    cap = team_cap(form)
    if cap is not None and others + mine > cap:
        raise BusinessRuleError(f"このチームの合計は {others} 点です。あなたの {mine} 点を足すと、上限の {cap} 点を超えます")
