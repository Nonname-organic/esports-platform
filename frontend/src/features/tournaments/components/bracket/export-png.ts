/**
 * ブラケットを PNG として書き出す。
 *
 * 画面のDOMを画像化するのではなく、同じレイアウト座標からCanvasへ描き直す。
 * こうするとズーム倍率・スクロール位置・ボタン類に影響されず、配信の
 * オーバーレイにそのまま載せられる絵が得られる。背景は透過か、主催者の背景画像
 * （無ければサイトの地の色）かを選べる。
 */
import type { BracketMatch, BracketTheme } from "@/types/tournament";
import { exportPalette, type ExportPalette } from "./theme";

export interface ExportRound {
  roundNum: number;
  label: string;
  matches: { match: BracketMatch; x: number; y: number; centerY: number }[];
}

/** 縦に並べて描く表のひとまとまり（勝者側・敗者側）。座標は表の中での位置 */
export interface ExportSection {
  /** 表の上に出す見出し（例 "Losers Bracket"） */
  title?: string;
  rounds: ExportRound[];
}

export interface ExportOptions {
  /** 書き出し倍率。2 にすると配信で拡大しても粗くならない */
  scale?: number;
  /** 主催者のデザイン（色・ロゴ・見出し・背景画像） */
  theme?: BracketTheme | null;
  /** false（既定）は透過。true は主催者の背景画像、無ければサイトの地の色で塗る */
  withBackground?: boolean;
}

const CARD_W = 220;
const CARD_H = 116;
const HEADER_H = 34;
const ROW_H = 40;
const PAD = 24;
/** ラウンド名の帯の高さ。画面の ROUND_LABEL_H と同じで、カードはこの分だけ下に置く */
export const LABEL_H = 36;
const PILL_H = 24;
const SECTION_GAP = 48; // 勝者側と敗者側の間（画面の marginTop と同じ）
const TITLE_H = 28;
/** ロゴと見出しの帯。ロゴ 48 + 表との間 16（画面と同じ） */
const BAND_H = 64;
const LOGO = 48;
const BAND_FONT = "bold 24px sans-serif";
const PAGE_BG = "#020617"; // 画面の表の地（bg-slate-950）

export interface PlacedSection {
  section: ExportSection;
  titleY: number | null;
  labelY: number;
  /** カードの y に足す値 */
  cardsY: number;
  /** 一番下のカードの下端 */
  bottom: number;
}

/** 表ごとの縦位置と全体の大きさを決める。表どうし・ラウンド名とカードが重ならないように積む */
export function layoutSections(sections: ExportSection[]): {
  sections: PlacedSection[]; width: number; height: number;
} {
  const placed: PlacedSection[] = [];
  let top = 0;
  let width = 0;
  for (const section of sections) {
    const matches = section.rounds.flatMap((r) => r.matches);
    if (!matches.length) continue;
    if (placed.length) top += SECTION_GAP;
    const titleY = section.title ? top : null;
    if (section.title) top += TITLE_H;
    const cardsY = top + LABEL_H;
    const bottom = cardsY + Math.max(...matches.map((m) => m.y + CARD_H));
    width = Math.max(width, ...matches.map((m) => m.x + CARD_W));
    placed.push({ section, titleY, labelY: top, cardsY, bottom });
    top = bottom;
  }
  return { sections: placed, width, height: top };
}

