import { Globe, Twitter, Twitch } from "lucide-react";
import { cn } from "@/lib/utils";
import p from "@/components/night/profile.module.css";
import type { Team, TeamStats } from "@/types/team";
import { TeamTags } from "./team-tags";

interface TeamHeaderProps {
  team: Team;
  stats: TeamStats;
}

/** チームの名札（帯に重ねるガラスの板）: ロゴ・ゲーム・リージョン・名前・説明・タグ・SNS・4つの数字 */
export function TeamHeader({ team, stats }: TeamHeaderProps) {
  const winRatePct = (stats.win_rate * 100).toFixed(1);
  const links = team.social_links;

  return (
    <header className={cn("ns-panel", p.pcHd)} data-glass>
      <div className={p.pcTop} data-top>
        <span className={p.pav} data-team>
          {team.logo_url ? <img src={team.logo_url} alt={team.name} /> : team.tag.slice(0, 3)}
        </span>

        <div className={p.who}>
          <div className={p.tagrow}>
            <span className="ns-tg" data-en data-tone="v">{team.game}</span>
            {team.region && <span className="ns-tg" data-en>{team.region}</span>}
          </div>
          <h1>
            {team.name}
            <span className={p.tag2}>[{team.tag}]</span>
          </h1>
          {team.description && <p className={p.desc}>{team.description}</p>}
          <TeamTags teamId={String(team.id)} />
        </div>

        {links && (links.twitter || links.twitch || links.website) && (
          <div className={p.soc}>
            {links.twitter && (
              <a href={`https://twitter.com/${links.twitter}`} target="_blank" rel="noopener noreferrer" aria-label="Twitter">
                <Twitter aria-hidden />
              </a>
            )}
            {links.twitch && (
              <a href={`https://twitch.tv/${links.twitch}`} target="_blank" rel="noopener noreferrer" aria-label="Twitch">
                <Twitch aria-hidden />
              </a>
            )}
            {links.website && (
              <a href={links.website} target="_blank" rel="noopener noreferrer" aria-label="Website">
                <Globe aria-hidden />
              </a>
            )}
          </div>
        )}
      </div>

      <div className={p.pcMid}>
        <div className={p.pcSt} data-t4>
          <div><p>勝率</p><b style={stats.win_rate >= 0.6 ? { color: "#6ee7b7" } : undefined}>{winRatePct}%</b></div>
          <div><p>レーティング</p><b>{stats.rating?.toLocaleString() ?? "—"}</b></div>
          <div><p>勝 / 敗</p><b>{stats.wins}W {stats.losses}L</b></div>
          <div><p>大会優勝</p><b>{stats.tournaments_won} / {stats.tournaments_played}</b></div>
        </div>
      </div>
    </header>
  );
}
