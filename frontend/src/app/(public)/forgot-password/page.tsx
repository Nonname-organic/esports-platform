"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, KeyRound, Loader2, MailCheck } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { AuthShell } from "@/components/night/auth-shell";
import { PHOTO } from "@/components/night/photos";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      await apiClient.post("/api/v1/auth/forgot-password", { email });
      setSent(true);
    } catch {
      setError("送信に失敗しました。時間をおいて再度お試しください");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <AuthShell
      img={PHOTO.stage}
      imgPos="center 30%"
      mark={<KeyRound aria-hidden />}
      title="パスワードをお忘れですか？"
      lead="登録済みのメールアドレスに再設定用のリンクを送ります"
    >
      {sent ? (
        <div role="status" className="ns-done">
          <MailCheck aria-hidden />
          <b>送信を受け付けました</b>
          <p>
            登録済みのアドレスであれば数分以内にメールが届きます。
            <br />
            リンクの有効期限は30分です。
          </p>
          <Link href="/login" className="ns-btn-ghost ns-btn-sm">ログインに戻る</Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="ns-form">
          {error && (
            <div role="alert" className="ns-msg" data-tone="err">
              <AlertCircle aria-hidden />
              {error}
            </div>
          )}
          <div className="ns-fl">
            <label htmlFor="forgot-email">メールアドレス</label>
            <input
              id="forgot-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="ns-inp"
            />
          </div>
          <button type="submit" disabled={isLoading} className="ns-btn w-full">
            {isLoading && <Loader2 className="animate-spin" aria-hidden />}
            再設定メールを送る
          </button>
          <p className="text-center text-[13px]">
            <Link href="/login" className="ns-lnk">ログインに戻る</Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
}
