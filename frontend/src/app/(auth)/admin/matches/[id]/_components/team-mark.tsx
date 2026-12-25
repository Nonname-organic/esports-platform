import s from "@/components/night/admin.module.css";

/** チームの印（ロゴが無いときはタグの頭3文字）。right は右側（team2）の色、size は小さい印 */
export function TeamMark({ team, right, size }: {
  team: { name?: string; tag?: string | null; logo_url?: string | null } | null | undefined;
  right?: boolean;
  size?: "m" | "s" | "xs";
}) {
  return (
    <span className={s.tl} data-r={right || undefined} data-s={size}>
      {team?.logo_url ? <img src={team.logo_url} alt="" /> : (team?.tag ?? team?.name ?? "TBD").slice(0, 3).toUpperCase()}
    </span>
  );
}
