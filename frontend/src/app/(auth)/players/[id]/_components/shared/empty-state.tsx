import { Inbox } from "lucide-react";
import p from "@/components/night/profile.module.css";

/** タブ共通の空データ表示 */
export function EmptyState({
  icon: Icon = Inbox,
  title,
  desc,
  action,
}: {
  icon?: React.ElementType;
  title: string;
  desc?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="ns-empty">
      <Icon aria-hidden />
      <b>{title}</b>
      {desc && <p>{desc}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

/** タブ共通のローディングスケルトン */
export function TabSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div>
      <div className={p.sumc} style={{ marginTop: 0 }}>
        {Array.from({ length: 4 }).map((_, i) => <div key={i} className={p.skel} style={{ height: 84 }} />)}
      </div>
      {Array.from({ length: rows }).map((_, i) => <div key={i} className={p.skel} style={{ height: 160, marginTop: 20 }} />)}
    </div>
  );
}
