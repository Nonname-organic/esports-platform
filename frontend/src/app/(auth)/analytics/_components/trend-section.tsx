"use client";

import { useState } from "react";
import { useAnalyticsTrend } from "@/features/analytics/hooks/use-analytics";
import { useAnalyticsFilterStore } from "@/store/analytics-filter-store";
import { cn } from "@/lib/utils";
import { Sec, cssVars } from "./sec";
import { toWindows, type TrendWindow } from "./trend-windows";
import s from "./analytics.module.css";

// 期間ボタンで1区切りの長さを変える。全期間は比べる前の期間が無いので1ヵ月ごと
const UNITS: Record<string, Unit> = {
  "7d": { days: 7, one: "1週間", span: "6週間", ago: (k) => `${k}週間前` },
  "30d": { days: 30, one: "1ヵ月", span: "6ヵ月", ago: (k) => `${k}ヵ月前` },
  "90d": { days: 90, one: "3ヵ月", span: "18ヵ月", ago: (k) => `${k * 3}ヵ月前` },
};
const N = 6;

interface Unit { days: number; one: string; span: string; ago: (k: number) => string }
type Tone = "good" | "bad" | "";
interface Card {
  k: string; q: string; h: string; c: string; bar?: boolean;
  vals: (number | null)[]; lo: number; hi: number;
  big: string; unit: string; dl: [Tone, string]; say: string;
  fmt: (v: number) => string; lab: (v: number) => string;
}

const nums = (a: (number | null)[]) => a.filter((v): v is number => v != null);
/** a が b より小さい −1・大きい 1・ほぼ同じ 0、どちらか無ければ null */
const sign = (a: number | null, b: number | null, eps: number) =>
  a == null || b == null ? null : a - b < -eps ? -1 : a - b > eps ? 1 : 0;

