"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useAuthStore } from "@/store/auth-store";
import { apiClient } from "@/lib/api-client";
import { safeNextPath } from "@/lib/safe-redirect";
import { AuthShell } from "@/components/night/auth-shell";
import { PasswordInput } from "@/components/night/password-input";
import { PHOTO } from "@/components/night/photos";

interface LoginResponse {
  access_token: string;
  refresh_token: string;
}

interface MeResponse {
  id: string;
  email: string;
  username: string;
  role: string;
  avatar_url: string | null;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setTokens, setUser } = useAuthStore();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const tokenRes = await apiClient.post<LoginResponse>("/api/v1/auth/login", {
        email,
        password,
      });

      const { access_token, refresh_token } = tokenRes;
      setTokens(access_token, refresh_token);

      const meRes = await apiClient.get<MeResponse>("/api/v1/auth/me");
      setUser({
        id: meRes.id,
        email: meRes.email,
        username: meRes.username,
        role: meRes.role as import("@/store/auth-store").UserRole,
        avatar_url: meRes.avatar_url,
      });

      router.replace(safeNextPath(searchParams.get("next")));
    } catch (err) {
      setError(err instanceof Error ? err.message : "ログインに失敗しました");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <AuthShell
      img={PHOTO.stage}
      imgPos="center 30%"
      title="ログイン"
      lead="AXELIA にサインイン"
      alt={<>アカウントをお持ちでない場合は <Link href="/register" className="ns-lnk">新規登録</Link></>}
    >
      <form onSubmit={handleSubmit} className="ns-form">
        {!error && searchParams.get("password_changed") && (
          <div role="status" className="ns-msg" data-tone="ok">
            <CheckCircle2 aria-hidden />
            パスワードを変更しました。新しいパスワードでログインしてください
          </div>
        )}
        {error && (
          <div role="alert" className="ns-msg" data-tone="err">
            <AlertCircle aria-hidden />
            {error}
          </div>
        )}

        <div className="ns-fl">
          <label htmlFor="login-email">メールアドレス</label>
          <input id="login-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            className="ns-inp"
            placeholder="you@example.com"
          />
        </div>

        <div className="ns-fl">
          <div className="ns-lb">
            <label htmlFor="login-password">パスワード</label>
            <Link href="/forgot-password">お忘れですか？</Link>
          </div>
          <PasswordInput id="login-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
            placeholder="••••••••"
          />
        </div>

        <button type="submit" disabled={isLoading} className="ns-btn w-full">
          {isLoading ? "ログイン中..." : "ログイン"}
        </button>
      </form>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
