"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, Mail, MailCheck } from "lucide-react";
import { apiClient, ApiError } from "@/lib/api-client";
import { useAuthStore } from "@/store/auth-store";

const MAX_BODY = 4000;
const inputCls =
  "w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-slate-600 outline-none transition-colors focus:border-brand-500";

/** お問い合わせ。info@axelia-esports.jp に届き、管理画面の通知にも残る（返信は入力したアドレスへ）。 */
export function ContactForm() {
  const userEmail = useAuthStore((s) => s.user?.email);
  const [email, setEmail] = useState(userEmail ?? "");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sent, setSent] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      await apiClient.post("/api/v1/inquiries", { email, subject, body });
      setSent(true);
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      setError(
        status === 429 ? "続けて送信されたため、受け付けを止めています。少し時間をおいてお試しください"
        : status === 422 ? "入力内容を確認してください（メールアドレスの形式、件名と内容が空でないか）"
        : "送信に失敗しました。時間をおいて再度お試しください",
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-500/10">
            <Mail className="h-6 w-6 text-brand-400" />
          </div>
          <h1 className="text-xl font-black text-white">お問い合わせ</h1>
          <p className="mt-1 text-sm text-slate-400">内容を確認のうえ、入力したメールアドレスに返信します</p>
        </div>

        {sent ? (
          <div className="rounded-2xl border border-green-500/20 bg-green-500/5 p-6 text-center">
            <MailCheck className="mx-auto mb-2 h-8 w-8 text-green-400" />
            <p className="text-sm font-semibold text-white">お問い合わせを受け付けました</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              返信は {email} にお送りします。内容によってはお時間をいただくことがあります。
            </p>
            <Link href="/" className="mt-4 inline-block text-sm text-brand-400 hover:text-brand-300">
              トップに戻る
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-6">
            {error && (
              <p className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400">{error}</p>
            )}
            <div>
              <label htmlFor="contact-email" className="mb-1.5 block text-sm font-medium text-slate-400">メールアドレス</label>
              <input id="contact-email" type="email" required maxLength={254} autoComplete="email"
                value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className={inputCls} />
            </div>
            <div>
              <label htmlFor="contact-subject" className="mb-1.5 block text-sm font-medium text-slate-400">件名</label>
              <input id="contact-subject" type="text" required maxLength={120}
                value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="大会の参加について" className={inputCls} />
            </div>
            <div>
              <label htmlFor="contact-body" className="mb-1.5 block text-sm font-medium text-slate-400">お問い合わせ内容</label>
              <textarea id="contact-body" required maxLength={MAX_BODY} rows={8}
                value={body} onChange={(e) => setBody(e.target.value)} className={`${inputCls} resize-y`} />
              <p className="mt-1 text-right text-[11px] text-slate-600">{body.length} / {MAX_BODY}</p>
            </div>
            <button type="submit" disabled={isLoading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-3 text-sm font-bold text-white transition-colors hover:bg-brand-500 disabled:opacity-50">
              {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              送信する
            </button>
            <p className="text-center text-xs text-slate-500">
              送信内容の取り扱いは
              <Link href="/privacy" className="mx-1 text-brand-400 hover:text-brand-300">プライバシーポリシー</Link>
              をご覧ください
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
