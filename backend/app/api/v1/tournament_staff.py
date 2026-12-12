"""大会スタッフの API: 招待・権限の変更・外す・やめる、招待への返事、画面の出し分け用の自分の権限。"""
import uuid
from typing import Any, Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.core.dependencies import Cache, CurrentUser, DBSession
from app.schemas.common import Response
from app.services.tournament_staff import TournamentStaffService

router = APIRouter(tags=["大会スタッフ"])

Permission = Literal["matches", "lineups", "registrations", "bracket", "info", "status"]


class StaffInviteBody(BaseModel):
    username: str = Field(..., min_length=1, max_length=50)
    permissions: list[Permission] = Field(default_factory=lambda: ["matches"], min_length=1, max_length=6)


class StaffPermissionsBody(BaseModel):
    permissions: list[Permission] = Field(..., min_length=1, max_length=6)


def _staff(row, user=None) -> dict[str, Any]:
    return {"id": str(row.id), "tournament_id": str(row.tournament_id), "user_id": str(row.user_id),
            "username": user.username if user else None, "avatar_url": user.avatar_url if user else None,
            "status": row.status, "permissions": row.permissions, "created_at": row.created_at,
            "responded_at": row.responded_at}


@router.get("/tournaments/{tournament_id}/staff", response_model=Response[list[dict[str, Any]]])
async def list_staff(tournament_id: uuid.UUID, db: DBSession, cache: Cache, current_user: CurrentUser):
    rows = await TournamentStaffService(db, cache).list_staff(tournament_id, current_user)
    return Response(data=[_staff(r, u) for r, u in rows])


@router.post("/tournaments/{tournament_id}/staff", response_model=Response[dict[str, Any]], status_code=201)
async def invite_staff(tournament_id: uuid.UUID, data: StaffInviteBody, db: DBSession, cache: Cache,
                       current_user: CurrentUser):
    row, user = await TournamentStaffService(db, cache).invite(tournament_id, data.username, data.permissions,
                                                              current_user)
    return Response(data=_staff(row, user))


@router.patch("/tournaments/{tournament_id}/staff/{staff_id}", response_model=Response[dict[str, Any]])
async def update_staff(tournament_id: uuid.UUID, staff_id: uuid.UUID, data: StaffPermissionsBody, db: DBSession,
                       cache: Cache, current_user: CurrentUser):
    row = await TournamentStaffService(db, cache).update_permissions(tournament_id, staff_id, data.permissions,
                                                                    current_user)
    return Response(data=_staff(row))


@router.delete("/tournaments/{tournament_id}/staff/{staff_id}", status_code=204)
async def remove_staff(tournament_id: uuid.UUID, staff_id: uuid.UUID, db: DBSession, cache: Cache,
                       current_user: CurrentUser) -> None:
    """主催者・管理者は外す（招待の取り消しも）。本人ならスタッフをやめる。"""
    await TournamentStaffService(db, cache).remove(tournament_id, staff_id, current_user)


@router.get("/tournaments/{tournament_id}/my-permissions", response_model=Response[dict[str, Any]])
async def my_permissions(tournament_id: uuid.UUID, db: DBSession, cache: Cache, current_user: CurrentUser):
    return Response(data=await TournamentStaffService(db, cache).my_permissions(tournament_id, current_user))


@router.get("/me/staff-assignments", response_model=Response[list[dict[str, Any]]])
async def my_staff_assignments(db: DBSession, cache: Cache, current_user: CurrentUser):
    """自分あての招待（invited）と、担当している大会（accepted）。"""
    rows = await TournamentStaffService(db, cache).mine(current_user)
    return Response(data=[{**_staff(r), "tournament_name": t.name, "tournament_status": t.status.value,
                           "game": t.game.value} for r, t in rows])


@router.post("/staff-invitations/{staff_id}/{action}", response_model=Response[dict[str, Any]])
async def respond_staff_invitation(staff_id: uuid.UUID, action: Literal["accept", "decline"], db: DBSession,
                                   cache: Cache, current_user: CurrentUser):
    row = await TournamentStaffService(db, cache).respond(staff_id, action == "accept", current_user)
    return Response(data=_staff(row))
