"use client";

import type { CSSProperties } from "react";
import { Activity, Users, Trophy, Circle } from "lucide-react";
import p from "@/components/night/profile.module.css";
import { usePlayerActivity } from "@/features/activity/hooks/use-activity";
import type { ActivityItem } from "@/features/activity/api/activity-api";

/** 出来事の種類ごとのアイコンと色 */
function iconFor(type: string): { icon: React.ElementType; color: string } {
  if (type.startsWith("player.team")) return { icon: Users, color: "#34d399" };
  if (type.startsWith("tournament")) return { icon: Trophy, color: "#facc15" };
  return { icon: Circle, color: "#b9a8ff" };
}

export function PlayerActivity({ playerId }: { playerId: string }) {
  const { data: items, isLoading } = usePlayerActivity(playerId);

  return (
    <section className="ns-panel">
      <h2 className={p.h2i} data-jp><Activity aria-hidden />最近の活動</h2>
      {isLoading ? (
        <div>
          {Array.from({ length: 3 }).map((_, i) => <div key={i} className={p.skel} style={{ height: 48, marginTop: 10 }} />)}
        </div>
      ) : !items || items.length === 0 ? (
        <p className={p.nodata} style={{ height: 96 }}>活動履歴はまだありません</p>
      ) : (
        <ol className={p.act} style={{ marginTop: 8 }}>
          {items.map((it) => <Row key={it.id} item={it} />)}
        </ol>
      )}
    </section>
  );
}

function Row({ item }: { item: ActivityItem }) {
  const { icon: Icon, color } = iconFor(item.type);
  return (
    <li>
      <span className={p.ai2} style={{ "--c": color } as CSSProperties}><Icon aria-hidden /></span>
      <p>{item.title}</p>
      <time dateTime={item.occurred_at}>
        {new Date(item.occurred_at).toLocaleDateString("ja-JP", { year: "numeric", month: "short", day: "numeric" })}
      </time>
    </li>
  );
}
