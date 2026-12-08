"""トーナメント表のデザイン（rules.bracket_theme）の保存と入力チェック。"""
import pytest
from httpx import AsyncClient

from app.core.security import issue_tokens
from app.models.enums import UserRole
from tests import factories as f


def _h(user) -> dict:
    return {"Authorization": f"Bearer {issue_tokens(user)[0]}"}


@pytest.mark.asyncio
async def test_デザインを保存すると詳細で返り_空の項目は落とし_不正な色や画像のURLは断る(client: AsyncClient, db):
    org = await f.make_user(db, role=UserRole.ORGANIZER)
    tour = await f.make_tournament(db, organizer=org)
    url = f"/api/v1/tournaments/{tour.id}"
    background = "/api/v1/upload/local/uploads/team_banner/a.png"
    theme = {"background_url": background, "title": "PLAYOFFS", "card_color": "#112233",
             "text_color": "#FFFFFF", "accent_color": "", "logo_url": None}

    res = await client.patch(url, headers=_h(org), json={"rules": {"bo_format": "BO3", "bracket_theme": theme}})
    assert res.status_code == 200, res.text
    rules = (await client.get(url)).json()["data"]["rules"]
    assert rules["bo_format"] == "BO3"
    assert rules["bracket_theme"] == {"background_url": background, "title": "PLAYOFFS",
                                      "card_color": "#112233", "text_color": "#FFFFFF"}

    for bad in ({"card_color": "red"}, {"background_url": "http://evil.example/a.png"},
                {"logo_url": 'https://x.example/a.png") , url("https://y.example'},
                {"background_url": "javascript:alert(1)"}, {"unknown": 1}):
        res = await client.patch(url, headers=_h(org), json={"rules": {"bracket_theme": bad}})
        assert res.status_code == 422, (bad, res.text)