function buildCards(w: TrendWindow[], u: Unit): Card[] {
  const cur = w[N - 1], prev = w[N - 2], first = w[0];
  const prevL = `前の${u.one}`, firstL = u.ago(N - 1);
  const m = w.map((x) => x.matches), r = w.map((x) => x.margin), k = w.map((x) => x.kda);
  const rv = nums(r), kv = nums(k);

  const pct = prev.matches ? Math.round((cur.matches / prev.matches - 1) * 100) : null;
  const ratio = first.matches && cur.matches ? cur.matches / first.matches : null;

  const rs = sign(cur.margin, prev.margin, 0.05), rf = sign(cur.margin, first.margin, 0.05);
  const rd = cur.margin != null && prev.margin != null ? Math.abs(cur.margin - prev.margin).toFixed(1) : "";

  const ks = sign(cur.kda, prev.kda, 0.03);
  const kd = cur.kda != null && prev.kda != null ? cur.kda - prev.kda : 0;
  const klo = Math.min(...kv), khi = Math.max(...kv);

  return [
    {
      k: "m", q: "盛り上がり", h: "試合数", c: "#8A5CFF", bar: true, vals: m, lo: 0, hi: Math.max(1, ...m) * 1.25,
      big: String(cur.matches), unit: `試合／直近${u.one}`,
      dl: pct == null ? (cur.matches ? ["good", `▲ ${prevL}は 0 試合`] : ["", `→ ${prevL}と同じ`])
        : pct > 0 ? ["good", `▲ ${prevL}より +${pct}%`] : pct < 0 ? ["bad", `▼ ${prevL}より ${pct}%`] : ["", `→ ${prevL}と同じ`],
      say: `${prevL}は ${prev.matches} 試合でした。` + (ratio == null ? ""
        : Math.abs(ratio - 1) < 0.05 ? `${firstL}（${first.matches} 試合）とほぼ同じです。`
        : `${firstL}（${first.matches} 試合）の約 ${ratio.toFixed(1)} 倍に${ratio > 1 ? "増えて" : "減って"}います。`),
      fmt: (v) => `${v} 試合`, lab: (v) => String(v),
    },
    {
      k: "r", q: "試合の競り具合", h: "平均ラウンド差", c: "#2DD4BF", vals: r,
      lo: Math.min(2.5, ...rv.map((v) => v - 0.5)), hi: Math.max(6, ...rv.map((v) => v + 0.5)),
      big: cur.margin?.toFixed(1) ?? "—", unit: `ラウンド差／直近${u.one}`,
      dl: cur.margin == null ? ["", `→ 直近${u.one}は試合がありません`] : rs == null ? ["", `→ ${prevL}は試合がありません`]
        : rs < 0 ? ["good", `▼ ${prevL}より ${rd} 縮まり、接戦が増えています`]
        : rs > 0 ? ["bad", `▲ ${prevL}より ${rd} 広がり、差のつく試合が増えています`] : ["", `→ ${prevL}とほぼ同じ`],
      say: "勝ったチームと負けたチームのラウンド数の差です。" + (cur.margin == null ? "小さいほど接戦です。"
        : `小さいほど接戦で、${cur.margin.toFixed(1)} は「13-${13 - Math.min(13, Math.round(cur.margin))}」くらいの試合。`
          + (rf == null ? "" : `${firstL}の ${first.margin!.toFixed(1)} ${rf < 0 ? "から縮まりました" : rf > 0 ? "から広がりました" : "とほぼ同じです"}。`)),
      fmt: (v) => `${v.toFixed(1)} ラウンド差`, lab: (v) => v.toFixed(1),
    },
    {
      k: "k", q: "選手の平均成績", h: "KDA", c: "#FF7EB6", vals: k,
      lo: Math.min(0.6, ...kv.map((v) => v - 0.1)), hi: Math.max(1.8, ...kv.map((v) => v + 0.1)),
      big: cur.kda?.toFixed(2) ?? "—", unit: `KDA／直近${u.one}`,
      dl: cur.kda == null ? ["", `→ 直近${u.one}は記録がありません`] : ks == null ? ["", `→ ${prevL}は記録がありません`]
        : ks === 0 ? ["", `→ ほぼ横ばい（${Math.abs(kd) < 0.005 ? "±0.00" : (kd > 0 ? "+" : "") + kd.toFixed(2)}）`]
        : ks > 0 ? ["good", `▲ ${prevL}より +${kd.toFixed(2)}`] : ["bad", `▼ ${prevL}より ${kd.toFixed(2)}`],
      say: "（キル＋アシスト）÷ デス の全選手平均です。" + (kv.length < 2 ? ""
        : khi - klo < 0.15 ? `キル1つは誰かのデス1つなので、この${u.span}ずっと ${klo.toFixed(2)}〜${khi.toFixed(2)} からほとんど動きません。`
        : `この${u.span}は ${klo.toFixed(2)}〜${khi.toFixed(2)} の間で動いています。`),
      fmt: (v) => `KDA ${v.toFixed(2)}`, lab: (v) => v.toFixed(2),
    },
  ];
}

const W = 360, H = 150, L = 4, T = 26, B = 22, IW = W - 2 * L, IH = H - T - B, BW = IW / N, LAST = N - 1;
const xAt = (i: number) => L + BW * (i + 0.5);

