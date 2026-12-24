import type { CSSProperties } from "react";
import { Shield, CheckCircle2, XCircle } from "lucide-react";
import { mapTone } from "@/components/night/map-tone";
import pf from "@/components/night/profile.module.css";
import m from "@/components/night/match.module.css";
import type { MatchDetail, BanPick } from "@/types/match";

interface BanPickTabProps {
  match: MatchDetail;
}

export function BanPickTab({ match }: BanPickTabProps) {
  if (match.ban_picks.length === 0) {
    return (
      <div className="ns-empty">
        <Shield aria-hidden="true" />
        <p>Ban/Pickデータがありません</p>
      </div>
    );
  }

  const sorted = [...match.ban_picks].sort((a, b) => a.order - b.order);
  const bans = sorted.filter((bp) => bp.action === "ban");
  const picks = sorted.filter((bp) => bp.action === "pick");

  return (
    <div>
      <section className="ns-panel">
        <h2 className={pf.h2i} data-jp="">Ban/Pickシーケンス</h2>
        <div className={m.bps}>
          {sorted.map((bp) => (
            <BanPickRow key={bp.order} bp={bp} match={match} />
          ))}
        </div>
      </section>

      <div className={bans.length > 0 && picks.length > 0 ? pf.g2 : undefined} style={{ marginTop: 20 }}>
        {bans.length > 0 && (
          <section className="ns-panel">
            <h2 className={pf.h2i} data-jp="">
              <XCircle aria-hidden="true" style={{ color: "#f87171" }} />
              BANされたマップ
            </h2>
            <div className={m.bans}>
              {bans.map((bp) => (
                <span key={bp.order}>{bp.map_name}</span>
              ))}
            </div>
          </section>
        )}

        {picks.length > 0 && (
          <section className="ns-panel">
            <h2 className={pf.h2i} data-jp="">
              <CheckCircle2 aria-hidden="true" style={{ color: "#34d399" }} />
              PICKされたマップ
            </h2>
            <div className={m.picks}>
              {picks.map((bp) => {
                const team = bp.team_id === match.team1?.id ? match.team1 : match.team2;
                return (
                  <div key={bp.order} style={{ "--mc": mapTone(bp.map_name)[0] } as CSSProperties}>
                    <b>{bp.map_name}</b>
                    <p>{team?.name ?? "?"} pick</p>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function BanPickRow({ bp, match }: { bp: BanPick; match: MatchDetail }) {
  const team = bp.team_id === match.team1?.id ? match.team1 : match.team2;

  return (
    <div className={m.bpr} data-a={bp.action}>
      <span className={m.bprO}>{bp.order}</span>
      <span className={m.bprA}>{bp.action}</span>
      <span className={m.tn2}>
        <span className="ns-tav">
          {team?.logo_url ? <img src={team.logo_url} alt="" /> : (team?.tag ?? "?").slice(0, 3)}
        </span>
        <span>{team?.name ?? "?"}</span>
      </span>
      <span className={m.mp}>{bp.map_name}</span>
      <span className={m.bprId}>{bp.map_id}</span>
    </div>
  );
}
