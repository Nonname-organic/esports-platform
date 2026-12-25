"use client";

import { Fragment, useState, use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Trophy, ChevronRight, ChevronDown, CheckCircle2, XCircle, Clock, Users,
  Settings, Trash2, Zap, BarChart2, AlertCircle, Shield, History,
  RefreshCw, ExternalLink, FileText, Loader2, ScrollText, Palette, UserCog, Table2,
  Check, X, ClipboardList,
} from "lucide-react";
import { useTournamentPermissions } from "@/features/tournament-staff/api/staff-api";
import { StaffPanel } from "@/features/tournament-staff/components/staff-panel";
import { EntryFormEditor } from "@/features/participants/components/entry-form-editor";
import { tournamentApi, type RegistrationInfo } from "@/features/tournaments/api/tournament-api";
import { rosterApi } from "@/features/rosters/api/roster-api";
import { useTeamMembers } from "@/features/teams/hooks/use-teams";
import { useTournamentAudit } from "@/features/audit/hooks/use-audit";
import { AuditLogTable } from "@/components/audit-log-table";
import { RulesEditor } from "@/components/rules-editor";
import { StatusChangeConfirm } from "@/features/tournaments/components/status-change-confirm";
import { BracketView } from "@/features/tournaments/components/bracket/bracket-view";
import { themeFromRules } from "@/features/tournaments/components/bracket/theme";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import a from "@/components/night/acct.module.css";
import o from "@/components/night/org.module.css";
import { cn, formatDate, getStatusLabel, getStatusTone } from "@/lib/utils";
import type { BracketTheme, TournamentDetail, TournamentStatus } from "@/types/tournament";

// ── ステータスフロー ───────────────────────────────────────────────────────────
const STATUS_FLOW: { status: TournamentStatus; label: string; icon: React.ElementType }[] = [
  { status: "draft", label: "下書き", icon: Clock },
  { status: "registration_open", label: "受付中", icon: Users },
  { status: "registration_closed", label: "受付終了", icon: XCircle },
  { status: "ongoing", label: "開催中", icon: Zap },
  { status: "completed", label: "完了", icon: CheckCircle2 },
];

// ステータスは日程に応じてバックエンドが自動更新する（手動遷移は廃止）。
// 運営の手動操作は draft → 公開（registration_open）のみ。

// ── 大会の方式（RC4）─────────────────────────────────────────────────────────
const FORMAT_LABEL: Record<string, string> = {
  single_elimination: "シングルエリミネーション",
  double_elimination: "ダブルエリミネーション",
  round_robin: "ラウンドロビン",
  swiss: "スイス式",
};

const NOT_STARTED: TournamentStatus[] = ["draft", "registration_open", "registration_closed", "check_in"];

/**
 * RC4 より前からある大会（legacy）は名簿が無く、開催中にできない。未開始のうちに主催者が
 * 名簿の方式へ切り替える（一方向）。切り替えた後は、各チームが名簿を作り、選手が参加を承認する。
 */