/** 画像を読む。読めない画像（CORS の無い他サイト等）は null にして、その画像だけ描かずに進める */
function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    // CORS で許された画像だけ使う（キャンバスが汚れて toBlob できなくなるのを防ぐ）
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** cover は枠いっぱいに（はみ出しは切れる）、contain は枠に収める */
function drawImageFit(ctx: CanvasRenderingContext2D, img: HTMLImageElement,
                      x: number, y: number, w: number, h: number, mode: "cover" | "contain") {
  const s = (mode === "cover" ? Math.max : Math.min)(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * s;
  const dh = img.naturalHeight * s;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number,
                   w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTeamRow(
  ctx: CanvasRenderingContext2D, p: ExportPalette, x: number, y: number,
  team: { name: string | null; tag: string | null } | null,
  isWinner: boolean, score: string,
) {
  if (isWinner) {
    ctx.fillStyle = p.winnerBg;
    ctx.fillRect(x + 1, y, CARD_W - 2, ROW_H);
    ctx.fillStyle = p.accent;
    ctx.fillRect(x + 1, y, 3, ROW_H);
  }
  ctx.font = isWinner ? "bold 14px sans-serif" : "14px sans-serif";
  ctx.fillStyle = team ? (isWinner ? p.winner : p.text) : p.textDim;
  ctx.textBaseline = "middle";

  const name = team?.name ?? "未定";
  const maxW = CARD_W - 60;
  let label = name;
  while (ctx.measureText(label).width > maxW && label.length > 1) {
    label = label.slice(0, -1);
  }
  if (label !== name) label = label.slice(0, -1) + "…";
  ctx.fillText(label, x + 14, y + ROW_H / 2);

  if (score) {
    ctx.font = "bold 14px sans-serif";
    ctx.fillStyle = isWinner ? p.winner : p.textDim;
    ctx.textAlign = "right";
    ctx.fillText(score, x + CARD_W - 14, y + ROW_H / 2);
    ctx.textAlign = "left";
  }
}

function drawMatch(ctx: CanvasRenderingContext2D, p: ExportPalette, m: BracketMatch, x: number, y: number) {
  ctx.fillStyle = p.card;
  roundRect(ctx, x, y, CARD_W, CARD_H, 10);
  ctx.fill();
  ctx.strokeStyle = m.stream_url ? p.stream : p.cardBorder;
  ctx.lineWidth = m.stream_url ? 2 : 1;
  roundRect(ctx, x, y, CARD_W, CARD_H, 10);
  ctx.stroke();

  // ヘッダー
  ctx.fillStyle = p.header;
  ctx.fillRect(x + 1, y + 1, CARD_W - 2, HEADER_H - 1);
  ctx.font = "11px sans-serif";
  ctx.fillStyle = p.label;
  ctx.textBaseline = "middle";
  ctx.fillText(`Match ${m.match_number}`, x + 12, y + HEADER_H / 2);

  if (m.stream_url) {
    // 配信対象であることを一目で分かるようにする
    ctx.fillStyle = p.stream;
    ctx.beginPath();
    ctx.arc(x + CARD_W - 54, y + HEADER_H / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = "bold 10px sans-serif";
    ctx.fillText("配信", x + CARD_W - 44, y + HEADER_H / 2);
  }

  ctx.strokeStyle = p.cardBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 1, y + HEADER_H);
  ctx.lineTo(x + CARD_W - 1, y + HEADER_H);
  ctx.stroke();

  const w1 = !!m.winner_id && m.winner_id === m.team1?.id;
  const w2 = !!m.winner_id && m.winner_id === m.team2?.id;
  const s1 = m.team1_score != null ? String(m.team1_score) : "";
  const s2 = m.team2_score != null ? String(m.team2_score) : "";
  drawTeamRow(ctx, p, x, y + HEADER_H, m.team1, w1, s1);
  ctx.beginPath();
  ctx.moveTo(x + 1, y + HEADER_H + ROW_H);
  ctx.lineTo(x + CARD_W - 1, y + HEADER_H + ROW_H);
  ctx.stroke();
  drawTeamRow(ctx, p, x, y + HEADER_H + ROW_H, m.team2, w2, s2);
}

/** ラウンド間をつなぐ線。カードの右端から次ラウンドの左端へ。 */
function drawConnectors(ctx: CanvasRenderingContext2D, p: ExportPalette, rounds: ExportRound[]) {
  ctx.strokeStyle = p.line;
  ctx.lineWidth = 1.5;
  for (let r = 0; r < rounds.length - 1; r++) {
    const cur = rounds[r];
    const next = rounds[r + 1];
    for (let i = 0; i < cur.matches.length; i++) {
      const from = cur.matches[i];
      const to = next.matches[Math.floor(i / 2)];
      if (!to) continue;
      const x1 = from.x + CARD_W;
      const y1 = from.centerY;
      const x2 = to.x;
      const y2 = to.centerY;
      const mid = x1 + (x2 - x1) / 2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(mid, y1);
      ctx.lineTo(mid, y2);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }
}

/** ラウンド名。画面と同じく列の中央に、カードと同じ不透明の地で置く（透過背景でも読める） */
function drawRoundLabel(ctx: CanvasRenderingContext2D, p: ExportPalette, label: string, x: number, y: number) {
  ctx.font = "bold 12px sans-serif";
  const w = Math.min(ctx.measureText(label).width + 24, CARD_W);
  const left = x + (CARD_W - w) / 2;
  ctx.fillStyle = p.card;
  roundRect(ctx, left, y, w, PILL_H, PILL_H / 2);
  ctx.fill();
  ctx.strokeStyle = p.cardBorder;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = p.label;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + CARD_W / 2, y + PILL_H / 2);
  ctx.textAlign = "left";
}

/** ブラケットを描いた PNG の Blob を返す。表は渡した順に上から積む */
export async function renderBracketPng(
  sections: ExportSection[],
  options: ExportOptions = {},
): Promise<Blob> {
  const scale = options.scale ?? 2;
  const theme = options.theme ?? null;
  const p = exportPalette(theme);
  const layout = layoutSections(sections);
  const [logo, background] = await Promise.all([
    theme?.logo_url ? loadImage(theme.logo_url) : null,
    options.withBackground && theme?.background_url ? loadImage(theme.background_url) : null,
  ]);
  const title = theme?.title ?? "";
  const band = logo || title ? BAND_H : 0;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas を初期化できませんでした");
  ctx.font = BAND_FONT;
  const bandW = (logo ? LOGO + 12 : 0) + (title ? ctx.measureText(title).width : 0);
  const w = Math.max(Math.max(layout.width, bandW) + PAD * 2, 320);
  const h = Math.max(layout.height + band + PAD * 2, 240);
  // 大きさを決めるとキャンバスの描画状態は初期化される（フォント等はこの後で設定する）
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);

  ctx.scale(scale, scale);
  if (options.withBackground) {
    ctx.fillStyle = PAGE_BG;
    ctx.fillRect(0, 0, w, h);
    if (background) drawImageFit(ctx, background, 0, 0, w, h, "cover");
  }
  ctx.translate(PAD, PAD);

  if (band) {
    if (logo) drawImageFit(ctx, logo, 0, 0, LOGO, LOGO, "contain");
    if (title) {
      ctx.font = BAND_FONT;
      ctx.fillStyle = p.text;
      ctx.textBaseline = "middle";
      ctx.fillText(title, logo ? LOGO + 12 : 0, LOGO / 2);
    }
    ctx.translate(0, band);
  }

  for (const { section, titleY, labelY, cardsY } of layout.sections) {
    if (titleY !== null && section.title) {
      ctx.font = "bold 12px sans-serif";
      ctx.fillStyle = p.textDim;
      ctx.textBaseline = "middle";
      ctx.fillText(section.title, 0, titleY + TITLE_H / 2 - 4);
    }
    // 線とカードは表ごとに描く（勝者側の最後から敗者側の最初へ線を引かない）
    ctx.save();
    ctx.translate(0, cardsY);
    drawConnectors(ctx, p, section.rounds);
    for (const round of section.rounds) {
      for (const pm of round.matches) drawMatch(ctx, p, pm.match, pm.x, pm.y);
    }
    ctx.restore();
    for (const round of section.rounds) {
      if (round.matches.length) drawRoundLabel(ctx, p, round.label, round.matches[0].x, labelY);
    }
  }

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("PNGの生成に失敗しました"))),
      "image/png",
    );
  });
}

/** 生成した PNG をダウンロードさせる。 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // 直後に revoke するとダウンロードが始まらないブラウザがあるため少し待つ
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
