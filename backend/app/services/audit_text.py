"""監査ログを人が読める日本語にする（ADR-0012）。

DomainEvent の before / after は、コードのキー（status・player_id …）と内部の値のまま残る。
画面にはそれをそのまま出さず、ここで「項目: 値」を並べた日本語の 1 行にする。ID は人が見て
分かる名前（選手は Riot ID、チームと大会は名前）に置き換え、名前にできない内部の ID は出さない。
"""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Iterable, Optional

ACTION_LABEL: dict[str, str] = {
    "team.created": "チーム作成",
    "team.updated": "チーム編集",
    "team.logo.changed": "ロゴ変更",
    "team.banner.changed": "バナー変更",
    "team.member.added": "メンバー追加",
    "team.member.removed": "メンバー削除",
    "team.member.role_changed": "ロール変更",
    "team.owner.changed": "オーナー変更",
    "team.member.invited": "メンバー招待",
    "team.member.invitation_accepted": "招待の承諾",
    "team.member.invitation_declined": "招待の辞退",
    "team.member.invitation_cancelled": "招待の取り消し",
    "team.member.confirmed": "所属の確認",
    "team.member.rejected": "所属の否認",
    "team.achievement.updated": "実績の更新",
    "player.team.joined": "チーム加入",
    "tournament.created": "大会作成",
    "tournament.updated": "大会編集",
    "tournament.published": "大会公開",
    "tournament.unpublished": "大会の非公開",
    "tournament.status.changed": "ステータス変更",
    "tournament.bracket.generated": "ブラケット生成",
    "tournament.bracket.deleted": "ブラケット削除",
    "tournament.match.result_updated": "試合結果の更新",
    "tournament.registration.approved": "参加承認",
    "tournament.registration.rejected": "参加却下",
    "tournament.registration.withdrawn": "参加辞退",
    "tournament.checkin.performed": "チェックイン",
    "tournament.completed": "大会完了",
    "tournament.roster.changed": "名簿の変更",
    "tournament.roster_mode.changed": "名簿方式の切り替え",
    "tournament.staff.invited": "スタッフ招待",
    "tournament.staff.changed": "スタッフ変更",
    "tournament.entry_form.updated": "参加の質問の変更",
    "tournament.answers.updated": "回答の変更",
    "tournament.participants.exported": "参加者一覧の書き出し",
    "match.lineup.changed": "出場登録の変更",
    "match.forfeit.recorded": "不戦勝の記録",
    "match.substitution.requested": "交代の申請",
    "match.substitution.decided": "交代の判断",
    "match.participation.disputed": "出場の異議",
    "match.participation.dispute_resolved": "異議の裁定",
    "admin.correction.applied": "管理者の訂正",
    "user.status.changed": "利用状態の変更",
    "user.role.changed": "ロール変更",
}

# 値が ID のキー。names で名前に置き換える（名前にできなければ出さない）
ID_KEYS = {"player_id", "team_id", "winner_id", "tournament_id",
           "invitation_id", "membership_id", "entry_id", "dispute_id"}
# 招待・所属・名簿・異議の ID は選手を指す。player_id と一緒に来たら同じ選手なので出さない
PLAYER_ALIASES = ("invitation_id", "membership_id", "entry_id", "dispute_id")
# 人が見ても意味のない内部の ID
HIDDEN_KEYS = {"registration_id", "substitution_id", "correction_id"}

