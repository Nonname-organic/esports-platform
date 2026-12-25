import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/**
 * ランク Tier バッジ（チーム・プレイヤー共通）。
 * 受け取るのは Tier（key/label/color）と Progress のみ。数値しきい値は持たない（SSOTはBackend）。
 * variant: default / compact / large（帯）・ring（進み具合の輪。中に Tier 名）。
 */
export function RankBadge({
  label,
  color,
  progress = 0,
  rp,
  variant = "default",
  glow = false,
  pulse = false,
  ringLarge = false,
  className,
}: {
  tierKey?: string;
  label: string;
  color: string;
  progress?: number;
  rp?: number;
  variant?: "default" | "compact" | "large" | "ring";
  glow?: boolean;
  pulse?: boolean;
  ringLarge?: boolean;
  className?: string;
}) {
  if (variant === "ring") {
    const circ = 2 * Math.PI * 44;
    const p = Math.max(0, Math.min(1, progress));
    return (
      <span className={cn("relative inline-block flex-none", ringLarge ? "h-[124px] w-[124px]" : "h-24 w-24", className)}>
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden>
          <circle cx="50" cy="50" r="44" fill="none" strokeWidth="6" stroke="rgba(255,255,255,0.1)" />
          <circle
            cx="50" cy="50" r="44" fill="none" strokeWidth="6" stroke={color} strokeLinecap="round"
            strokeDasharray={`${(circ * p).toFixed(1)} ${circ.toFixed(1)}`}
            className={pulse ? "animate-glow-pulse" : undefined}
            style={{ filter: `drop-shadow(0 0 6px ${color})` }}
          />
        </svg>
        <span
          className={cn("absolute inset-0 grid place-items-center font-en font-extrabold tracking-[0.1em]", ringLarge ? "text-sm" : "text-[11px]")}
          style={{ color: `color-mix(in srgb, ${color} 55%, #fff)` }}
        >
          {label}
        </span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        "ns-tier",
        variant === "compact" && "h-[22px] gap-1.5 px-2 text-[10.5px]",
        variant === "large" && "h-8 px-3.5 text-[13px]",
        className,
      )}
      style={{ "--t": color, boxShadow: glow ? `0 0 16px -4px ${color}` : undefined } as CSSProperties}
    >
      {label}
      {rp != null && <span className="opacity-80">· {rp.toLocaleString()} RP</span>}
    </span>
  );
}
