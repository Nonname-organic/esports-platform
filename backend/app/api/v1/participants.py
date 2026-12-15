"""034 の API: 大会ごとの参加の質問、チームの回答の修正、運営用の参加者一覧と CSV。"""
import uuid
from typing import Any

from fastapi import APIRouter, Query
from fastapi.responses import Response as RawResponse
from pydantic import BaseModel, Field

from app.core.dependencies import Cache, CurrentUser, DBSession, OptionalUser
from app.schemas.common import Response
from app.services.entry_form import EntryForm
from app.services.participants import ParticipantService

router = APIRouter(tags=["参加者の情報"])


class EntryFormBody(EntryForm):
    style: str | None = Field(default=None, pattern="^(competitive|streamer)$")


class AnswersBody(BaseModel):
    answers: dict[str, Any] = Field(default_factory=dict)


@router.get("/tournaments/{tournament_id}/entry-form", response_model=Response[dict[str, Any]])
async def get_entry_form(tournament_id: uuid.UUID, db: DBSession, cache: Cache, current_user: OptionalUser):
    """参加の質問。運営の欄は、運営（主催者・info・registrations・lineups）にだけ返す（公開の欄を除く）。"""
    return Response(data=await ParticipantService(db, cache).get_form(tournament_id, current_user))


@router.put("/tournaments/{tournament_id}/entry-form", response_model=Response[dict[str, Any]])
async def put_entry_form(tournament_id: uuid.UUID, data: EntryFormBody, db: DBSession, cache: Cache,
                         current_user: CurrentUser):
    """質問・読み方の必須・ランクのポイントを、まるごと置き換える（主催者・info）。"""
    form = EntryForm.model_validate(data.model_dump(exclude={"style"}))
    return Response(data=await ParticipantService(db, cache).save_form(tournament_id, form, data.style,
                                                                       current_user))


@router.put("/tournaments/{tournament_id}/registrations/{registration_id}/answers",
            response_model=Response[dict[str, Any]])
async def put_team_answers(tournament_id: uuid.UUID, registration_id: uuid.UUID, data: AnswersBody,
                           db: DBSession, cache: Cache, current_user: CurrentUser):
    """チームへの質問の回答を直す。代表は名簿の固定まで、registrations のスタッフはいつでも。"""
    return Response(data=await ParticipantService(db, cache).update_team_answers(
        tournament_id, registration_id, data.answers, current_user))


@router.get("/tournaments/{tournament_id}/participants", response_model=Response[dict[str, Any]])
async def list_participants(tournament_id: uuid.UUID, db: DBSession, cache: Cache, current_user: CurrentUser):
    """運営用の参加者一覧（主催者・registrations・lineups）。全件を 1 回で返す。"""
    return Response(data=await ParticipantService(db, cache).listing(tournament_id, current_user))


@router.get("/tournaments/{tournament_id}/participants.csv")
async def export_participants(
    tournament_id: uuid.UUID, db: DBSession, cache: Cache, current_user: CurrentUser,
    status: str | None = Query(default=None, max_length=100, description="カンマ区切り（pending,approved など）"),
    checked_in: bool | None = Query(default=None),
    unanswered: bool = Query(default=False),
    over_cap: bool = Query(default=False),
    q: str | None = Query(default=None, max_length=100),
):
    """一覧の CSV（主催者・registrations）。画面の絞り込みのまま書き出す。UTF-8（BOM 付き）。"""
    statuses = {s.strip() for s in status.split(",") if s.strip()} if status else None
    filename, body = await ParticipantService(db, cache).export_csv(
        tournament_id, current_user, statuses=statuses, checked_in=checked_in, unanswered=unanswered,
        over_cap=over_cap, q=q)
    return RawResponse(content=body.encode("utf-8"), media_type="text/csv; charset=utf-8", headers={
        "Content-Disposition": f'attachment; filename="{filename}"', "Cache-Control": "no-store"})