FIELD_LABEL: dict[str, str] = {
    "player_id": "選手", "invitation_id": "選手", "membership_id": "選手", "entry_id": "選手",
    "dispute_id": "選手", "team_id": "チーム", "winner_id": "勝者", "tournament_id": "大会",
    "user": "ユーザー", "status": "状態", "role": "ロール", "is_active": "利用状態",
    "via": "経路", "kind": "種類", "scope": "操作した立場", "source": "操作した立場",
    "action": "操作", "reason": "理由", "started": "試合", "auto_approved": "承認",
    "lottery": "抽選", "permissions": "任せた操作", "roster_mode": "名簿方式",
    "default_slot": "既定の役目", "starters": "先発", "bench": "控え", "game_number": "マップ",
    "short_reason": "人数不足の理由", "teams": "チーム数", "rows": "行数", "questions": "質問数",
    "require_reading": "読み方の入力", "style": "大会の種類", "filters": "絞り込み",
    "was_forfeit": "不戦", "consent": "同意", "added": "追加", "removed": "削除",
    "q": "検索語",
    # チーム・大会の項目
    "name": "名前", "tag": "タグ", "game": "ゲーム", "format": "形式", "name_reading": "読み方",
    "description": "説明", "country": "国", "logo_url": "ロゴ", "banner_url": "バナー",
    "twitter_handle": "X（Twitter）", "stats_public": "成績の公開", "max_teams": "定員",
    "min_teams": "最少チーム数", "rules": "ルール", "prize_pool": "賞金", "prize_currency": "賞金の通貨",
    "is_public": "公開", "require_check_in": "チェックイン",
    "require_team_membership": "チーム所属", "approval_mode": "参加の決め方",
    "lineup_size": "出場人数", "roster_max": "名簿の上限", "subtitle": "サブタイトル",
    "thumbnail_url": "サムネイル", "season": "シーズン", "split": "スプリット", "tier": "ティア",
    "visibility": "公開範囲", "seeding_type": "シード", "age_restriction": "年齢制限",
    "region_restriction": "地域制限", "rank_restriction": "ランク制限", "attachments": "添付資料",
    "registration_start_at": "受付開始", "registration_end_at": "受付終了",
    "check_in_start_at": "チェックイン開始", "check_in_end_at": "チェックイン終了",
    "start_at": "開始日時", "end_at": "終了日時", "bracket_theme": "ブラケットのデザイン",
}

_STATUS = {
    # 大会
    "draft": "下書き", "registration_open": "参加受付中", "registration_closed": "受付終了",
    "check_in": "チェックイン", "ongoing": "開催中", "completed": "終了", "cancelled": "中止",
    # 参加申請・招待・名簿・スタッフ・交代・異議
    "pending": "審査中", "approved": "承認", "rejected": "却下", "withdrawn": "辞退",
    "waitlisted": "補欠", "invited": "招待中", "accepted": "承諾", "declined": "辞退",
    "removed": "外れた", "requested": "申請中", "open": "裁定待ち", "upheld": "認めた",
    "dismissed": "退けた",
}
_MEMBER_ROLE = {"captain": "キャプテン", "player": "プレイヤー", "substitute": "補欠",
                "coach": "コーチ", "analyst": "アナリスト"}
_USER_ROLE = {"admin": "管理者", "organizer": "主催者", "team_manager": "チーム管理者",
              "player": "選手", "viewer": "閲覧者"}
_SCOPE = {"team": "チーム", "organizer": "主催者", "admin": "管理者", "default": "名簿の既定"}
VALUE_LABEL: dict[str, dict[str, str]] = {
    "status": _STATUS,
    "via": {"invitation": "招待"},
    "kind": {"between_maps": "マップの間の交代", "mid_map": "マップの途中の交代", "fill": "補充",
             "membership_unreject": "所属の否認の取り消し", "roster_change": "名簿の訂正",
             "lineup_change": "出場登録の訂正", "match_reopen": "試合のやり直し",
             "registration_change": "参加の訂正", "result_change": "結果の訂正",
             "stats_change": "成績の訂正", "substitution_change": "交代の訂正"},
    "scope": _SCOPE, "source": _SCOPE,
    "action": {"added": "追加", "locked": "固定"},
    "roster_mode": {"legacy": "旧方式", "roster": "名簿"},
    "default_slot": {"starter": "先発", "bench": "控え"},
    "approval_mode": {"manual": "主催者が承認", "auto": "先着順", "lottery": "抽選"},
    "format": {"single_elimination": "シングルエリミネーション",
               "double_elimination": "ダブルエリミネーション",
               "round_robin": "ラウンドロビン", "swiss": "スイス式"},
    "visibility": {"public": "公開", "unlisted": "限定公開", "private": "非公開"},
    "seeding_type": {"auto": "自動", "manual": "手動"},
    "style": {"competitive": "競技", "streamer": "配信者向け"},
    "permissions": {"matches": "試合の運営", "lineups": "出場登録と交代", "registrations": "参加申請の審査",
                    "bracket": "ブラケット", "info": "大会情報の編集", "status": "大会の状態の変更"},
}
BOOL_LABEL: dict[str, tuple[str, str]] = {
    "is_active": ("利用中", "停止中"), "is_public": ("公開", "非公開"), "stats_public": ("公開", "非公開"),
    "auto_approved": ("自動", "手動"), "lottery": ("当選", "落選"), "started": ("開始後", "開始前"),
    "require_check_in": ("必須", "なし"), "require_team_membership": ("必須", "なし"),
    "require_reading": ("必須", "任意"),
}
_MAX_TEXT = 30
_JST = timezone(timedelta(hours=9))


