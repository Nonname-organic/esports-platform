"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkles, ShieldCheck, AlertTriangle, Target, Zap, UserCog, Swords } from "lucide-react";
import { cn } from "@/lib/utils";
import p from "@/components/night/profile.module.css";
import { usePlayerAnalysis } from "@/features/player-profile/hooks/use-player-profile";

/** テキストを1文字ずつ表示（reduced-motion では即全文）。 */
function useTypewriter(text: string, speed = 18): string {
  const [out, setOut] = useState("");
  const ref = useRef(text);
  useEffect(() => {
    ref.current = text;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setOut(text);
      return;
    }
    setOut("");
    let i = 0;
    const id = setInterval(() => {
      i += 1;
      setOut(text.slice(0, i));
      if (i >= text.length) clearInterval(id);
    }, speed);
    return () => clearInterval(id);
  }, [text, speed]);
  return out;
}

export function AiAnalysisCard({ playerId }: { playerId: string }) {
  const { data, isLoading } = usePlayerAnalysis(playerId);
  const typed = useTypewriter(data?.summary ?? "");

  if (isLoading) {
    return <div className={p.skel} style={{ height: 220 }} />;
  }
  if (!data) return null;

  return (
    <section className={cn("ns-panel", p.ai)}>
      <div className={p.aiHd}>
        <h2><Sparkles aria-hidden />AI ANALYSIS</h2>
        <span className={p.aiPv}>{data.provider === "rule_based" ? "Rule-based · LLM-ready" : data.provider}</span>
        <span className={p.aiPs}>{data.play_style}</span>
      </div>

      {/* サマリ（Typewriter） */}
      <p className={p.aiSum}>
        {typed}
        {typed.length < (data.summary?.length ?? 0) && <span className={p.caret} />}
      </p>

      {/* Consistency / Aggression */}
      <div className={p.mtr}>
        <Meter icon={Target} label="Consistency" value={data.consistency} color="#22d3ee" />
        <Meter icon={Zap} label="Aggression" value={data.aggression} color="#f43f5e" />
      </div>

      {/* Strengths / Weaknesses */}
      <div className={p.sw2}>
        <List icon={ShieldCheck} color="#6ee7b7" title="強み" items={data.strengths} />
        <List icon={AlertTriangle} color="#fbbf24" title="課題" items={data.weaknesses} />
      </div>

      {/* Recommended */}
      {(data.recommended_role || data.recommended_agent) && (
        <div className={p.chips}>
          {data.recommended_role && (
            <span><UserCog aria-hidden style={{ color: "var(--v2)" }} />推奨ロール <b>{data.recommended_role}</b></span>
          )}
          {data.recommended_agent && (
            <span><Swords aria-hidden style={{ color: "#f87171" }} />推奨エージェント <b>{data.recommended_agent}</b></span>
          )}
        </div>
      )}
    </section>
  );
}

function Meter({ icon: Icon, label, value, color }: { icon: React.ElementType; label: string; value: number; color: string }) {
  return (
    <div>
      <p className={p.mtrT}><span><Icon aria-hidden style={{ color }} />{label}</span><b>{value}</b></p>
      <div className={p.bar2}><i style={{ width: `${value}%`, background: color }} /></div>
    </div>
  );
}

function List({ icon: Icon, color, title, items }: { icon: React.ElementType; color: string; title: string; items: string[] }) {
  return (
    <div>
      <p style={{ color }}><Icon aria-hidden />{title}</p>
      <ul>
        {items.map((s, i) => <li key={i}>・{s}</li>)}
      </ul>
    </div>
  );
}
