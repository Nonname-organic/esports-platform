"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { AlertTriangle, BarChart3, Bell, Check, ChevronRight, ClipboardList, Loader2, Lock, Mail, Settings as SettingsIcon, Shield, ShieldCheck } from "lucide-react";
import { apiClient, ApiError } from "@/lib/api-client";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import a from "@/components/night/acct.module.css";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/auth-store";

const inputCls = "ns-inp";

function Notice({ type, msg }: { type: "ok" | "err"; msg: string }) {
  return (
    <p role={type === "ok" ? "status" : "alert"} className="ns-msg mt-4" data-tone={type}>
      {type === "ok" ? <Check aria-hidden /> : <AlertTriangle aria-hidden />}
      {msg}
    </p>
  );
}

/**
 * 試合の成績（K/D/A などの詳細）を公開するか。非公開にすると、個人ページ・分析・ランキング・試合ページの
 * 選手ごとの成績を、本人・大会の主催者・管理者のほかには見せない。勝敗・順位・MVP などの結果は公開のまま。
 */
function StatsVisibility() {
  const qc = useQueryClient();
  const { data: me, isLoading } = useQuery({
    queryKey: ["players", "me"],
    queryFn: () => apiClient.get<{ data: { id: string; stats_public?: boolean } | null }>("/api/v1/players/me"),
    select: (res) => res.data,
  });
  const save = useMutation({
    mutationFn: (value: boolean) => apiClient.patch(`/api/v1/players/${me!.id}`, { stats_public: value }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["players", "me"] }),
  });
  const isPublic = me?.stats_public !== false;

  return (
    <section className={a.card2}>
      <h2><BarChart3 aria-hidden /> 試合の成績の公開</h2>
      <p className={a.lead2}>
        非公開にすると、試合ページのあなたの成績（K/D/A など）はあなた・その大会の主催者・管理者だけに、
        個人ページの成績・分析・ランキングはあなたと管理者だけに見えます。チームへの所属と、勝敗・順位などの試合の結果は公開のままです。
      </p>
      {isLoading ? (
        <Loader2 aria-label="読み込み中" className="mt-4 h-4 w-4 animate-spin text-[var(--dim)]" />
      ) : !me ? (
        <p className={cn(a.lead2, "mt-4")}>
          プレイヤープロフィールを作ると設定できます（<Link href="/players/create" className="ns-lnk">プレイヤー登録</Link>）
        </p>
      ) : (
        <div role="radiogroup" aria-label="試合の成績の公開" className={cn(a.radio2, "mt-4")}>
          {[{ value: true, label: "公開" }, { value: false, label: "非公開" }].map((o) => (
            <button
              key={o.label}
              type="button"
              role="radio"
              aria-checked={isPublic === o.value}
              disabled={save.isPending}
              onClick={() => isPublic !== o.value && save.mutate(o.value)}
              className="disabled:opacity-50"
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
      {save.isSuccess && <Notice type="ok" msg={isPublic ? "成績を公開にしました" : "成績を非公開にしました"} />}
      {save.isError && <Notice type="err" msg={save.error instanceof Error ? save.error.message : "変更に失敗しました"} />}
    </section>
  );
}

export default function SettingsPage() {
  const { ready, authed } = useRequireAuth();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const logout = useAuthStore((s) => s.logout);

  const [newEmail, setNewEmail] = useState("");
  const [emailPw, setEmailPw] = useState("");
  const [emailState, setEmailState] = useState<{ loading: boolean; ok?: string; err?: string }>({ loading: false });

  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [pwState, setPwState] = useState<{ loading: boolean; ok?: string; err?: string }>({ loading: false });

  const [delPw, setDelPw] = useState("");
  const [delConfirm, setDelConfirm] = useState(false);
  const [delState, setDelState] = useState<{ loading: boolean; err?: string }>({ loading: false });

  const [orgState, setOrgState] = useState<{ loading: boolean; ok?: string; err?: string }>({ loading: false });

  // 運営が種別を変えた後も、ログインし直さずに今の種別で表示する（表示だけの読み直し）
  useEffect(() => {
    if (!ready || !authed) return;
    apiClient.get<{ role: string }>("/api/v1/auth/me")
      .then((me) => {
        const current = useAuthStore.getState().user;
        if (current && me.role !== current.role) setUser({ ...current, role: me.role as typeof current.role });
      })
      .catch(() => { /* 失敗しても保存済みの表示のまま */ });
  }, [ready, authed, setUser]);

  if (!ready || !authed) return null;

  const role = user?.role;

  /** 主催者機能の有効・無効を切り替える。大会を持っていると無効化は断られる。 */
  const setOrganizer = async (enabled: boolean) => {
    setOrgState({ loading: true });
    try {
      const res = await apiClient.patch<{ role: string }>(
        "/api/v1/auth/me/organizer", { enabled },
      );
      if (user) setUser({ ...user, role: res.role as typeof user.role });
      setOrgState({
        loading: false,
        ok: enabled ? "主催者機能を有効にしました" : "主催者機能を無効にしました",
      });
    } catch (e) {
      setOrgState({
        loading: false,
        err: e instanceof ApiError ? e.message : "変更に失敗しました",
      });
    }
  };

  const changeEmail = async () => {
    setEmailState({ loading: true });
    try {
      await apiClient.patch("/api/v1/auth/email", { password: emailPw, new_email: newEmail });
      if (user) setUser({ ...user, email: newEmail });
      setEmailState({ loading: false, ok: "メールアドレスを変更しました" });
      setEmailPw("");
    } catch (e) {
      setEmailState({ loading: false, err: e instanceof ApiError ? e.message : "変更に失敗しました" });
    }
  };

  const changePassword = async () => {
    setPwState({ loading: true });
    try {
      await apiClient.patch("/api/v1/auth/password", { current_password: curPw, new_password: newPw });
      // 変更前に発行したトークンは、この端末のものも含めてサーバー側で使えなくなる。
      // 新しいパスワードでログインし直してもらう
      logout();
      window.location.replace("/login?password_changed=1");
    } catch (e) {
      setPwState({ loading: false, err: e instanceof ApiError ? e.message : "変更に失敗しました" });
    }
  };

  const deleteAccount = async () => {
    setDelState({ loading: true });
    try {
      await apiClient.delete("/api/v1/auth/account", { body: JSON.stringify({ password: delPw }) });
      logout();
      router.push("/");
    } catch (e) {
      setDelState({ loading: false, err: e instanceof ApiError ? e.message : "退会に失敗しました" });
    }
  };

  return (
    <>
      <PageHero
        className={a.ac}
        height={270}
        img={PHOTO.stage}
        imgPos="center 50%"
        eyebrow={<><SettingsIcon aria-hidden className="h-3.5 w-3.5" />SETTINGS</>}
        title="ユーザー設定"
        sub={`${user?.username ?? ""} (${user?.email ?? "—"})`}
      />

      <div className={cn("ns-pad", a.acc, a.nar)}>
        {/* 通知設定への導線 */}
        <Link href="/settings/notifications" className={a.ltile}>
          <span className={a.hi}><Bell aria-hidden /></span>
          <span><b>通知設定</b><small>チャネル・種別ごとの通知ON/OFF</small></span>
          <ChevronRight aria-hidden />
        </Link>

        {/* RC4: 所属は本人の承諾で決まる。大会の名簿はチームが載せた時点で参加（質問への回答だけ本人がする） */}
        <div className={a.lt3}>
          {[
            { href: "/settings/memberships", icon: ShieldCheck, title: "所属の確認", note: "本人未確認の所属の確認・否認" },
            { href: "/teams/invitations", icon: Mail, title: "チームからの招待", note: "届いた招待への返事" },
            { href: "/tournaments/roster-invitations", icon: ClipboardList, title: "参加する大会", note: "チームが名簿に載せた大会と、大会の質問への回答" },
          ].map(({ href, icon: Icon, title, note }) => (
            <Link key={href} href={href} className={a.ltile}>
              <span className={a.hi}><Icon aria-hidden /></span>
              <span><b>{title}</b><small>{note}</small></span>
            </Link>
          ))}
        </div>

        <StatsVisibility />

        {/* 主催者機能（ここで切り替えられるのはプレイヤーと主催者だけ。管理者は最初から使える） */}
        {(role === "player" || role === "organizer" || role === "admin") && (
        <section className={a.card2}>
          <h2><Shield aria-hidden /> 主催者機能</h2>
          {role === "admin" ? (
            <p className={a.lead2}>
              管理者アカウントなので、主催者機能はそのまま使えます。サイドバーの「大会を作成」から大会を開けます。
            </p>
          ) : role === "organizer" ? (
            <>
              <p className={a.lead2}>
                有効です。サイドバーの「大会を作成」から大会を開けます。
              </p>
              <button type="button" onClick={() => setOrganizer(false)} disabled={orgState.loading} className="ns-btn-line mt-4">
                {orgState.loading && <Loader2 aria-hidden className="animate-spin" />} 無効にする
              </button>
            </>
          ) : (
            <>
              <p className={a.lead2}>
                大会を主催する場合は有効にしてください。参加者としての利用はそのまま続けられます。
              </p>
              <button type="button" onClick={() => setOrganizer(true)} disabled={orgState.loading} className="ns-btn ns-btn-sm mt-4">
                {orgState.loading && <Loader2 aria-hidden className="animate-spin" />} 主催者機能を有効にする
              </button>
            </>
          )}
          {orgState.ok && <Notice type="ok" msg={orgState.ok} />}
          {orgState.err && <Notice type="err" msg={orgState.err} />}
        </section>
        )}

        {/* メールアドレス変更 */}
        <section className={a.card2}>
          <h2><Mail aria-hidden /> メールアドレス変更</h2>
          <div className="ns-form mt-5 !gap-3">
            <input type="email" name="new-email" autoComplete="off" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className={inputCls} placeholder="新しいメールアドレス" aria-label="新しいメールアドレス" />
            {/* new-password: ブラウザはここに保存済みのパスワードを自動では入れない（ログインのフォームと見なさない） */}
            <input type="password" name="email-change-password" autoComplete="new-password" value={emailPw} onChange={(e) => setEmailPw(e.target.value)} className={inputCls} placeholder="現在のパスワード（確認）" aria-label="現在のパスワード（確認）" />
            <div>
              <button type="button" onClick={changeEmail} disabled={emailState.loading || !newEmail || !emailPw} className="ns-btn ns-btn-sm">
                {emailState.loading && <Loader2 aria-hidden className="animate-spin" />} メールを変更
              </button>
            </div>
          </div>
          {emailState.ok && <Notice type="ok" msg={emailState.ok} />}
          {emailState.err && <Notice type="err" msg={emailState.err} />}
        </section>

        {/* パスワード変更 */}
        <section className={a.card2}>
          <h2><Lock aria-hidden /> パスワード変更</h2>
          <div className="ns-form mt-5 !gap-3">
            <input type="password" value={curPw} onChange={(e) => setCurPw(e.target.value)} className={inputCls} placeholder="現在のパスワード" aria-label="現在のパスワード" />
            <input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} className={inputCls} placeholder="新しいパスワード（8文字以上）" aria-label="新しいパスワード（8文字以上）" />
            <div>
              <button type="button" onClick={changePassword} disabled={pwState.loading || !curPw || newPw.length < 8} className="ns-btn ns-btn-sm">
                {pwState.loading && <Loader2 aria-hidden className="animate-spin" />} パスワードを変更
              </button>
            </div>
          </div>
          {pwState.ok && <Notice type="ok" msg={pwState.ok} />}
          {pwState.err && <Notice type="err" msg={pwState.err} />}
        </section>

        {/* 退会 */}
        <section className={a.card2} data-danger>
          <h2><AlertTriangle aria-hidden /> 退会</h2>
          <p className={a.lead2}>退会するとアカウントは無効化され、ログインできなくなります。</p>
          {!delConfirm ? (
            <button type="button" onClick={() => setDelConfirm(true)} className="ns-btn-danger mt-4">
              退会手続きへ
            </button>
          ) : (
            <div className="ns-form mt-4 !gap-3">
              <input type="password" value={delPw} onChange={(e) => setDelPw(e.target.value)} className={inputCls} placeholder="パスワードを入力して確認" aria-label="パスワードを入力して確認" />
              <div className={a.fbt}>
                <button type="button" onClick={deleteAccount} disabled={delState.loading || !delPw} className="ns-btn-danger">
                  {delState.loading && <Loader2 aria-hidden className="animate-spin" />} 退会する
                </button>
                <button type="button" onClick={() => { setDelConfirm(false); setDelPw(""); setDelState({ loading: false }); }} className="ns-btn-line">
                  キャンセル
                </button>
              </div>
            </div>
          )}
          {delState.err && <Notice type="err" msg={delState.err} />}
        </section>
      </div>
    </>
  );
}
