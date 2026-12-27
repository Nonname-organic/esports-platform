import { useId } from "react";

/**
 * チームの紋章・選手のメダル。ID から形・模様・色がいつも同じに決まるので、ロゴや写真が無くても見分けられる。
 * 紋章にはタグを全部入れ、ロゴを登録したチームはロゴを中に出す。
 */

/** FNV-1a（32bit） */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

const SHAPES = {
  shield: "M50 4 L90 15 V47 C90 71 73 87 50 96 C27 87 10 71 10 47 V15 Z",
  hex: "M50 3 L91 26.5 V73.5 L50 97 L9 73.5 V26.5 Z",
  circle: "M50 4 A46 46 0 1 1 49.99 4 Z",
  crown: "M14 9 L33 4 L50 13 L67 4 L86 9 V48 C86 72 70 87 50 96 C30 87 14 72 14 48 Z",
  roundsq: "M28 6 H72 Q94 6 94 28 V72 Q94 94 72 94 H28 Q6 94 6 72 V28 Q6 6 28 6 Z",
  banner: "M12 4 H88 V78 L50 97 L12 78 Z",
};
type Shape = keyof typeof SHAPES;
const SHAPE_KEYS = Object.keys(SHAPES) as Shape[];
const PATTERNS = ["stripes", "chevron", "split", "quarter", "rays", "band", "dots", "ring"] as const;
type Pattern = (typeof PATTERNS)[number];
/** [光の色, 模様の色, 下地] */
const PALETTES: ReadonlyArray<readonly [string, string, string]> = [
  ["#ff4d6d", "#ffb3c1", "#2a0712"], ["#8a5cff", "#cbb8ff", "#170e40"], ["#2dd4bf", "#a7f3ea", "#04211f"],
  ["#ffb547", "#ffe1a8", "#2a1904"], ["#3aa0ff", "#b5dbff", "#071a36"], ["#ff6fb5", "#ffc6e3", "#2c0a20"],
  ["#a3e635", "#e2f8b5", "#152205"], ["#5b6bff", "#c2c8ff", "#0f1440"], ["#ff7a45", "#ffc9b0", "#2c1004"],
  ["#22d3ee", "#b4f2fb", "#04232b"], ["#f3c969", "#fff0c2", "#2a1f07"], ["#cbd5e1", "#f8fafc", "#141b28"],
];

export function crestLook(key: string) {
  const h = hash(key);
  return {
    h,
    shape: SHAPE_KEYS[h % SHAPE_KEYS.length],
    pattern: PATTERNS[Math.floor(h / 6) % PATTERNS.length],
    palette: PALETTES[Math.floor(h / 48) % PALETTES.length],
  };
}

/** 帯や光に使うチームの色・選手の色（紋章・メダルと同じ色） */
export const teamColor = (teamId: string) => crestLook(teamId).palette[0];
export const playerColor = (playerId: string) => crestLook(`player:${playerId}`).palette[0];

// 模様は 1〜3 本の path にまとめておく（一覧で何十個も描くため）
const STRIPES = Array.from({ length: 15 }, (_, i) => -100 + i * 14).map((x) => `M${x} 0 L${x + 100} 100`).join(" ");
const RAYS = Array.from({ length: 12 }, (_, i) => {
  const at = (deg: number) => {
    const r = (deg * Math.PI) / 180;
    return `${(50 + 90 * Math.cos(r)).toFixed(1)} ${(52 + 90 * Math.sin(r)).toFixed(1)}`;
  };
  return `M50 52 L${at(i * 30)} L${at(i * 30 + 13)} Z`;
}).join(" ");
const DOTS = Array.from({ length: 11 }, (_, row) => 8 + row * 9)
  .flatMap((y) => Array.from({ length: 10 }, (_, col) => `M${11 + col * 9} ${y} a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0`))
  .join(" ");

function PatternLayer({ kind, color }: { kind: Pattern; color: string }) {
  switch (kind) {
    case "stripes":
      return <path d={STRIPES} stroke={color} strokeWidth={5} opacity={0.24} />;
    case "chevron":
      return <path d="M0 30 L50 56 L100 30 V50 L50 76 L0 50 Z" fill={color} opacity={0.28} />;
    case "split":
      return <rect x={50} y={0} width={50} height={100} fill={color} opacity={0.2} />;
    case "quarter":
      return <path d="M0 0 H50 V50 H0 Z M50 50 H100 V100 H50 Z" fill={color} opacity={0.2} />;
    case "rays":
      return <path d={RAYS} fill={color} opacity={0.18} />;
    case "band":
      return (
        <>
          <rect x={0} y={35} width={100} height={30} fill={color} opacity={0.2} />
          <path d="M0 31 H100 V32.6 H0 Z M0 67.4 H100 V69 H0 Z" fill={color} opacity={0.55} />
        </>
      );
    case "dots":
      return <path d={DOTS} fill={color} opacity={0.36} />;
    case "ring":
      return (
        <>
          <circle cx={50} cy={51} r={31} fill="none" stroke={color} strokeWidth={7} opacity={0.22} />
          <circle cx={50} cy={51} r={41} fill="none" stroke={color} strokeWidth={1.2} opacity={0.42} />
        </>
      );
  }
}