function RosterModeCard({ tournament }: { tournament: TournamentDetail }) {
  const qc = useQueryClient();
  const switchMode = useMutation({
    mutationFn: () => rosterApi.switchToRoster(String(tournament.id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tournament", String(tournament.id)] }),
  });
  if (tournament.roster_mode !== "legacy") {
    const size = tournament.lineup_size ?? (tournament.game === "VALORANT" ? 5 : null);
    const max = tournament.roster_max ?? (tournament.game === "VALORANT" ? 7 : null);
    return (
      <section className={a.card2}>
        <h2><ClipboardList aria-hidden />大会の方式: 名簿</h2>
        <p className={a.lead2}>
          出場 {size ?? "未設定"} 人・名簿 {max ?? "未設定"} 人まで。
          {tournament.roster_locked_at ? " 名簿は固定済みです（変更には理由が要ります）" : " 名簿は大会の開始で固定されます"}
        </p>
      </section>
    );
  }
  const canSwitch = NOT_STARTED.includes(tournament.status);
  return (
    <section className={a.card2} data-warn="">
      <h2><AlertCircle aria-hidden /> 名簿の無い旧方式の大会です</h2>
      <p className={a.lead2}>
        {canSwitch
          ? "このままでは開催中にできず、試合も開始できません。名簿の方式に切り替えると、各チームが出場する選手を名簿に載せ、選手本人が承認します（元には戻せません）"
          : "この大会は旧方式のまま記録を残します。試合の開始・再開はできません"}
      </p>
      {canSwitch && (
        <button
          type="button"
          disabled={switchMode.isPending}
          onClick={() => {
            if (window.confirm("名簿の方式に切り替えますか？（元には戻せません）")) switchMode.mutate();
          }}
          className="ns-btn ns-btn-sm mt-4"
        >
          {switchMode.isPending ? "切り替え中..." : "名簿の方式に切り替える"}
        </button>
      )}
      {switchMode.isError && (
        <p role="alert" className="ns-msg mt-3" data-tone="err">
          {switchMode.error instanceof Error ? switchMode.error.message : "切り替えに失敗しました"}
        </p>
      )}
    </section>
  );
}

// ── メンバー役割ラベル ───────────────────────────────────────────────────────
const MEMBER_ROLE_LABEL: Record<string, string> = {
  captain: "キャプテン", player: "プレイヤー", substitute: "補欠",
  coach: "コーチ", analyst: "アナリスト", manager: "マネージャー",
};

// ── ロスター展開 ─────────────────────────────────────────────────────────────
function RegistrationRoster({ teamId }: { teamId: string }) {
  const { data: members, isLoading } = useTeamMembers(teamId);

  if (isLoading) {
    return <p className={o.ldg}><Loader2 aria-hidden className="animate-spin" /> メンバーを読み込み中...</p>;
  }
  if (!members || members.length === 0) {
    return <p className={o.ldg}>登録メンバーがいません</p>;
  }
  return (
    <div>
      {members.map((m) => (
        <div key={m.id} className={o.mem}>
          <span className={o.av3}>
            {m.avatar_url ? <img src={m.avatar_url} alt="" /> : (m.in_game_name ?? m.username ?? "?").charAt(0)}
          </span>
          <p className={o.nm3}>
            <b>{m.in_game_name ?? m.username ?? "Unknown"}</b>
            {m.jersey_number != null && <em>#{m.jersey_number}</em>}
            {m.username && m.in_game_name && m.username !== m.in_game_name && <small>@{m.username}</small>}
          </p>
          <span className={o.rl3}>{MEMBER_ROLE_LABEL[m.role] ?? m.role}</span>
          {m.player_id && (
            <Link href={`/players/${m.player_id}`} target="_blank" className={o.lk3} title="プロフィール" aria-label="プロフィール">
              <ExternalLink aria-hidden />
            </Link>
          )}
        </div>
      ))}
    </div>
  );
}

// ── 登録カード ─────────────────────────────────────────────────────────────────
function RegistrationRow({
  reg, onApprove, onReject, isPending,
}: {
  reg: RegistrationInfo;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  isPending: boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  const statusLabel = {
    pending: "審査中",
    approved: "承認済",
    rejected: "却下",
    withdrawn: "取下げ",
    waitlisted: "補欠",
  }[reg.status];
  const toggle = () => setExpanded((v) => !v);

  return (
    <div className={o.rg}>
      <div className={o.hd}>
        <button type="button" onClick={toggle} className={o.xp} aria-expanded={expanded}
          title={expanded ? "閉じる" : "メンバーを表示"} aria-label={expanded ? "閉じる" : "メンバーを表示"}>
          <ChevronDown aria-hidden />
        </button>
        <span className={o.rlg}>
          {reg.team_logo_url ? <img src={reg.team_logo_url} alt="" /> : reg.team_tag.slice(0, 2)}
        </span>
        <button type="button" onClick={toggle} className={o.nm2}>
          <b>{reg.team_name}</b>
          <small>[{reg.team_tag}] · {new Date(reg.registered_at).toLocaleDateString("ja-JP")}</small>
        </button>
        <Link href={`/teams/${reg.team_id}`} target="_blank" className={o.lk3}>
          <ExternalLink aria-hidden /> チーム
        </Link>
        <span className={o.rs} data-s={reg.status}>{statusLabel}</span>
        {/* 審査中に加え、補欠（自動承認の定員超過分）も繰り上げ承認できる。辞退済みは承認し直すと取り消せる */}
        {(reg.status === "pending" || reg.status === "waitlisted" || reg.status === "withdrawn") && (
          <div className={o.ib2s}>
            <button
              type="button"
              onClick={() => onApprove(reg.id)}
              disabled={isPending}
              className={o.ib2}
              data-ok=""
              title={reg.status === "waitlisted" ? "繰り上げ承認" : reg.status === "withdrawn" ? "辞退を取り消して承認" : "承認"}
              aria-label={reg.status === "waitlisted" ? "繰り上げ承認" : reg.status === "withdrawn" ? "辞退を取り消して承認" : "承認"}
            >
              <Check aria-hidden />
            </button>
            {reg.status !== "withdrawn" && (
              <button type="button" onClick={() => onReject(reg.id)} disabled={isPending} className={o.ib2} data-no=""
                title="却下" aria-label="却下">
                <X aria-hidden />
              </button>
            )}
          </div>
        )}
      </div>

      {/* 申請メンバー（ロスター）と申請メモ: 主催者が中身を確認 */}
      {expanded && (
        <div className={o.bd2}>
          <RegistrationRoster teamId={reg.team_id} />
          {reg.notes && <div className={o.memo}><b>申請メモ</b>{reg.notes}</div>}
        </div>
      )}
    </div>
  );
}

// ── メインページ ──────────────────────────────────────────────────────────────
export default function TournamentManagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<"overview" | "registrations" | "bracket" | "rules" | "audit" | "staff" | "settings">("overview");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  /** 確認ダイアログで保留中のステータス変更（null = 非表示） */
  const [confirmStatus, setConfirmStatus] = useState<TournamentStatus | null>(null);

  const { data: tournamentRes, isLoading, refetch } = useQuery({
    queryKey: ["tournament", id],
    queryFn: () => tournamentApi.get(id),
    select: (res) => res.data,
  });

  // 主催者・管理者はすべて、大会スタッフは任された種類だけ（判定はサーバーが毎回行う）
  const perms = useTournamentPermissions(id);
  const canSeeRegistrations = perms.can("registrations") || perms.can("bracket") || perms.can("status");

  const { data: regsRes, refetch: refetchRegs } = useQuery({
    queryKey: ["tournament-registrations", id],
    queryFn: () => tournamentApi.listRegistrations(id),
    select: (res) => res.data,
    // 申請数は上の数字・確認ダイアログ・ブラケットタブの承認数表示にも使うので、どのタブでも読む
    enabled: canSeeRegistrations,
  });

  const { data: auditItems, isLoading: auditLoading } = useTournamentAudit(id, activeTab === "audit");

  const changeStatus = useMutation({
    mutationFn: (status: TournamentStatus) => tournamentApi.changeStatus(id, status),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tournament", id] });
      qc.invalidateQueries({ queryKey: ["tournament-registrations", id] });
      refetch();
      setConfirmStatus(null);
    },
  });

  const updateReg = useMutation({
    mutationFn: ({ regId, status }: { regId: string; status: "approved" | "rejected" }) =>
      tournamentApi.updateRegistration(id, regId, status),
    onSuccess: () => refetchRegs(),
  });

  const generateBracket = useMutation({
    mutationFn: () => tournamentApi.generateBracket(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tournament", id] });
      // 生成後はページ遷移せず、この画面のブラケットタブに切り替えて結果を見せる
      qc.invalidateQueries({ queryKey: ["bracket", id] });
      setActiveTab("bracket");
    },
  });

  const deleteTournament = useMutation({
    mutationFn: () => tournamentApi.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tournaments", "mine"] });
      router.push("/dashboard");
    },
  });

  const tournament = tournamentRes;
  const registrations = regsRes ?? [];
  const pendingCount = registrations.filter((r) => r.status === "pending").length;
  const approvedCount = registrations.filter((r) => r.status === "approved").length;

  if (isLoading || !tournament) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 aria-label="読み込み中" className="h-8 w-8 animate-spin text-[var(--v2)]" />
      </div>
    );
  }

  const currentStepIdx = STATUS_FLOW.findIndex((s) => s.status === tournament.status);

  return (
    <>
      <PageHero
        img={tournament.banner_url || PHOTO.venue}
        imgPos="center 45%"
        height={300}
        crumb={
          <nav aria-label="パンくずリスト" className="ns-crumb">
            <Link href="/dashboard">ダッシュボード</Link>
            <ChevronRight aria-hidden />
            <span aria-current="page" className="min-w-0 shrink truncate">{tournament.name}</span>
          </nav>
        }
        eyebrow={<><Trophy aria-hidden className="h-3.5 w-3.5" />MANAGE</>}
        title={tournament.name}
        sub={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="ns-tg" data-en="" data-tone="v">{tournament.game}</span>
            <span className="ns-badge" data-tone={getStatusTone(tournament.status)}>{getStatusLabel(tournament.status)}</span>
          </span>
        }
        actions={
          <>
            <Link href={`/tournaments/${id}`} target="_blank" className="ns-btn-line">
              <ExternalLink aria-hidden />公開ページ
            </Link>
            <button type="button" onClick={() => refetch()} aria-label="再読み込み" title="再読み込み" className="ns-btn-line !px-3">
              <RefreshCw aria-hidden />
            </button>
          </>
        }
      />

      <div className={cn("ns-pad", o.wide)}>
      {/* ステータス（手動変更） */}
      <section className={a.card2}>
        <h2>ステータス {perms.can("status") && <small className={o.h2s}>クリックで変更できます</small>}</h2>

        {/* 現在のフロー表示 */}
        <div className={o.flow}>
          {STATUS_FLOW.map((s, i) => {
            const isDone = i < currentStepIdx;
            const isActive = i === currentStepIdx;
            return (
              <Fragment key={s.status}>
                <span className={o.fs} data-s={isActive ? "on" : isDone ? "done" : undefined}>
                  <s.icon aria-hidden />
                  {s.label}
                </span>
                {i < STATUS_FLOW.length - 1 && <ChevronRight aria-hidden data-done={isDone ? "" : undefined} />}
              </Fragment>
            );
          })}
        </div>

        {/* 手動変更ボタン */}
        {perms.can("status") && (<>
        <div className={o.sbt}>
          {STATUS_FLOW.map((s) => {
            const isCurrent = tournament.status === s.status;
            return (
              <button
                key={s.status}
                type="button"
                onClick={() => {
                  if (isCurrent) return;
                  // 当落が確定する/巻き戻す操作は確認してから実行する
                  if (s.status === "registration_closed" || tournament.status === "registration_closed") {
                    setConfirmStatus(s.status);
                  } else {
                    changeStatus.mutate(s.status);
                  }
                }}
                disabled={changeStatus.isPending || isCurrent}
                aria-current={isCurrent ? "true" : undefined}
              >
                <s.icon aria-hidden />
                {isCurrent ? `${s.label}（現在）` : s.label}
              </button>
            );
          })}
        </div>
        {changeStatus.isError && (
          <p role="alert" className="ns-msg mt-3" data-tone="err">
            {changeStatus.error instanceof Error ? changeStatus.error.message : "変更に失敗しました"}
          </p>
        )}
        <p className={o.fhint}>
          ※ 手動で変更すると、日程による自動更新は行われなくなります。
        </p>
        </>)}
      </section>

      {perms.isOwner && <RosterModeCard tournament={tournament} />}

      {/* 統計カード */}
      <div className={o.st3}>
        <div><b>{tournament.registered_teams}/{tournament.max_teams}</b><small>参加チーム</small></div>
        <div><b data-c={pendingCount > 0 ? "y" : "f"}>{pendingCount}</b><small>申請中</small></div>
        <div><b data-c="g">{approvedCount}</b><small>承認済</small></div>
      </div>

      {/* タブ */}
      <nav className={o.otabs} aria-label="大会管理のタブ">
        {[
          { id: "overview", label: "概要", icon: BarChart2, show: true },
          { id: "registrations", label: `参加申請${pendingCount > 0 ? ` (${pendingCount})` : ""}`, icon: Users, show: perms.can("registrations") },
          { id: "bracket", label: "ブラケット", icon: Shield, show: true },
          { id: "rules", label: "ルール", icon: ScrollText, show: perms.can("info") },
          { id: "audit", label: "ログ", icon: History, show: perms.isOwner },
          { id: "staff", label: "スタッフ", icon: UserCog, show: perms.isOwner || perms.role === "staff" },
          { id: "settings", label: "設定", icon: Settings, show: perms.isOwner || perms.can("info") || perms.can("bracket") },
        ].filter((tab) => tab.show).map(({ id: tabId, label, icon: Icon }) => (
          <button
            key={tabId}
            type="button"
            onClick={() => setActiveTab(tabId as typeof activeTab)}
            aria-current={activeTab === tabId ? "page" : undefined}
          >
            <Icon aria-hidden />
            {label}
          </button>
        ))}
        {/* 034: 運営用の参加者一覧（横に長い表なので別のページ） */}
        {(perms.can("registrations") || perms.can("lineups")) && (
          <Link href={`/organizer/tournaments/${id}/participants`}>
            <Table2 aria-hidden />
            参加者一覧
          </Link>
        )}
      </nav>

      {/* 概要タブ */}
      {activeTab === "overview" && (
        <div className="space-y-[18px]">
          <section className={a.card2}>
            <h2>大会情報</h2>
            <dl className={o.dl2}>
              {[
                { label: "形式", value: FORMAT_LABEL[tournament.format] ?? tournament.format },
                { label: "最大チーム数", value: `${tournament.max_teams}` },
                { label: "賞金", value: tournament.prize_pool ? `¥${Number(tournament.prize_pool).toLocaleString()}` : "なし" },
                { label: "チェックイン", value: tournament.require_check_in ? "必要" : "不要" },
                ...(tournament.start_at ? [{ label: "開始日", value: formatDate(tournament.start_at) }] : []),
                ...(tournament.registration_end_at ? [{ label: "受付終了", value: formatDate(tournament.registration_end_at) }] : []),
              ].map(({ label, value }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          {tournament.description && (
            <section className={a.card2}>
              <h2>説明</h2>
              <p className={o.desc}>{tournament.description}</p>
            </section>
          )}
          {tournament.attachments && tournament.attachments.length > 0 && (
            <section className={a.card2}>
              <h2>添付ファイル</h2>
              <ul className={o.att}>
                {tournament.attachments.map((f) => (
                  <li key={f.key}>
                    <a href={f.url} target="_blank" rel="noopener noreferrer">
                      <FileText aria-hidden />
                      <span>{f.name}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* 参加申請タブ */}
      {activeTab === "registrations" && (
        <div className="space-y-3">
          <Link href={`/organizer/tournaments/${id}/participants`} className={a.ltile}>
            <span className={a.hi}><Table2 aria-hidden /></span>
            <span>
              <b>参加者一覧（表）を開く</b>
              <small>読み方・Riot ID・質問の回答・ポイントを並べて見る、直す、CSV に書き出す</small>
            </span>
            <ChevronRight aria-hidden />
          </Link>
          {registrations.length === 0 ? (
            <div className="ns-empty !py-12">
              <Users aria-hidden />
              <b>参加申請がありません</b>
            </div>
          ) : (
            <>
              {pendingCount > 0 && (
                <p className="ns-msg" data-tone="warn">
                  <AlertCircle aria-hidden />
                  {pendingCount}件の申請が審査待ちです
                </p>
              )}
              <div>
                {registrations.map((reg) => (
                  <RegistrationRow
                    key={reg.id}
                    reg={reg}
                    onApprove={(regId) => updateReg.mutate({ regId, status: "approved" })}
                    onReject={(regId) => updateReg.mutate({ regId, status: "rejected" })}
                    isPending={updateReg.isPending}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ブラケットタブ */}
      {activeTab === "bracket" && (
        <div className="space-y-[18px]">
          <section className={a.card2}>
            <h2>ブラケット生成</h2>
            <p className={a.lead2}>
              参加受付終了後にブラケットを生成できます。
              現在 {approvedCount} チームが承認されています。
            </p>
            <p className={a.lead2}>
              生成後は「ブラケットを見る」から各試合を選び、「試合を管理」で
              スコア登録や配信設定を行えます。配信に設定した試合には
              ブラケット上に「配信」と表示されます。
            </p>
            <div className={cn(a.fbt, "mt-4")}>
              {perms.can("bracket") && (
              <button
                type="button"
                onClick={() => generateBracket.mutate()}
                disabled={generateBracket.isPending || !["registration_closed", "check_in", "ongoing"].includes(tournament.status)}
                className="ns-btn ns-btn-sm"
              >
                <Shield aria-hidden />
                {generateBracket.isPending ? "生成中..." : "ブラケット生成"}
              </button>
              )}
              <Link href={`/tournaments/${id}/bracket`} className="ns-btn-line">
                <ExternalLink aria-hidden />
                ブラケットを見る
              </Link>
              {perms.can("bracket") && (
              <Link href={`/organizer/tournaments/${id}/edit#bracket-design`} className="ns-btn-line">
                <Palette aria-hidden />
                デザインを変更
              </Link>
              )}
            </div>
            {generateBracket.isError && (
              <p role="alert" className="ns-msg mt-3" data-tone="err">
                {generateBracket.error instanceof Error ? generateBracket.error.message : "生成に失敗しました"}
              </p>
            )}
          </section>

          {/* 生成済みブラケットはこの画面内に表示する（別ページへ飛ばさない） */}
          <OrganizerBracket tournamentId={id} theme={themeFromRules(tournament.rules)} />
        </div>
      )}

      {/* ルールタブ */}
      {activeTab === "rules" && (
        <div className="space-y-3">
          <p className={a.lead2}>
            Section構造でルールを編集します。入力した内容は公開ページの「Rules」タブに表示されます。
          </p>
          <RulesEditor tournamentId={id} />
        </div>
      )}

      {/* 監査ログタブ */}
      {activeTab === "audit" && (
        <div className="space-y-3">
          <p className={a.lead2}>この大会に対する操作履歴（主催者・Admin のみ閲覧可）</p>
          <section className={a.card2}>
            <AuditLogTable items={auditItems} isLoading={auditLoading} />
          </section>
        </div>
      )}

      {/* スタッフタブ */}
      {activeTab === "staff" && <StaffPanel tournamentId={id} isOwner={perms.isOwner} />}

      {/* 設定タブ */}
      {activeTab === "settings" && (
        <div className="space-y-[18px]">
          {(perms.can("info") || perms.can("bracket")) && (
          <section className={a.card2}>
            <h2>大会設定</h2>
            <div className="mt-4">
              <Link
                href={perms.can("info") ? `/organizer/tournaments/${id}/edit` : `/organizer/tournaments/${id}/edit#bracket-design`}
                className="ns-btn-line"
              >
                <Settings aria-hidden />
                {perms.can("info") ? "大会情報を編集" : "トーナメント表のデザインを編集"}
              </Link>
            </div>
          </section>
          )}

          {perms.can("info") && <EntryFormEditor tournament={tournament} />}

          {perms.isOwner && (
          <section className={a.card2} data-danger="">
            <h2>危険な操作</h2>
            <p className={a.lead2}>大会を削除すると全データが失われ、復元できません。</p>
            {!showDeleteConfirm ? (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                disabled={tournament.status === "ongoing"}
                className="ns-btn-danger mt-4"
              >
                <Trash2 aria-hidden />
                大会を削除
              </button>
            ) : (
              <div className="mt-4">
                <p className="text-[13.5px] font-bold text-[#ffb1bd]">本当に削除しますか？</p>
                <div className={cn(a.fbt, "mt-2.5")}>
                  <button
                    type="button"
                    onClick={() => deleteTournament.mutate()}
                    disabled={deleteTournament.isPending}
                    className="ns-btn-danger"
                  >
                    {deleteTournament.isPending ? "削除中..." : "削除する"}
                  </button>
                  <button type="button" onClick={() => setShowDeleteConfirm(false)} className="ns-btn-line">
                    キャンセル
                  </button>
                </div>
              </div>
            )}
          </section>
          )}
        </div>
      )}
      </div>

      {/* ステータス変更の確認（当落が確定する / 確定後に巻き戻す操作） */}
      <StatusChangeConfirm
        target={confirmStatus}
        backLabel={STATUS_FLOW.find((s) => s.status === confirmStatus)?.label}
        tournament={tournament}
        registrations={registrations}
        busy={changeStatus.isPending}
        onConfirm={() => confirmStatus && changeStatus.mutate(confirmStatus)}
        onCancel={() => setConfirmStatus(null)}
      />
    </>
  );
}

/** 主催者画面内に生成済みブラケットを表示する（未生成なら何も出さない）。 */
function OrganizerBracket({ tournamentId, theme }: { tournamentId: string; theme: BracketTheme | null }) {
  const { data: bracket, isLoading } = useQuery({
    queryKey: ["bracket", tournamentId],
    queryFn: () => tournamentApi.getBracket(tournamentId),
    select: (res) => res.data,
    retry: false,
  });

  if (isLoading) {
    return (
      <div className={cn(a.card2, "flex items-center justify-center gap-2 !py-10 text-sm text-[var(--dim)]")}>
        <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> ブラケットを読み込み中...
      </div>
    );
  }
  if (!bracket || Object.keys(bracket.rounds ?? {}).length === 0) return null;

  return <BracketView bracket={bracket} theme={theme} />;
}
