"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Trophy, Plus, Users, Zap, Clock, PlayCircle, Settings,
  Search, Calendar, LayoutDashboard,
} from "lucide-react";
import { tournamentApi } from "@/features/tournaments/api/tournament-api";
import { StaffDashboardSection } from "@/features/tournament-staff/components/staff-dashboard";
import { StatusChangeConfirm } from "@/features/tournaments/components/status-change-confirm";
import { useAuthStore } from "@/store/auth-store";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import o from "@/components/night/org.module.css";
import { cn, getStatusLabel, getStatusTone } from "@/lib/utils";
import type { TournamentDetail, TournamentStatus } from "@/types/tournament";

const STATUS_NEXT: Partial<Record<TournamentStatus, { next: TournamentStatus; label: string }>> = {
  draft: { next: "registration_open", label: "受付開始" },
  registration_open: { next: "registration_closed", label: "受付終了" },
  registration_closed: { next: "ongoing", label: "開催開始" },
  check_in: { next: "ongoing", label: "開催開始" },
  ongoing: { next: "completed", label: "完了にする" },
};

function TournamentCard({
  tournament, onStatusChange,
}: {
  tournament: TournamentDetail;
  onStatusChange: (tournament: TournamentDetail, status: TournamentStatus) => void;
}) {
  const next = STATUS_NEXT[tournament.status as TournamentStatus];
  const fillPct = tournament.max_teams > 0
    ? Math.min((tournament.registered_teams / tournament.max_teams) * 100, 100)
    : 0;

  return (
    <article className={o.dc}>
      <div className={o.bn}>
        {tournament.banner_url ? (
          <div className="ns-photo" style={{ "--img": `url(${JSON.stringify(tournament.banner_url)})` } as React.CSSProperties} />
        ) : (
          <>
            <div className="ns-art" />
            <Trophy aria-hidden />
          </>
        )}
        <div className={o.chips}>
          <span className="ns-tg" data-en="" data-tone="v">{tournament.game}</span>
          <span className="ns-badge" data-tone={getStatusTone(tournament.status)}>{getStatusLabel(tournament.status)}</span>
        </div>
      </div>
      <div className={o.bd}>
        <h3 title={tournament.name}>{tournament.name}</h3>
        <p className={o.mt}>
          <span>{tournament.registered_teams}/{tournament.max_teams} チーム</span>
          {tournament.start_at && (
            <span>
              <Calendar aria-hidden />
              {new Date(tournament.start_at).toLocaleDateString("ja-JP", { month: "short", day: "numeric" })}
            </span>
          )}
        </p>
        <div className={o.bar} data-full={fillPct >= 100 ? "" : undefined} role="progressbar" aria-label="参加チーム数"
          aria-valuenow={tournament.registered_teams} aria-valuemax={tournament.max_teams}>
          <i style={{ width: `${fillPct}%` }} />
        </div>
        <div className={o.ac}>
          <Link href={`/organizer/tournaments/${tournament.id}`} className="ns-btn-line">
            <Settings aria-hidden />管理
          </Link>
          {next && (
            <button type="button" onClick={() => onStatusChange(tournament, next.next)} className="ns-btn ns-btn-sm">
              <PlayCircle aria-hidden />{next.label}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const hasRole = useAuthStore((s) => s.hasRole);
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<TournamentStatus | "all">("all");
  const [closing, setClosing] = useState<TournamentDetail | null>(null);

  const isOrganizer = hasRole("organizer", "admin");

  const { data, isLoading } = useQuery({
    queryKey: ["tournaments", "mine"],
    queryFn: () => tournamentApi.mine(),
    select: (res) => res.data,
    enabled: isOrganizer,
  });

  const changeStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: TournamentStatus }) =>
      tournamentApi.changeStatus(id, status),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tournaments", "mine"] });
      setClosing(null);
    },
  });

  // 受付終了は当落が決まる（抽選なら抽選を実行する）ので、管理画面と同じ確認を挟む。件数は申請一覧から出す
  const closingRegs = useQuery({
    queryKey: ["tournament-registrations", String(closing?.id)],
    queryFn: () => tournamentApi.listRegistrations(String(closing!.id)),
    select: (res) => res.data,
    enabled: !!closing,
  });

  const tournaments = data ?? [];
  const filtered = tournaments.filter((t) => {
    if (filter !== "all" && t.status !== filter) return false;
    if (search && !t.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const stats = {
    total: tournaments.length,
    ongoing: tournaments.filter((t) => t.status === "ongoing").length,
    open: tournaments.filter((t) => t.status === "registration_open").length,
    draft: tournaments.filter((t) => t.status === "draft").length,
  };

  return (
    <>
      <PageHero
        img={PHOTO.stage}
        imgPos="center 45%"
        height={270}
        eyebrow={<><LayoutDashboard aria-hidden className="h-3.5 w-3.5" />DASHBOARD</>}
        title="ダッシュボード"
        sub={`${user?.username ?? ""} の大会管理`}
        actions={isOrganizer && (
          <button type="button" onClick={() => router.push("/organizer/tournaments/create")} className="ns-btn">
            <Plus aria-hidden className="h-4 w-4" />大会を作成
          </button>
        )}
      />

      <div className={cn("ns-pad", o.wide)}>
      {/* 大会スタッフの招待と、担当している大会（主催者ロールが無くても出る） */}
      <StaffDashboardSection />

      {!isOrganizer ? (
        <p className="text-sm text-[var(--dim)]">大会スタッフに招待されると、招待と担当している大会がここに表示されます。</p>
      ) : (<>
      {/* KPI */}
      <div className={o.kpi4}>
        {[
          { label: "総大会数", value: stats.total, icon: Trophy, color: "#a78bfa" },
          { label: "開催中", value: stats.ongoing, icon: Zap, color: "#fb7185" },
          { label: "受付中", value: stats.open, icon: Users, color: "#34d399" },
          { label: "下書き", value: stats.draft, icon: Clock, color: "#a7b4c8" },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className={o.kp} style={{ "--c": color } as React.CSSProperties}>
            <span className={o.ki}><Icon aria-hidden /></span>
            <span><b>{value}</b><small>{label}</small></span>
          </div>
        ))}
      </div>

      {/* Filter */}
      <div className={o.tfil}>
        <div className={o.srch}>
          <Search aria-hidden />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="大会名で検索..."
            aria-label="大会名で検索" className="ns-inp" />
        </div>
        <div className="ns-pills" role="group" aria-label="状態で絞り込む">
          {(["all", "draft", "registration_open", "ongoing", "completed"] as const).map((s) => (
            <button key={s} type="button" onClick={() => setFilter(s as TournamentStatus | "all")}
              aria-pressed={filter === s} className="ns-pill">
              {s === "all" ? "すべて" : getStatusLabel(s)}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      {isLoading ? (
        <div className={o.dgrid}>
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-72 animate-pulse rounded-[22px] bg-white/5" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="ns-empty">
          <Trophy aria-hidden />
          <b>{search || filter !== "all" ? "該当する大会がありません" : "まだ大会がありません"}</b>
          <p>最初の大会を作成してコミュニティを盛り上げましょう</p>
          {!search && filter === "all" && (
            <button type="button" onClick={() => router.push("/organizer/tournaments/create")} className="ns-btn">
              <Plus aria-hidden className="h-4 w-4" />大会を作成
            </button>
          )}
        </div>
      ) : (
        <div className={o.dgrid}>
          {filtered.map((t) => (
            <TournamentCard key={String(t.id)} tournament={t}
              onStatusChange={(t, status) => status === "registration_closed"
                ? setClosing(t)
                : changeStatus.mutate({ id: String(t.id), status })} />
          ))}
        </div>
      )}
      </>)}
      </div>

      {closing && (closingRegs.isSuccess || closingRegs.isError) && (
        <StatusChangeConfirm
          target="registration_closed"
          tournament={closing}
          registrations={closingRegs.data ?? []}
          busy={changeStatus.isPending}
          onConfirm={() => changeStatus.mutate({ id: String(closing.id), status: "registration_closed" })}
          onCancel={() => setClosing(null)}
        />
      )}
    </>
  );
}
