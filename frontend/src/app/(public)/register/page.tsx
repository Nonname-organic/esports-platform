"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, Loader2, X, Users, Shield } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useAuthStore } from "@/store/auth-store";
import type { UserRole } from "@/store/auth-store";
import { AuthShell } from "@/components/night/auth-shell";
import { PasswordInput } from "@/components/night/password-input";
import { PHOTO } from "@/components/night/photos";

// ===== バリデーション =====
const USERNAME_RE = /^[a-zA-Z0-9_-]+$/;

interface PasswordRule {
  label: string;
  test: (v: string) => boolean;
}

const PASSWORD_RULES: PasswordRule[] = [
  { label: "8文字以上", test: (v) => v.length >= 8 },
  { label: "大文字を含む", test: (v) => /[A-Z]/.test(v) },
  { label: "数字を含む", test: (v) => /[0-9]/.test(v) },
];

// ===== API 型 =====
interface RegisterResponse {
  data: {
    id: string;
    email: string;
    username: string;
    role: string;
    avatar_url: string | null;
  };
}

interface LoginResponse {
  access_token: string;
  refresh_token: string;
}

// ===== ページ =====
export default function RegisterPage() {
  const router = useRouter();
  const { setTokens, setUser } = useAuthStore();

  const [role, setRole] = useState<"player" | "organizer">("player");
  const [form, setForm] = useState({ username: "", email: "", password: "", confirm: "" });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));
  const blur = (key: string) => () => setTouched((t) => ({ ...t, [key]: true }));

  // バリデーション
  const usernameError =
    touched.username && form.username.length > 0 && !USERNAME_RE.test(form.username)
      ? "英数字・アンダースコア・ハイフンのみ使用できます"
      : touched.username && form.username.length < 3 && form.username.length > 0
      ? "3文字以上で入力してください"
      : null;

  const passwordRules = PASSWORD_RULES.map((r) => ({ ...r, ok: r.test(form.password) }));
  const passwordValid = passwordRules.every((r) => r.ok);
  const confirmError =
    touched.confirm && form.confirm.length > 0 && form.confirm !== form.password
      ? "パスワードが一致しません"
      : null;

  const canSubmit =
    form.username.length >= 3 &&
    USERNAME_RE.test(form.username) &&
    form.email.length > 0 &&
    passwordValid &&
    form.confirm === form.password &&
    !isLoading;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setError(null);
    setIsLoading(true);

    try {
      // 1. アカウント作成
      await apiClient.post<RegisterResponse>("/api/v1/auth/register", {
        username: form.username,
        email: form.email,
        password: form.password,
        role,
      });

      // 2. 登録後に自動ログイン
      const tokenRes = await apiClient.post<LoginResponse>("/api/v1/auth/login", {
        email: form.email,
        password: form.password,
      });
      setTokens(tokenRes.access_token, tokenRes.refresh_token);

      // 3. ユーザー情報取得
      const me = await apiClient.get<{ id: string; email: string; username: string; role: string; avatar_url: string | null }>("/api/v1/auth/me");
      setUser({
        id: me.id,
        email: me.email,
        username: me.username,
        role: me.role as UserRole,
        avatar_url: me.avatar_url,
      });

      router.replace("/dashboard");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "登録に失敗しました。しばらく待ってから再試行してください。";
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <AuthShell
      img={PHOTO.confetti}
      title="アカウント作成"
      lead="AXELIA に参加する"
      alt={<>すでにアカウントをお持ちの方は <Link href="/login" className="ns-lnk">ログイン</Link></>}
    >
      <form onSubmit={handleSubmit} className="ns-form">
        {/* ロール選択 */}
        <div className="ns-fl">
          <span className="ns-lb">アカウントの種類</span>
          <div className="ns-choice" role="group" aria-label="アカウントの種類">
            <button type="button" onClick={() => setRole("player")} aria-pressed={role === "player"}>
              <Users aria-hidden />
              <b>参加者</b>
              <small>大会に参加する</small>
            </button>
            <button type="button" onClick={() => setRole("organizer")} aria-pressed={role === "organizer"}>
              <Shield aria-hidden />
              <b>主催者</b>
              <small>大会を開催する</small>
            </button>
          </div>
        </div>

        {/* サーバーエラー */}
        {error && (
          <div role="alert" className="ns-msg" data-tone="err">
            <X aria-hidden />
            {error}
          </div>
        )}

        {/* ユーザー名 */}
        <div className="ns-fl">
          <label htmlFor="reg-username">ユーザー名 <small>（3〜50文字、英数字・_・-）</small></label>
          <input id="reg-username"
            type="text"
            value={form.username}
            onChange={set("username")}
            onBlur={blur("username")}
            required
            autoComplete="username"
            maxLength={50}
            aria-invalid={!!usernameError}
            className="ns-inp"
            placeholder="player_one"
          />
          {usernameError && <p className="ns-ferr"><X aria-hidden />{usernameError}</p>}
        </div>

        {/* メールアドレス */}
        <div className="ns-fl">
          <label htmlFor="reg-email">メールアドレス</label>
          <input id="reg-email"
            type="email"
            value={form.email}
            onChange={set("email")}
            onBlur={blur("email")}
            required
            autoComplete="email"
            className="ns-inp"
            placeholder="you@example.com"
          />
        </div>

        {/* パスワード */}
        <div className="ns-fl">
          <label htmlFor="reg-password">パスワード</label>
          <PasswordInput id="reg-password"
            value={form.password}
            onChange={set("password")}
            onBlur={blur("password")}
            required
            autoComplete="new-password"
            placeholder="••••••••"
          />
          {/* パスワード強度インジケーター */}
          {form.password.length > 0 && (
            <ul className="ns-rules">
              {passwordRules.map((rule) => (
                <li key={rule.label} data-ok={rule.ok || undefined}>
                  {rule.ok ? <Check aria-hidden /> : <X aria-hidden />}
                  {rule.label}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* パスワード確認 */}
        <div className="ns-fl">
          <label htmlFor="reg-password-confirm">パスワード（確認）</label>
          <PasswordInput id="reg-password-confirm"
            value={form.confirm}
            onChange={set("confirm")}
            onBlur={blur("confirm")}
            required
            autoComplete="new-password"
            aria-invalid={!!confirmError}
            placeholder="••••••••"
          />
          {confirmError && <p className="ns-ferr"><X aria-hidden />{confirmError}</p>}
          {!confirmError && form.confirm.length > 0 && form.confirm === form.password && (
            <p className="ns-fok"><Check aria-hidden />パスワードが一致しています</p>
          )}
        </div>

        {/* 登録ボタン */}
        <button type="submit" disabled={!canSubmit} className="ns-btn w-full">
          {isLoading ? (
            <>
              <Loader2 className="animate-spin" aria-hidden />
              登録中...
            </>
          ) : (
            "アカウントを作成する"
          )}
        </button>

        {/* 規約テキスト */}
        <p className="ns-hint text-center">
          登録することで、利用規約およびプライバシーポリシーに同意したものとみなされます。
        </p>
      </form>
    </AuthShell>
  );
}
