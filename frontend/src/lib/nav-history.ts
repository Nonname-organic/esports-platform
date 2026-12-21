import { safeNextPath } from "@/lib/safe-redirect";

/**
 * 「前の画面に戻る」のための、アプリの中の移動の履歴（タブごと。sessionStorage に置く）。
 *
 * - 同じ画面のまとまり（チームの公開ページ・メンバー管理・編集など）の中の移動は、履歴を増やさずに置き換える。
 *   タブを行き来しても、戻り先はそのまとまりに来る前の画面のまま
 * - 1 つ前のまとまりに来たら、戻ったとみなして履歴を詰める（行ったり来たりで履歴が伸びない）
 * - 作成の画面（/new・/create）は戻り先にしない。作った後の画面から作成のフォームに戻らないように
 */
const KEY = "nav:stack";
const MAX = 30;
// ログインまわりは戻り先にしない（/login と /register は safeNextPath が弾く）
const SKIP = /^\/(forgot-password|reset-password|discord)/;

const pathOf = (url: string) => url.split(/[?#]/)[0];
const groupOf = (url: string) => pathOf(url).replace(/\/(members|edit)$/, "");
const isForm = (url: string) => /\/(new|create)$/.test(pathOf(url));

export function visit(stack: string[], here: string): string[] {
  if (safeNextPath(here) !== here || SKIP.test(here)) return stack;
  const s = [...stack];
  const top = s[s.length - 1];
  if (top !== undefined && (groupOf(top) === groupOf(here) || isForm(top))) {
    s[s.length - 1] = here;
  } else if (s.length > 1 && groupOf(s[s.length - 2]) === groupOf(here)) {
    s.pop();
    s[s.length - 1] = here;
  } else {
    s.push(here);
  }
  return s.slice(-MAX);
}

/** here の戻り先。履歴に無ければ null */
export function previousOf(stack: string[], here: string): string | null {
  const s = visit(stack, here);
  return s.length > 1 && pathOf(s[s.length - 1]) === pathOf(here) ? s[s.length - 2] : null;
}

export function readStack(): string[] {
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && safeNextPath(x) === x) : [];
  } catch {
    return [];
  }
}

export function writeStack(stack: string[]): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(stack));
  } catch {
    // 保存できない環境（プライベートモードの容量切れなど）では覚えない
  }
}

// 上から順に当てる（/teams/invitations を /teams/[id] より先に）。作成のフォームは戻り先にならないので無い
const LABELS: [RegExp, string][] = [
  [/^\/$/, "トップ"],
  [/^\/settings$/, "ユーザー設定"],
  [/^\/settings\/notifications$/, "通知設定"],
  [/^\/settings\/memberships$/, "所属の確認"],
  [/^\/notifications$/, "通知"],
  [/^\/dashboard$/, "ダッシュボード"],
  [/^\/teams$/, "マイチーム"],
  [/^\/teams\/invitations$/, "チームからの招待"],
  [/^\/teams\/[^/]+\/members$/, "メンバー管理"],
  [/^\/teams\/[^/]+\/edit$/, "チーム編集"],
  [/^\/teams\/[^/]+$/, "チームページ"],
  [/^\/tournaments$/, "大会一覧"],
  [/^\/tournaments\/roster-invitations$/, "参加する大会"],
  [/^\/tournaments\/[^/]+/, "大会ページ"],
  [/^\/organizer\/tournaments\/[^/]+\/participants$/, "参加者一覧"],
  [/^\/organizer\/tournaments\/[^/]+/, "大会の管理"],
  [/^\/scout\/lfp$/, "チーム募集"],
  [/^\/scout\/lfp\/[^/]+/, "募集"],
  [/^\/scout/, "スカウト"],
  [/^\/players\/create$/, "プレイヤー"],
  [/^\/players\/[^/]+$/, "選手ページ"],
  [/^\/matches\/[^/]+$/, "試合ページ"],
  [/^\/rankings$/, "ランキング"],
  [/^\/analytics$/, "統計分析"],
];

export function labelOf(url: string): string {
  const path = pathOf(url);
  return LABELS.find(([re]) => re.test(path))?.[1] ?? "前の画面";
}
