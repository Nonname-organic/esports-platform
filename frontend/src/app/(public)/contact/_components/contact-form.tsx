"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, Loader2, Mail, MailCheck } from "lucide-react";
import { apiClient, ApiError } from "@/lib/api-client";
import { useAuthStore } from "@/store/auth-store";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import s from "@/components/night/legal.module.css";

const MAX_BODY = 4000;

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
    <>
      <PageHero
        frame="wrap"
        height={300}
        img={PHOTO.venue}
        eyebrow={<><Mail aria-hidden />CONTACT</>}
        title="お問い合わせ"
        sub="内容を確認のうえ、入力したメールアドレスに返信します"
        className={s.hero}
      />
      <div className="ns-wrap">
        <div className={s.narrow}>
          {sent ? (
            <div role="status" className="ns-done">
              <MailCheck aria-hidden />
              <b>お問い合わせを受け付けました</b>
              <p>返信は {email} にお送りします。内容によってはお時間をいただくことがあります。</p>
              <Link href="/" className="ns-btn-ghost ns-btn-sm">トップに戻る</Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="ns-panel ns-form">
              {error && (
                <div role="alert" className="ns-msg" data-tone="err">
                  <AlertCircle aria-hidden />
                  {error}
                </div>
              )}
              <div className="ns-fl">
                <label htmlFor="contact-email">メールアドレス</label>
                <input id="contact-email" type="email" required maxLength={254} autoComplete="email"
                  value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="ns-inp" />
              </div>
              <div className="ns-fl">
                <label htmlFor="contact-subject">件名</label>
                <input id="contact-subject" type="text" required maxLength={120}
                  value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="大会の参加について" className="ns-inp" />
              </div>
              <div className="ns-fl">
                <label htmlFor="contact-body">お問い合わせ内容</label>
                <textarea id="contact-body" required maxLength={MAX_BODY} rows={8}
                  value={body} onChange={(e) => setBody(e.target.value)} className="ns-tarea" />
                <p className={s.count}>{body.length} / {MAX_BODY}</p>
              </div>
              <button type="submit" disabled={isLoading} className="ns-btn w-full">
                {isLoading && <Loader2 className="animate-spin" aria-hidden />}
                送信する
              </button>
              <p className={s.foot}>
                送信内容の取り扱いは
                <Link href="/privacy" className="ns-lnk mx-1">プライバシーポリシー</Link>
                をご覧ください
              </p>
            </form>
          )}
        </div>
      </div>
    </>
  );
}
