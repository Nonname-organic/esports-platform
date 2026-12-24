"""大会一覧 GET /api/v1/tournaments の名前検索・並び順・ページ送り。"""

from datetime import datetime, timedelta, timezone

import pytest
import pytest_asyncio
from httpx import AsyncClient

from tests.factories import make_tournament

SORTS = ("start_at_asc", "start_at_desc", "created_at_desc")
BASE = datetime(2027, 1, 10, 12, tzinfo=timezone.utc)


@pytest_asyncio.fixture
async def spread(db, organizer_user):
    """開催日が同じ大会・開催日が未定の大会・作成日が同じ大会を含む7件。"""
    starts = [BASE, BASE + timedelta(days=3), BASE + timedelta(days=3), BASE - timedelta(days=5),
              None, None, BASE + timedelta(days=1)]
    created_hours = [0, 1, 1, 2, 3, 4, 5]
    rows = []
    for i, (start, hour) in enumerate(zip(starts, created_hours)):
        t = await make_tournament(db, organizer=organizer_user, name=f"Cup {i}")
        t.start_at = start
        t.created_at = BASE - timedelta(days=30) + timedelta(hours=hour)
        rows.append(t)
    await db.flush()
    return rows


def _expected(rows, sort) -> list[str]:
    """並び順ごとの正解。開催日が未定の大会は最後、値が同じなら id で決める。"""
    if sort == "created_at_desc":
        return [str(t.id) for t in sorted(rows, key=lambda t: (t.created_at, t.id), reverse=True)]
    desc = sort == "start_at_desc"
    known = sorted((t for t in rows if t.start_at), key=lambda t: (t.start_at, t.id), reverse=desc)
    unknown = sorted((t for t in rows if not t.start_at), key=lambda t: t.id, reverse=desc)
    return [str(t.id) for t in known + unknown]


async def _ids(client: AsyncClient, **params) -> list[str]:
    r = await client.get("/api/v1/tournaments", params={"limit": 100, **params})
    assert r.status_code == 200, r.text
    return [t["id"] for t in r.json()["data"]]


async def _all_pages(client: AsyncClient, sort: str, limit: int) -> list[str]:
    ids, cursor = [], None
    for _ in range(20):
        params = {"sort": sort, "limit": limit} | ({"cursor": cursor} if cursor else {})
        r = await client.get("/api/v1/tournaments", params=params)
        assert r.status_code == 200, r.text
        body = r.json()
        ids += [t["id"] for t in body["data"]]
        if not body["meta"]["has_next"]:
            return ids
        cursor = body["meta"]["cursor"]
    pytest.fail("ページ送りが終わらない")


@pytest.mark.asyncio
async def test_each_sort_order(client: AsyncClient, spread):
    for sort in SORTS:
        assert await _ids(client, sort=sort) == _expected(spread, sort), sort


@pytest.mark.asyncio
async def test_default_order_is_unchanged(client: AsyncClient, spread):
    # 並び順を送らない呼び出し元（ホーム・Bot）には従来どおり開催日の新しい順
    assert await _ids(client) == _expected(spread, "start_at_desc")


@pytest.mark.asyncio
async def test_paging_has_no_gaps_or_duplicates(client: AsyncClient, spread):
    # 1件ずつなら、開催日が同じ大会・未定の大会の境目もすべてページの切れ目になる
    for sort in SORTS:
        for limit in (1, 2, 3):
            assert await _all_pages(client, sort, limit) == _expected(spread, sort), (sort, limit)


@pytest.mark.asyncio
async def test_search_by_name(client: AsyncClient, db, organizer_user):
    names = ["冬季チャンピオンシップ 2027", "Winter Open", "ルーキーカップ #8", "100% Cup", "100 Cup",
             "Cup_A", "CupXA"]
    for name in names:
        await make_tournament(db, organizer=organizer_user, name=name)

    async def found(q: str) -> set[str]:
        r = await client.get("/api/v1/tournaments", params={"q": q})
        assert r.status_code == 200, r.text
        return {t["name"] for t in r.json()["data"]}

    assert await found("チャンピオン") == {"冬季チャンピオンシップ 2027"}
    assert await found("winter") == {"Winter Open"}  # 大文字・小文字は区別しない
    assert await found("  ルーキー ") == {"ルーキーカップ #8"}  # 前後の空白は無視
    assert await found("%") == {"100% Cup"}  # % と _ は文字として扱う
    assert await found("p_") == {"Cup_A"}
    assert await found("   ") == set(names)  # 空白だけなら絞り込まない


@pytest.mark.asyncio
async def test_rejects_unknown_sort_and_long_query(client: AsyncClient):
    assert (await client.get("/api/v1/tournaments", params={"sort": "name"})).status_code == 422
    assert (await client.get("/api/v1/tournaments", params={"q": "あ" * 101})).status_code == 422
