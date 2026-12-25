"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Shield, RefreshCw, AlertCircle, History, Scale } from "lucide-react";
import { useAuthStore } from "@/store/auth-store";
import { cn } from "@/lib/utils";
import { useAdminDashboard } from "@/features/admin/hooks/use-admin";
import { useAdminAudit } from "@/features/audit/hooks/use-audit";
import { AuditLogTable } from "@/components/audit-log-table";
import { OverviewCards } from "./_components/overview-cards";
import { OperationsPanel } from "./_components/operations-panel";
import { TrendSection } from "./_components/trend-section";
import { ActivityFeed } from "./_components/activity-feed";
import { NotificationPanel } from "./_components/notification-panel";
import { UserManagementSection } from "./_components/user-management";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import a from "@/components/night/acct.module.css";
import s from "@/components/night/admin.module.css";
import o from "@/components/night/org.module.css";

function AdminAuditSection() {
  const { data: items, isLoading } = useAdminAudit();
  return (
    <section className={a.card2}>
      <h2><History aria-hidden />ログ（全体）</h2>
      <div className="mt-2.5">
        <AuditLogTable items={items} isLoading={isLoading} showEntity />
      </div>
    </section>
  );
}

function PageSkeleton() {
  return (
    <div className="animate-pulse space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-24 rounded-xl bg-white/5" />
        ))}
      </div>
      <div className="h-40 rounded-xl bg-white/5" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2 h-96 rounded-xl bg-white/5" />
        <div className="h-96 rounded-xl bg-white/5" />
      </div>
    </div>
  );
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const hasRole = useAuthStore((s) => s.hasRole);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);

  // 管理者のみアクセス可能（localStorage読み込み完了後に判定）
  useEffect(() => {
    if (hasHydrated && !hasRole("admin")) {
      router.replace("/dashboard");
    }
  }, [hasHydrated, hasRole, router]);

  const { data, isLoading, isError, refetch, isFetching } = useAdminDashboard();

  // localStorage読み込み前 or admin以外はスケルトン表示
  if (!hasHydrated || !hasRole("admin")) return <div className="ns-pad py-8"><PageSkeleton /></div>;

  return (
    <>
      <PageHero
        img={PHOTO.arena}
        imgPos="center 50%"
        height={270}
        eyebrow={<><Shield aria-hidden className="h-3.5 w-3.5" />ADMIN</>}
        title={<>Admin Dashboard<span className={s.aob}>Admin Only</span></>}
        lat
        sub="プラットフォーム全体の運営管理"
        actions={<>
          {/* RC4: 出場の異議の裁定 */}
          <a href="/admin/disputes" className="ns-btn-line"><Scale aria-hidden />出場の異議</a>
          <button type="button" onClick={() => refetch()} disabled={isFetching} className="ns-btn-line disabled:opacity-50">
            <RefreshCw aria-hidden className={isFetching ? "animate-spin" : undefined} />更新
          </button>
        </>}
      />

      <div className={cn("ns-pad", o.wide)}>
        {/* コンテンツ */}
        {isLoading && <PageSkeleton />}

        {isError && (
          <div className="ns-empty" data-error>
            <AlertCircle aria-hidden />
            <b>ダッシュボードの読み込みに失敗しました</b>
            <button type="button" onClick={() => refetch()} className="ns-btn-line">再試行</button>
          </div>
        )}

        {!isLoading && !isError && data && (
          <>
            {/* KPIカード */}
            <OverviewCards overview={data.overview} />

            {/* 運営指標 */}
            <OperationsPanel ops={data.operations} />

            {/* 月次推移 + 成長率 */}
            <TrendSection
              trends={data.monthly_trends}
              growthMetrics={data.growth_metrics}
            />

            {/* アクティビティ + 通知 (2カラム) */}
            <div className={s.two}>
              <ActivityFeed activities={data.recent_activities} />
              <NotificationPanel />
            </div>

            {/* ユーザー管理（利用停止・ロール変更） */}
            <UserManagementSection />

            {/* 監査ログ（全体・Admin限定 / ADR-0012） */}
            <AdminAuditSection />

            {/* フッター */}
            <p className="pt-2 text-center text-xs text-[var(--faint)]">Admin Dashboard · データは5分ごとに自動更新</p>
          </>
        )}
      </div>
    </>
  );
}