const TEXT_STYLE = { fontFamily: "var(--en)", paintOrder: "stroke" } as const;
const svgId = (id: string) => id.replace(/[^\w-]/g, "");

/** チームの紋章。タグは長さに合わせて文字を小さくし、全部入れる */
export function TeamCrest({ teamId, tag, logo, className }: { teamId: string; tag: string; logo?: string | null; className?: string }) {
  const id = svgId(useId());
  const { shape, pattern, palette } = crestLook(teamId);
  const [glow, ink, base] = palette;
  const d = SHAPES[shape];
  const text = tag.toUpperCase();
  const fs = Math.min(30, 74 / Math.max(text.length, 1));
  const cy = shape === "shield" || shape === "banner" ? 46 : shape === "crown" ? 51 : 49;
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0.85" y2="1">
          <stop offset="0" stopColor={glow} />
          <stop offset="0.55" stopColor={glow} stopOpacity={0.55} />
          <stop offset="1" stopColor={glow} stopOpacity={0.08} />
        </linearGradient>
        <clipPath id={`${id}c`}><path d={d} /></clipPath>
      </defs>
      <path d={d} fill={base} />
      <path d={d} fill={`url(#${id}g)`} />
      <g clipPath={`url(#${id}c)`}>
        <PatternLayer kind={pattern} color={ink} />
        <path d="M0 0 H100 V40 Q50 54 0 40 Z" fill="#fff" opacity={0.07} />
      </g>
      <path d={d} fill="none" stroke={ink} strokeOpacity={0.8} strokeWidth={2.4} />
      <path d={d} fill="none" stroke="#fff" strokeOpacity={0.2} strokeWidth={1.5} transform="translate(50 50) scale(0.84) translate(-50 -50)" />
      {logo ? (
        <image href={logo} x={20} y={20} width={60} height={60} preserveAspectRatio="xMidYMid meet" />
      ) : (
        <>
          <text x={50} y={cy} textAnchor="middle" dominantBaseline="central" fontWeight={800} fontSize={fs} letterSpacing={text.length > 5 ? 0.4 : 1.2}
            fill="#fff" stroke="rgba(0,0,0,0.38)" strokeWidth={3} style={TEXT_STYLE}>{text}</text>
          <rect x={38} y={Math.round((cy + fs * 0.62) * 10) / 10} width={24} height={1.6} rx={0.8} fill={ink} opacity={0.75} />
        </>
      )}
    </svg>
  );
}

const MEDAL_PATTERNS: Pattern[] = ["rays", "dots", "stripes", "ring"];

/** 選手のメダル。名前の頭 2 文字、縁は Tier の色 */
export function PlayerMedal({ playerId, name, tierColor, className }: { playerId: string; name: string; tierColor: string; className?: string }) {
  const id = svgId(useId());
  const { h, palette } = crestLook(`player:${playerId}`);
  const [glow, ink, base] = palette;
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0.85" y2="1">
          <stop offset="0" stopColor={glow} />
          <stop offset="0.6" stopColor={glow} stopOpacity={0.45} />
          <stop offset="1" stopColor={glow} stopOpacity={0.1} />
        </linearGradient>
        <clipPath id={`${id}c`}><circle cx={50} cy={50} r={44} /></clipPath>
      </defs>
      <circle cx={50} cy={50} r={44} fill={base} />
      <circle cx={50} cy={50} r={44} fill={`url(#${id}g)`} />
      <g clipPath={`url(#${id}c)`}><PatternLayer kind={MEDAL_PATTERNS[h % MEDAL_PATTERNS.length]} color={ink} /></g>
      <text x={50} y={51} textAnchor="middle" dominantBaseline="central" fontWeight={800} fontSize={34}
        fill="#fff" stroke="rgba(0,0,0,0.35)" strokeWidth={3} style={TEXT_STYLE}>{Array.from(name).slice(0, 2).join("")}</text>
      <circle cx={50} cy={50} r={47} fill="none" stroke={tierColor} strokeWidth={3.2} />
      <circle cx={50} cy={50} r={40.5} fill="none" stroke="#fff" strokeOpacity={0.18} strokeWidth={1.2} />
    </svg>
  );
}
