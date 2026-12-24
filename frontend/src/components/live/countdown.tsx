"use client";

import { cn } from "@/lib/utils";
import { useCountdown } from "@/features/live/hooks/use-countdown";

/**
 * DD / HH / MM / SS のカウントダウン。締切が近いほど Color/Glow/Scale/Pulse を強める。
 * - normal: 通常 / soon(<24h): 黄〜橙 + glow / critical(<1h): 赤 + pulse + scale
 */
export function Countdown({
  target,
  size = "md",
  className,
}: {
  target: string | null;
  size?: "md" | "lg";
  className?: string;
}) {
  const c = useCountdown(target);
  if (!target) return null; // 締切未設定は何も表示しない
  if (c.level === "expired") {
    return <span className="text-sm font-bold text-[color:var(--dim)]">受付終了</span>;
  }

  const lv = c.level;
  const red = lv === "urgent" || lv === "critical" || lv === "final";
  const segCls = cn(
    "font-en font-bold leading-none tabular-nums [font-stretch:86%]",
    size === "lg" ? "text-[30px]" : "text-xl sm:text-2xl",
    red ? "text-red-400" : lv === "soon" ? "text-orange-300" : "text-white",
  );

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <div
        className={cn(
          "inline-flex items-start gap-1.5 transition-transform",
          lv === "final" && "animate-live-blink scale-[1.05]",
          lv === "critical" && "animate-shake",
          className,
        )}
        style={
          red
            ? { filter: "drop-shadow(0 0 12px rgba(239,68,68,0.6))" }
            : lv === "soon"
            ? { filter: "drop-shadow(0 0 8px rgba(251,146,60,0.4))" }
            : undefined
        }
        role="timer"
        aria-label="エントリー締切までの残り時間"
      >
        <Seg v={c.days} label="DAYS" cls={segCls} />
        <Colon size={size} />
        <Seg v={c.hours} label="HRS" cls={segCls} />
        <Colon size={size} />
        <Seg v={c.minutes} label="MIN" cls={segCls} />
        <Colon size={size} />
        <Seg v={c.seconds} label="SEC" cls={segCls} />
      </div>
      {lv === "final" && (
        <span className="inline-flex items-center gap-1 rounded-md bg-red-500/20 px-2 py-0.5 text-[10px] font-black tracking-wider text-red-300 animate-live-blink">
          ● 残りわずか
        </span>
      )}
    </div>
  );
}

function Seg({ v, label, cls }: { v: number; label: string; cls: string }) {
  return (
    <span className="flex min-w-[36px] flex-col items-center">
      <span className={cls}>{String(v).padStart(2, "0")}</span>
      <span className="mt-[5px] font-en text-[9px] font-bold tracking-[0.2em] text-[color:var(--faint)]">{label}</span>
    </span>
  );
}

function Colon({ size }: { size: "md" | "lg" }) {
  return (
    <span className={cn("font-en leading-[1.15] text-[color:var(--faint)]", size === "lg" ? "text-[22px]" : "text-lg")}>:</span>
  );
}
