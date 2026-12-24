// ブラウザは相対URL（CloudFront/Nginx経由）
// SSRはINTERNAL_API_URL（Docker内部）またはフォールバック
const API_BASE =
  typeof window !== "undefined"
    ? ""
    : (process.env.INTERNAL_API_URL ?? "http://api:8000");

/** 422 で欄ごとに返る不備。field は "name" や "rank_points.team_cap"（本文全体の確かめは ""） */
export type ApiFieldError = { field: string; message: string };

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly type: string,
    message: string,
    public readonly fields: ApiFieldError[] = [],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// FastAPI（pydantic）の英語の検証メッセージを日本語にする。知らない種類は元の文のまま
function fieldMessage(e: { type?: string; msg?: string; ctx?: Record<string, unknown> }): string {
  const c = e.ctx ?? {};
  switch (e.type) {
    case "missing": return "入力してください";
    case "string_too_short": return c.min_length === 1 ? "入力してください" : `${c.min_length}文字以上で入力してください`;
    case "string_too_long": return `${c.max_length}文字以内で入力してください`;
    case "greater_than_equal": return `${c.ge}以上にしてください`;
    case "less_than_equal": return `${c.le}以下にしてください`;
    case "greater_than": return `${c.gt}より大きくしてください`;
    case "less_than": return `${c.lt}より小さくしてください`;
    case "int_parsing": case "float_parsing": case "decimal_parsing": return "数字で入力してください";
    case "datetime_parsing": case "datetime_from_date_parsing": return "日時の形式が正しくありません";
    case "string_pattern_mismatch": case "enum": case "literal_error": return "選べない値です";
    case "value_error": return (e.msg ?? "").replace(/^Value error, /, "");
    default: return e.msg ?? "入力内容を確認してください";
  }
}

/** 失敗した応答の本文（JSON でなければ null）から ApiError を作る */
export function apiErrorFrom(status: number, body: any, fallback: string): ApiError {
  const type = body?.type ?? "unknown";
  if (Array.isArray(body?.detail)) {
    const fields: ApiFieldError[] = body.detail.map((e: any) => typeof e === "string"
      ? { field: "", message: e }
      // loc の先頭は "body" や "query"（送った場所）なので外す
      : { field: (Array.isArray(e?.loc) ? e.loc.slice(1) : []).join("."), message: fieldMessage(e ?? {}) });
    const text = fields.map((f) => (f.field ? `${f.field}：${f.message}` : f.message)).join(" / ");
    return new ApiError(status, type, `入力内容を確認してください：${text}`, fields);
  }
  const msg = body?.title ?? body?.detail;
  if (typeof msg === "string" && msg) return new ApiError(status, type, msg);
  // 本文が読めない＝API ではなく手前のサーバー（nginx など）が返した。番号を添えて問い合わせに使えるようにする
  return new ApiError(status, type, `${fallback}（コード ${status}）`);
}

function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("access_token");
}

function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  // Zustand storeから読む（persisted state）
  try {
    const stored = localStorage.getItem("esports-auth");
    if (stored) {
      const parsed = JSON.parse(stored);
      return parsed?.state?.refreshToken ?? null;
    }
  } catch { /* ignore */ }
  return null;
}

/**
 * 認証セッションを完全に破棄する。
 * access_token だけを消すと persist ストア(esports-auth)の isAuthenticated が true のまま残り、
 * 再読み込み後も認証前提のフェッチが走って 401 → リダイレクト を繰り返す（無限リロード）。
 */
function clearAuthSession(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem("access_token");
  localStorage.removeItem("esports-auth");
  // メモリ上のストアも即座に未認証へ（リダイレクトしない場合の再フェッチ防止）。
  // api-client は server component からも読まれるため動的 import で client 限定にする。
  import("@/store/auth-store")
    .then(({ useAuthStore }) => useAuthStore.getState().logout())
    .catch(() => { /* ignore */ });
}

/** 多重 401 で何度も遷移しないよう、リダイレクトは1回だけ実行する。 */
let redirectingToLogin = false;

function redirectToLogin(): void {
  if (typeof window === "undefined") return;
  const path = window.location.pathname;
  clearAuthSession();
  // 既に /login・/register にいる場合は遷移しない（同一URLへの再遷移＝リロードループになる）
  if (path === "/login" || path === "/register" || redirectingToLogin) return;
  redirectingToLogin = true;
  window.location.href = `/login?next=${encodeURIComponent(path)}`;
}

let isRefreshing = false;
let refreshQueue: Array<(token: string | null) => void> = [];

