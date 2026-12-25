"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertCircle, Check, KeyRound, Loader2 } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { AuthShell } from "@/components/night/auth-shell";
import { PasswordInput } from "@/components/night/password-input";
import { PHOTO } from "@/components/night/photos";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [done, setDone] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("確認用パスワードが一致しません");
      return;
    }
    setIsLoading(true);
    try {
      await apiClient.post("/api/v1/auth/reset-password", {
        token,
        new_password: password,
      });
      setDone(true);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "リンクが無効か期限切れです。もう一度リセットを依頼してください",
      );
    } finally {
      setIsLoading(false);
    }
  }

  if (!token) {
    return (
      <div role="alert" className="ns-done" data-tone="bad">
        <AlertCircle aria-hidden />
        <b>リンクが不正です</b>
        <Link href="/forgot-password" className="ns-btn-ghost ns-btn-sm">再設定をやり直す</Link>
      </div>
    );
  }

  if (done) {
    return (
      <div role="status" className="ns-done">
        <Check aria-hidden />
        <b>パスワードを変更しました</b>
        <Link href="/login" className="ns-btn ns-btn-sm">新しいパスワードでログイン</Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="ns-form">
      {error && (
        <div role="alert" className="ns-msg" data-tone="err">
          <AlertCircle aria-hidden />
          {error}
        </div>
      )}
      <div className="ns-fl">
        <label htmlFor="reset-password">新しいパスワード</label>
        <PasswordInput
          id="reset-password"
          required
          minLength={8}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="8文字以上"
          visible={showPassword}
          onVisibleChange={setShowPassword}
        />
      </div>
      <div className="ns-fl">
        <label htmlFor="reset-password-confirm">新しいパスワード（確認）</label>
        <input
          id="reset-password-confirm"
          type={showPassword ? "text" : "password"}
          required
          minLength={8}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className="ns-inp"
        />
      </div>
      <button type="submit" disabled={isLoading} className="ns-btn w-full">
        {isLoading && <Loader2 className="animate-spin" aria-hidden />}
        パスワードを変更する
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell img={PHOTO.stage} imgPos="center 30%" mark={<KeyRound aria-hidden />} title="パスワードの再設定">
      <Suspense fallback={null}>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