def _as_uuid(v: Any) -> Optional[uuid.UUID]:
    try:
        return uuid.UUID(str(v))
    except (ValueError, TypeError, AttributeError):
        return None


def _flatten(before: dict, after: dict) -> tuple[dict, dict]:
    """名簿の変更は after の中に before / after を入れ子で持つ。外の before / after に並べ直す。"""
    if isinstance(after.get("before"), dict) and isinstance(after.get("after"), dict):
        inner_b, inner_a = after["before"], after["after"]
        after = {k: v for k, v in after.items() if k not in ("before", "after")}
        return {**before, **inner_b}, {**after, **inner_a}
    return before, after


def referenced_ids(payloads: Iterable[Optional[dict]]) -> set[uuid.UUID]:
    """名前に置き換える ID（ID のキーの値と、{チームの ID: 人数} のような辞書のキー）を集める。"""
    out: set[uuid.UUID] = set()

    def walk(d: dict) -> None:
        for k, v in d.items():
            if k in ID_KEYS and (u := _as_uuid(v)):
                out.add(u)
            elif isinstance(v, dict):
                out.update(u for u in map(_as_uuid, v) if u)
                walk(v)

    for p in payloads:
        if isinstance(p, dict):
            walk(p)
    return out


def _value(key: str, v: Any, action: str, names: dict[str, str]) -> Optional[str]:
    """1 つの値を日本語にする。None は出さない（名前にできない ID など）。"""
    if v is None or v == "":
        return "—"
    if key in ID_KEYS:
        return names.get(str(v))
    if isinstance(v, bool):
        yes, no = BOOL_LABEL.get(key, ("はい", "いいえ"))
        return yes if v else no
    if isinstance(v, list):
        items = [_value(key, x, action, names) for x in v]
        return "・".join(i for i in items if i) or "なし"
    if isinstance(v, dict):
        parts = []
        for k, x in v.items():
            label = names.get(str(k)) or FIELD_LABEL.get(k)
            shown = _value(k, x, action, names)
            if label and shown:
                parts.append(f"{label} {shown}")
        return "、".join(parts) or None
    if key == "role":
        return (_USER_ROLE if action.startswith("user.") else _MEMBER_ROLE).get(str(v), str(v))
    if key in VALUE_LABEL:
        return VALUE_LABEL[key].get(str(v), str(v))
    s = str(v)
    if key.endswith("_at"):
        try:
            return datetime.fromisoformat(s).astimezone(_JST).strftime("%Y/%m/%d %H:%M")
        except ValueError:
            pass
    return s if len(s) <= _MAX_TEXT else s[:_MAX_TEXT] + "…"


def summarize(action: str, before: Optional[dict], after: Optional[dict], names: dict[str, str],
              fields: Optional[list] = None) -> Optional[str]:
    """変わった項目を「項目: 前 → 後」、記録だけの項目を「項目: 値」にして / でつなぐ。"""
    before, after = _flatten(dict(before or {}), dict(after or {}))
    # JSONB はキーの順を保たないので、FIELD_LABEL の順（人・チーム → 状態 → その他）に並べる
    order = {k: i for i, k in enumerate(FIELD_LABEL)}
    keys = sorted(dict.fromkeys([*before, *after]), key=lambda k: order.get(k, len(order)))
    has_player = "player_id" in keys
    parts: list[str] = []
    for k in keys:
        if k in HIDDEN_KEYS or (has_player and k in PLAYER_ALIASES):
            continue
        label = FIELD_LABEL.get(k, k)
        if k in before and k in after:
            if before[k] == after[k]:
                continue
            b, a = _value(k, before[k], action, names), _value(k, after[k], action, names)
            if b or a:
                parts.append(f"{label}: {b or '—'} → {a or '—'}")
            continue
        v = after.get(k) if k in after else before.get(k)
        shown = None if v is None else _value(k, v, action, names)
        if shown:
            parts.append(f"{label}: {shown}" if k in after else f"{label}: {shown} → —")
    if not parts and fields:
        # 日時など before / after に残していない項目だけを保存したとき
        parts.append("保存した項目: " + "、".join(FIELD_LABEL.get(f, f) for f in fields))
    return " / ".join(parts) or None