async function tryRefreshToken(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  try {
    const res = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const newToken = data.access_token;
    if (newToken) {
      localStorage.setItem("access_token", newToken);
      // Zustand storeも更新
      try {
        const stored = localStorage.getItem("esports-auth");
        if (stored) {
          const parsed = JSON.parse(stored);
          parsed.state.accessToken = newToken;
          parsed.state.refreshToken = data.refresh_token ?? refreshToken;
          localStorage.setItem("esports-auth", JSON.stringify(parsed));
        }
      } catch { /* ignore */ }
      return newToken;
    }
  } catch { /* ignore */ }
  return null;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<T> {
  const token = getAccessToken();
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch {
    // サーバーが止まっている・回線が切れているとき。ブラウザの "Failed to fetch" のまま出さない
    throw new ApiError(0, "network", "サーバーに接続できませんでした。通信の状態を確かめて、もう一度お試しください");
  }

  // 401 → トークンリフレッシュを試みる
  if (res.status === 401 && retry) {
    if (isRefreshing) {
      // 他のリフレッシュを待つ
      return new Promise((resolve, reject) => {
        refreshQueue.push((newToken) => {
          if (!newToken) {
            reject(new ApiError(401, "unauthorized", "セッションの有効期限が切れました"));
            return;
          }
          request<T>(path, { ...options, headers: { ...headers, Authorization: `Bearer ${newToken}` } }, false)
            .then(resolve)
            .catch(reject);
        });
      });
    }

    isRefreshing = true;
    const newToken = await tryRefreshToken();
    isRefreshing = false;

    if (newToken) {
      refreshQueue.forEach((cb) => cb(newToken));
      refreshQueue = [];
      return request<T>(path, options, false);
    } else {
      // リフレッシュ失敗 → キュー済みリクエストを全て棄却してログアウト
      const failQueue = refreshQueue;
      refreshQueue = [];
      failQueue.forEach((cb) => cb(null));
      redirectToLogin();
    }
  }

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw apiErrorFrom(res.status, body, "サーバーから正しい応答がありませんでした。時間をおいてもう一度お試しください");
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** FormData（ファイルアップロード）用 - Content-Typeを自動設定させる */
async function uploadRequest<T>(
  path: string, formData: FormData, retry = true, networkRetry = true,
): Promise<T> {
  const token = getAccessToken();
  const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      body: formData,
      headers,
    });
  } catch {
    // Keep-Alive切断競合等でボディ送信中に接続が落ちると "Failed to fetch" になる。
    // ChromeはボディありPOSTを自動再試行しないため、新規接続で1回だけ再試行する。
    if (networkRetry) return uploadRequest<T>(path, formData, retry, false);
    throw new ApiError(0, "network", "ネットワークエラーが発生しました。もう一度お試しください");
  }

  if (res.status === 401 && retry) {
    const newToken = await tryRefreshToken();
    if (newToken) return uploadRequest<T>(path, formData, false);
    redirectToLogin();
  }

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw apiErrorFrom(res.status, body, "アップロードに失敗しました");
  }

  return res.json() as Promise<T>;
}

/** 認証付きでファイルを取る（CSV の書き出しなど）。JSON ではなく Blob を返す */
async function downloadRequest(path: string, retry = true): Promise<Blob> {
  const token = getAccessToken();
  const res = await fetch(`${API_BASE}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (res.status === 401 && retry) {
    const newToken = await tryRefreshToken();
    if (newToken) return downloadRequest(path, false);
    redirectToLogin();
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ title: "ダウンロードに失敗しました", type: "unknown" }));
    throw new ApiError(res.status, err.type ?? "unknown", err.title ?? err.detail ?? "ダウンロードに失敗しました");
  }
  return res.blob();
}

export const apiClient = {
  download: (path: string) => downloadRequest(path),

  get: <T>(path: string, init?: RequestInit) =>
    request<T>(path, { method: "GET", ...init }),

  upload: <T>(path: string, formData: FormData) =>
    uploadRequest<T>(path, formData),

  post: <T>(path: string, body?: unknown, init?: RequestInit) =>
    request<T>(path, {
      method: "POST",
      body: body != null ? JSON.stringify(body) : undefined,
      ...init,
    }),

  put: <T>(path: string, body?: unknown, init?: RequestInit) =>
    request<T>(path, {
      method: "PUT",
      body: body != null ? JSON.stringify(body) : undefined,
      ...init,
    }),

  patch: <T>(path: string, body?: unknown, init?: RequestInit) =>
    request<T>(path, {
      method: "PATCH",
      body: body != null ? JSON.stringify(body) : undefined,
      ...init,
    }),

  delete: <T>(path: string, init?: RequestInit) =>
    request<T>(path, { method: "DELETE", ...init }),
};

/** Server Component 用（Docker内部ネットワークで直接APIを呼ぶ） */
export async function serverFetch<T>(
  path: string,
  token: string | undefined,
  init?: RequestInit,
): Promise<T> {
  const serverBase = process.env.INTERNAL_API_URL ?? "http://api:8000";
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const res = await fetch(`${serverBase}${path}`, {
    ...init,
    headers,
    cache: init?.cache ?? "no-store",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ title: "Error", type: "unknown" }));
    throw new ApiError(res.status, err.type, err.title ?? err.detail);
  }
  return res.json() as Promise<T>;
}
