"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { AlertTriangle, BarChart3, Bell, Check, ChevronRight, ClipboardList, Loader2, Lock, Mail, Settings as SettingsIcon, Shield, ShieldCheck } from "lucide-react";
import { apiClient, ApiError } from "@/lib/api-client";
import { useAuthStore } from "@/store/auth-store";

const inputCls =
  "w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white placeholder-slate-600 outline-none focus:border-brand-500 transition-colors";

function Notice({ type, msg }: { type: "ok" | "err"; msg: string }) {
  return (
    <p className={`mt-2 flex items-center gap-1.5 text-xs ${type === "ok" ? "text-green-400" : "text-red-400"}`}>
      {type === "ok" ? <Check className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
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
    <section className="mb-5 rounded-2xl border border-white/10 bg-slate-900 p-5">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-bold text-white">
        <BarChart3 className="h-4 w-4 text-brand-400" /> 試合の成績の公開
      </h2>
      <p className="mb-3 text-xs leading-relaxed text-slate-500">
        非公開にすると、試合ページのあなたの成績（K/D/A など）はあなた・その大会の主催者・管理者だけに、
        個人ページの成績・分析・ランキングはあなたと管理者だけに見えます。チームへの所属と、勝敗・順位などの試合の結果は公開のままです。
      </p>
      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
      ) : !me ? (
        <p className="text-xs text-slate-400">
          プレイヤープロフィールを作ると設定できます（<Link href="/players/create" className="text-brand-400 hover:underline">プレイヤー登録</Link>）
        </p>
      ) : (
        <div role="radiogroup" aria-label="試合の成績の公開" className="flex gap-2">
          {[{ value: true, label: "公開" }, { value: false, label: "非公開" }].map((o) => (
            <button
              key={o.label}
              type="button"
              role="radio"
              aria-checked={isPublic === o.value}
              disabled={save.isPending}
              onClick={() => isPublic !== o.value && save.mutate(o.value)}
              className={`rounded-lg border px-4 py-1.5 text-sm font-semibold transition-colors disabled:opacity-50 ${
                isPublic === o.value
                  ? "border-brand-500 bg-brand-500/10 text-brand-400"
                  : "border-white/10 text-slate-400 hover:text-white"
              }`}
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
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-6 flex items-center gap-3">
        <div className="rounded-xl bg-brand-500/10 p-2.5">
          <SettingsIcon className="h-6 w-6 text-brand-400" />
        </div>
        <div>
          <h1 className="text-xl font-black text-white">ユーザー設定</h1>
          <p className="text-sm text-slate-500">{user?.username} ({user?.email ?? "—"})</p>
        </div>
      </div>

      {/* 通知設定への導線 */}
      <Link href="/settings/notifications"
        className="mb-5 flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-900 p-5 hover:border-white/20 transition-colors">
        <div className="rounded-lg bg-brand-500/10 p-2"><Bell className="h-5 w-5 text-brand-400" /></div>
        <div className="flex-1">
          <p className="text-sm font-bold text-white">通知設定</p>
          <p className="text-xs text-slate-500">チャネル・種別ごとの通知ON/OFF</p>
        </div>
        <ChevronRight className="h-4 w-4 text-slate-600" />
      </Link>

      {/* RC4: 所属は本人の承諾で決まる。大会の名簿はチームが載せた時点で参加（質問への回答だけ本人がする） */}
      {[
        { href: "/settings/memberships", icon: ShieldCheck, title: "所属の確認", note: "本人未確認の所属の確認・否認" },
        { href: "/teams/invitations", icon: Mail, title: "チームからの招待", note: "届いた招待への返事" },
        { href: "/tournaments/roster-invitations", icon: ClipboardList, title: "参加する大会", note: "チームが名簿に載せた大会と、大会の質問への回答" },
      ].map(({ href, icon: Icon, title, note }) => (
        <Link key={href} href={href}
          className="mb-5 flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-900 p-5 hover:border-white/20 transition-colors">
          <div className="rounded-lg bg-brand-500/10 p-2"><Icon className="h-5 w-5 text-brand-400" /></div>
          <div className="flex-1">
            <p className="text-sm font-bold text-white">{title}</p>
            <p className="text-xs text-slate-500">{note}</p>
          </div>
          <ChevronRight className="h-4 w-4 text-slate-600" />
        </Link>
      ))}

      <StatsVisibility />

      {/* 主催者機能（ここで切り替えられるのはプレイヤーと主催者だけ。管理者は最初から使える） */}
      {(role === "player" || role === "organizer" || role === "admin") && (
      <section className="mb-5 rounded-2xl border border-white/10 bg-slate-900 p-5">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-white">
          <Shield className="h-4 w-4 text-brand-400" /> 主催者機能
        </h2>
        {role === "admin" ? (
          <p className="text-xs text-slate-400">
            管理者アカウントなので、主催者機能はそのまま使えます。サイドバーの「大会を作成」から大会を開けます。
          </p>
        ) : role === "organizer" ? (
          <>
            <p className="text-xs text-slate-400">
              有効です。サイドバーの「大会を作成」から大会を開けます。
            </p>
            <button onClick={() => setOrganizer(false)} disabled={orgState.loading}
              className="mt-3 flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-sm font-bold text-slate-300 hover:bg-white/5 disabled:opacity-40 transition-colors">
              {orgState.loading && <Loader2 className="h-4 w-4 animate-spin" />} 無効にする
            </button>
          </>
        ) : (
          <>
            <p className="text-xs text-slate-400">
              大会を主催する場合は有効にしてください。参加者としての利用はそのまま続けられます。
            </p>
            <button onClick={() => setOrganizer(true)} disabled={orgState.loading}
              className="mt-3 flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-40 transition-colors">
              {orgState.loading && <Loader2 className="h-4 w-4 animate-spin" />} 主催者機能を有効にする
            </button>
          </>
        )}
        {orgState.ok && <Notice type="ok" msg={orgState.ok} />}
        {orgState.err && <Notice type="err" msg={orgState.err} />}
      </section>
      )}

      {/* メールアドレス変更 */}
      <section className="mb-5 rounded-2xl border border-white/10 bg-slate-900 p-5">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-white">
          <Mail className="h-4 w-4 text-brand-400" /> メールアドレス変更
        </h2>
        <div className="space-y-3">
          <input type="email" name="new-email" autoComplete="off" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className={inputCls} placeholder="新しいメールアドレス" />
          {/* new-password: ブラウザはここに保存済みのパスワードを自動では入れない（ログインのフォームと見なさない） */}
          <input type="password" name="email-change-password" autoComplete="new-password" value={emailPw} onChange={(e) => setEmailPw(e.target.value)} className={inputCls} placeholder="現在のパスワード（確認）" />
          <button onClick={changeEmail} disabled={emailState.loading || !newEmail || !emailPw}
            className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-40 transition-colors">
            {emailState.loading && <Loader2 className="h-4 w-4 animate-spin" />} メールを変更
          </button>
          {emailState.ok && <Notice type="ok" msg={emailState.ok} />}
          {emailState.err && <Notice type="err" msg={emailState.err} />}
        </div>
      </section>

      {/* パスワード変更 */}
      <section className="mb-5 rounded-2xl border border-white/10 bg-slate-900 p-5">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-white">
          <Lock className="h-4 w-4 text-brand-400" /> パスワード変更
        </h2>
        <div className="space-y-3">
          <input type="password" value={curPw} onChange={(e) => setCurPw(e.target.value)} className={inputCls} placeholder="現在のパスワード" />
          <input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} className={inputCls} placeholder="新しいパスワード（8文字以上）" />
          <button onClick={changePassword} disabled={pwState.loading || !curPw || newPw.length < 8}
            className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-40 transition-colors">
            {pwState.loading && <Loader2 className="h-4 w-4 animate-spin" />} パスワードを変更
          </button>
          {pwState.ok && <Notice type="ok" msg={pwState.ok} />}
          {pwState.err && <Notice type="err" msg={pwState.err} />}
        </div>
      </section>

      {/* 退会 */}
      <section className="rounded-2xl border border-red-500/20 bg-red-500/5 p-5">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-red-400">
          <AlertTriangle className="h-4 w-4" /> 退会
        </h2>
        <p className="mb-4 text-xs text-slate-500">退会するとアカウントは無効化され、ログインできなくなります。</p>
        {!delConfirm ? (
          <button onClick={() => setDelConfirm(true)}
            className="rounded-lg border border-red-500/30 px-4 py-2 text-sm text-red-400 hover:bg-red-500/10 transition-colors">
            退会手続きへ
          </button>
        ) : (
          <div className="space-y-3">
            <input type="password" value={delPw} onChange={(e) => setDelPw(e.target.value)} className={inputCls} placeholder="パスワードを入力して確認" />
            <div className="flex gap-2">
              <button onClick={deleteAccount} disabled={delState.loading || !delPw}
                className="flex items-center gap-2 rounded-lg bg-red-500 px-4 py-2 text-sm font-bold text-white hover:bg-red-600 disabled:opacity-40 transition-colors">
                {delState.loading && <Loader2 className="h-4 w-4 animate-spin" />} 退会する
              </button>
              <button onClick={() => { setDelConfirm(false); setDelPw(""); setDelState({ loading: false }); }}
                className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors">
                キャンセル
              </button>
            </div>
            {delState.err && <Notice type="err" msg={delState.err} />}
          </div>
        )}
      </section>
    </div>
  );
}
