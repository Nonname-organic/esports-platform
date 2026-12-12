"""2026-12 のアップデート後のスコアボード（パフォーマンス スコア / トレード / 左上のスコア / 1 行の選手名）。

OCR（tesseract）そのものは呼ばず、画像の作りから決まる部分だけを確かめる。
読み取りの全体は、合成画像を本番と同じイメージの tesseract で読ませて確認している。
"""
import numpy as np

from app.services import scoreboard_ocr as so

NAVY, TEAL, WHITE = (46, 30, 20), (74, 66, 24), (246, 242, 240)  # BGR


def _words(*items):
    """(文字, 元画像での左端, 幅) を、拡大（3 倍）と余白（12px）を付けた image_to_data の形にする。"""
    return {"text": [t for t, _, _ in items], "conf": [90] * len(items),
            "left": [x * 3 + 12 for _, x, _ in items], "width": [w * 3 for _, _, w in items]}


def test_新しい見出しを列として拾い_表より左のメニューは無視する(monkeypatch):
    words = _words(("パフォーマンス", 40, 120), ("個人成績順", 557, 80), ("パフォーマンス", 825, 100),
                   ("スコア", 931, 40), ("KDA", 1070, 34), ("トレード", 1225, 64), ("ファーストキル", 1366, 116),
                   ("設置", 1578, 32), ("解除", 1748, 32))
    monkeypatch.setattr(so.pytesseract, "image_to_data", lambda *a, **k: words)
    columns = so._find_header_columns(np.zeros((400, 1920, 3), np.uint8), 300, "jpn+eng")
    assert {k: round(v) for k, v in columns.items()} == {
        "name": 597, "acs": 898, "kda": 1087, "trades": 1257, "first_bloods": 1424, "plants": 1594, "defuses": 1764}


def test_黄色の自分の行は緑のチーム_赤寄りの行は赤のまま():
    def hint(bgr):
        return so._team_hint(np.full((60, 400, 3), bgr, np.uint8), (0, 60))

    assert hint((52, 112, 120)) == "green"  # 黄（自分の行）
    assert hint((40, 115, 130)) == "green"  # 金色寄りの黄
    assert hint((94, 108, 38)) == "green"   # 緑（青緑）
    assert hint((56, 44, 122)) == "red"
    assert hint((60, 90, 150)) == "red"     # 橙寄りの赤は黄にしない


def test_選手名が縦の中央に1行なら丸ごと読み_2行なら上下に分ける(monkeypatch):
    calls = []
    monkeypatch.setattr(so, "_ocr_text", lambda crop, config, lang="eng": calls.append(crop.shape[0]) or "x")

    one_line = np.full((52, 300, 3), TEAL, np.uint8)
    one_line[18:34, 20:200] = WHITE
    assert so._split_name_cell(one_line, "jpn+eng") == ("x", None)
    assert calls == [52]

    calls.clear()
    two_lines = np.full((52, 300, 3), TEAL, np.uint8)
    two_lines[6:20, 20:200] = WHITE    # 選手名
    two_lines[30:44, 20:140] = WHITE   # エージェント名
    assert so._split_name_cell(two_lines, "jpn+eng") == ("x", "x")
    assert calls == [27, 25]


def test_画像とランクのバッジを飛ばして選手名の手前から切り出す():
    img = np.full((120, 600, 3), TEAL, np.uint8)
    bands = [(0, 52), (60, 112)]
    for top, bottom in bands:
        img[top:bottom, 0:52] = (92, 160, 214)                           # 画像
        cy = (top + bottom) // 2
        yy, xx = np.ogrid[top:bottom, 0:600]
        img[top:bottom][(yy - cy) ** 2 + (xx - 94) ** 2 <= 24 ** 2] = (160, 150, 150)  # 丸いバッジ（70〜118）
        img[top + 18 : top + 34, 140:300:6] = WHITE                      # 文字（縦に疎）
    left = so._name_text_left(img, bands, 0, 600)
    assert 118 <= left < 140


def test_KDAが境界をまたいでいれば文字の切れ目まで広げる():
    img = np.full((60, 400, 3), NAVY, np.uint8)
    img[20:40, 150:186] = WHITE
    assert so._widen_to_gap(img, (0, 60), (100, 170)) == (100, 186)
    assert so._widen_to_gap(img, (0, 60), (100, 140)) == (100, 140)  # またいでいなければそのまま


def test_数字の横棒がそろう高さで行の途中に境目を作らない():
    img = np.full((300, 800, 3), NAVY, np.uint8)
    for top in (100, 155):
        img[top : top + 52, 200:330] = (98, 104, 28)   # 名前欄（明るい）
        img[top : top + 52, 330:600] = TEAL            # 数値欄
    img[130:132, 330:430] = WHITE  # 「2」の下の横棒が並んだ高さ
    edges = so._row_edges(img)
    assert not [y for y in edges if 105 < y < 148], edges


def test_スコアは数字に絞ると繋がる画面でも_語ごとに読み直して左右を返す(monkeypatch):
    def data(*_a, config="", **_k):
        if "whitelist" in config:  # 「13 VICTORY 8」の文字が消えて 1 語になる
            return {"text": ["136"], "left": [30], "top": [10], "width": [400], "height": [130]}
        return {"text": ["13", "VICTORY", "&"], "left": [30, 120, 380], "top": [10] * 3,
                "width": [60, 220, 40], "height": [130] * 3}

    reads = iter(["13", "", "8"])
    monkeypatch.setattr(so.pytesseract, "image_to_data", data)
    monkeypatch.setattr(so.pytesseract, "image_to_string", lambda *a, **k: next(reads))
    assert so._read_score(np.zeros((190, 672, 3), np.uint8)) == (13, 8)
