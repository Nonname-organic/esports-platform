"""PLYR-*: プレイヤー詳細・stats(新規=0 回帰)・career・所属チーム。"""

from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import issue_tokens
from app.models.roster import MembershipMigrationState
from tests.conftest import auth_headers
from tests.factories import add_member, make_player, make_team, make_user


@pytest.mark.asyncio
async def test_plyr003_detail(client: AsyncClient, db: AsyncSession):
    """PLYR-003: プレイヤー詳細 200。"""
    u = await make_user(db, username="ign_user")
    p = await make_player(db, user=u, in_game_name="ProAim")
    r = await client.get(f"/api/v1/players/{p.id}")
    assert r.status_code == 200
    assert r.json()["data"]["in_game_name"] == "ProAim"


@pytest.mark.asyncio
async def test_plyr004_stats_zero_for_new_player(client: AsyncClient, db: AsyncSession):
    """PLYR-004 回帰: 実績ゼロの新規プレイヤーでも /stats は200でゼロ値（404にしない）。"""
    u = await make_user(db)
    p = await make_player(db, user=u, in_game_name="Rookie")
    r = await client.get(f"/api/v1/players/{p.id}/stats")
    assert r.status_code == 200, r.text
    d = r.json()["data"]
    # フロントの PlayerCareerStats 形に必須キーが揃う（描画クラッシュ防止）
    for k in ("total_matches", "win_rate", "avg_kda", "avg_kills", "avg_deaths"):
        assert k in d


@pytest.mark.asyncio
async def test_plyr003b_detail_404(client: AsyncClient):
    """存在しないプレイヤーは404。"""
    r = await client.get("/api/v1/players/00000000-0000-0000-0000-0000000000ff")
    assert r.status_code == 404


@pytest.mark.asyncio
async def test_plyr005_career_endpoints(client: AsyncClient, db: AsyncSession):
    """PLYR-005: career/achievements/rating-history が200。"""
    u = await make_user(db)
    p = await make_player(db, user=u)
    assert (await client.get(f"/api/v1/players/{p.id}/career")).status_code == 200
    assert (await client.get(f"/api/v1/players/{p.id}/achievements")).status_code == 200
    assert (await client.get(f"/api/v1/players/{p.id}/rating-history")).status_code == 200


@pytest.mark.asyncio
async def test_plyr007_detail_current_team_and_role(client: AsyncClient, db: AsyncSession):
    """PLYR-007 回帰: 詳細に所属チームとメインロールが入る（以前は所属が常に null で「フリー」表示）。
    現役の所属が複数あれば、最後に入ったチーム。"""
    owner = await make_user(db)
    p = await make_player(db, user=await make_user(db), main_role="Duelist")
    older = await add_member(db, team=await make_team(db, owner=owner, name="Older"), player=p)
    older.joined_at -= timedelta(days=30)
    current = await make_team(db, owner=owner, name="Current")
    await add_member(db, team=current, player=p)

    d = (await client.get(f"/api/v1/players/{p.id}")).json()["data"]
    assert (d["team_id"], d["team_name"], d["main_role"]) == (str(current.id), "Current", "Duelist")


@pytest.mark.asyncio
async def test_plyr008_no_team_without_active_formal_membership(client: AsyncClient, db: AsyncSession):
    """PLYR-008: 脱退済み・削除されたチーム・期限の後の本人未確認の所属は、所属チームに出さない。"""
    owner = await make_user(db)
    p = await make_player(db, user=await make_user(db))
    left = await add_member(db, team=await make_team(db, owner=owner), player=p)
    left.left_at = left.joined_at
    deleted = await make_team(db, owner=owner)
    deleted.is_active = False
    await add_member(db, team=deleted, player=p)
    await add_member(db, team=await make_team(db, owner=owner), player=p, consent="unconfirmed")
    await db.merge(MembershipMigrationState(
        id=1, started_at=datetime.now(UTC) - timedelta(days=61), grace_days=60))
    await db.flush()

    d = (await client.get(f"/api/v1/players/{p.id}")).json()["data"]
    assert (d["team_id"], d["team_name"]) == (None, None)


@pytest.mark.asyncio
async def test_plyr009_list_teams_in_one_query(client: AsyncClient, db: AsyncSession):
    """PLYR-009: 一覧も所属チームを返す。チームは選手の数によらず 1 クエリで引く（N+1 にしない）。"""
    team = await make_team(db, owner=await make_user(db), name="Listed")
    for i in range(3):
        await add_member(db, team=team, player=await make_player(db, in_game_name=f"L{i}"))

    statements: list[str] = []

    def record(conn, cursor, statement, *args):
        statements.append(statement)

    engine = db.bind.sync_engine  # API はこのセッションを使う（conftest の get_db 差し替え）
    event.listen(engine, "before_cursor_execute", record)
    try:
        r = await client.get("/api/v1/players")
    finally:
        event.remove(engine, "before_cursor_execute", record)
    assert r.status_code == 200, r.text
    assert [d["team_name"] for d in r.json()["data"]] == ["Listed"] * 3
    assert sum("team_members" in s for s in statements) == 1


@pytest.mark.asyncio
async def test_plyr010_me_returns_stats_public(client: AsyncClient, db: AsyncSession):
    """PLYR-010 回帰: /players/me が保存済みの stats_public を返す（以前は常に true で、設定画面が「公開」に戻って見えた）。"""
    u = await make_user(db)
    await make_player(db, user=u, stats_public=False)
    r = await client.get("/api/v1/players/me", headers=auth_headers(issue_tokens(u)[0]))
    assert r.status_code == 200, r.text
    assert r.json()["data"]["stats_public"] is False


@pytest.mark.asyncio
async def test_plyr011_tracker_url_sets_riot_id(client: AsyncClient, db: AsyncSession):
    """PLYR-011: tracker.gg の URL を貼ると Riot ID（名前#タグ）で登録され、選手ページの Tracker リンクになる。"""
    u = await make_user(db)
    url = "https://tracker.gg/valorant/profile/riot/SEN%20TenZ%230505/overview?platform=pc&playlist=competitive"
    r = await client.post("/api/v1/players", json={"game": "VALORANT", "riot_id": url},
                          headers=auth_headers(issue_tokens(u)[0]))
    assert r.status_code == 201, r.text
    body = r.json()["data"]
    assert (body["riot_id"], body["riot_gamename"], body["riot_tagline"]) == ("SEN TenZ#0505", "SEN TenZ", "0505")
    # 公開の詳細は Riot ID から組み立て直した URL を返す（貼られた URL のクエリは使わない）
    detail = (await client.get(f"/api/v1/players/{body['id']}")).json()["data"]
    assert detail["tracker_url"] == "https://tracker.gg/valorant/profile/riot/SEN%20TenZ%230505/overview"


@pytest.mark.asyncio
async def test_plyr012_tracker_url_rejects_other_sites(client: AsyncClient, db: AsyncSession):
    """PLYR-012: tracker.gg 以外・タグの無い URL は 422。名前だけの選手には Tracker のリンクを出さない。"""
    u = await make_user(db)
    p = await make_player(db, user=u)
    h = auth_headers(issue_tokens(u)[0])
    for bad in ("https://evil.example/valorant/profile/riot/A%23B",
                "https://tracker.gg/valorant/profile/riot/NoTag/overview"):
        r = await client.patch(f"/api/v1/players/{p.id}", json={"riot_id": bad}, headers=h)
        assert r.status_code == 422, (bad, r.text)
    detail = (await client.get(f"/api/v1/players/{p.id}")).json()["data"]
    assert (detail["riot_id"], detail["tracker_url"]) == ("Tester", None)