function TrendCard({ o, w, labels, one }: { o: Card; w: TrendWindow[]; labels: string[]; one: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const y = (z: number) => T + IH * (1 - (z - o.lo) / (o.hi - o.lo));
  // 値のある区切りが続くところごとに線を引く（試合の無い区切りで途切れさせる）
  const runs: number[][] = [];
  o.vals.forEach((v, i) => {
    if (v == null) return;
    const run = runs[runs.length - 1];
    if (run && run[run.length - 1] === i - 1) run.push(i);
    else runs.push([i]);
  });
  const path = (run: number[]) => run.map((i, j) => `${j ? "L" : "M"}${xAt(i).toFixed(1)} ${y(o.vals[i]!).toFixed(1)}`).join(" ");
  const hv = hover == null ? null : o.vals[hover];

  return (
    <article className={cn(s.kc, s.tc)} style={cssVars({ "--tc": o.c })}>
      <p className={s.q}>{o.q}</p>
      <h3>{o.h}</h3>
      <p className={s.big}><b>{o.big}</b><small>{o.unit}</small></p>
      <p className={s.dl} data-tone={o.dl[0] || undefined}>{o.dl[1]}</p>
      <p className={s.say}>{o.say}</p>
      <div className={s.chart} onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${one}ごとの${o.h}`}>
          <rect x={L + BW * LAST + 2} y={4} width={BW - 4} height={H - 4} rx={8} fill="rgba(255,255,255,.06)" />
          {o.bar ? (
            o.vals.map((z, i) => z != null && (
              <rect key={i} x={xAt(i) - BW * 0.3} y={y(z)} width={BW * 0.6} height={T + IH - y(z)} rx={3}
                fill={o.c} fillOpacity={i === LAST ? 1 : 0.38} />
            ))
          ) : (
            <>
              <defs>
                <linearGradient id={`tcg-${o.k}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={o.c} stopOpacity={0.26} />
                  <stop offset="1" stopColor={o.c} stopOpacity={0} />
                </linearGradient>
              </defs>
              {runs.map((run) => (
                <g key={run[0]}>
                  {run.length > 1 && (
                    <path d={`${path(run)} L${xAt(run[run.length - 1]).toFixed(1)} ${T + IH} L${xAt(run[0]).toFixed(1)} ${T + IH}Z`}
                      fill={`url(#tcg-${o.k})`} />
                  )}
                  <path d={path(run)} fill="none" stroke={o.c} strokeWidth={2.4} strokeLinejoin="round" />
                </g>
              ))}
              {o.vals.map((z, i) => z != null && (
                <circle key={i} cx={xAt(i)} cy={y(z)} r={i === LAST ? 5 : 3} fill={i === LAST ? "#fff" : o.c} stroke={o.c} strokeWidth={2} />
              ))}
            </>
          )}
          {o.vals.map((z, i) => (
            <g key={i}>
              {z != null && (
                <text data-pk={i === LAST || undefined} x={xAt(i)} y={y(z) - (o.bar ? 6 : 10)} textAnchor="middle">{o.lab(z)}</text>
              )}
              <text data-now={i === LAST || undefined} x={xAt(i)} y={H - 5} textAnchor="middle">{labels[i]}</text>
            </g>
          ))}
          {hover != null && (
            <line x1={xAt(hover)} x2={xAt(hover)} y1={T} y2={T + IH} stroke="rgba(255,255,255,.35)" strokeDasharray="3 4" />
          )}
          {o.vals.map((_, i) => (
            <rect key={i} x={L + BW * i} y={0} width={BW} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />
          ))}
        </svg>
        {hover != null && (
          <div className={s.ttip} style={{ left: `clamp(0px, calc(${(xAt(hover) / W) * 100}% - 80px), calc(100% - 160px))` }}>
            <b>{w[hover].from}〜{w[hover].to}</b>
            <span><i style={{ background: o.c }} />{hv == null ? "試合なし" : o.fmt(hv)}</span>
          </div>
        )}
      </div>
    </article>
  );
}

export function TrendSection() {
  const { game, period, tournamentId, teamId } = useAnalyticsFilterStore();
  // 区切りごとに自分でまとめるので、期間にかかわらず全期間の日ごとの行をもらう
  const { data, isLoading, isError } = useAnalyticsTrend({
    game,
    period: "all",
    tournamentId: tournamentId || undefined,
    teamId: teamId || undefined,
  });
  const u = UNITS[period] ?? UNITS["30d"];
  const w = toWindows(data ?? [], u.days, N);
  const labels = w.map((_, i) => (i === LAST ? `直近${u.one}` : u.ago(LAST - i)));
  const empty = w.every((x) => x.matches === 0);

  return (
    <Sec tag="TREND" color="#2DD4BF" title="トレンド分析"
      sub={`盛り上がっているか、試合は競っているかを${u.one}ごとに（直近${u.span}）。大きな数字は直近${u.one}の値で、その前の${u.one}とくらべています`}>
      {isLoading && <div className={s.skel} />}
      {isError && <p className={s.none}>データの読み込みに失敗しました</p>}
      {!isLoading && !isError && empty && <p className={s.none}>トレンドデータがありません</p>}
      {!isLoading && !isError && !empty && (
        <div className={s.tr}>
          {buildCards(w, u).map((o) => <TrendCard key={o.k} o={o} w={w} labels={labels} one={u.one} />)}
        </div>
      )}
    </Sec>
  );
}
