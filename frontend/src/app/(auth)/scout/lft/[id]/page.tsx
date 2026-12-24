"use client";

import { use, type CSSProperties, type ReactNode } from "react";
import { rankColor } from "@/lib/valorant";
import Link from "next/link";
import { ChevronRight, MapPin, Clock, Trophy, Calendar, MessageSquare, Twitter, Edit2, User2, Search } from "lucide-react";
import { useLFT } from "@/features/lft/hooks/use-lft";
import { useAuthStore } from "@/store/auth-store";
import { cn } from "@/lib/utils";
import { PHOTO } from "@/components/night/photos";
import sc from "@/components/night/scout.module.css";


const STATUS_LABEL: Record<string, string> = {
  open: "募集中",
  negotiating: "交渉中",
  closed: "募集停止",
};

const EXP_LABEL: Record<string, string> = { none: "なし", some: "少しあり", many: "多数あり" };
const PREMIER_LABEL: Record<string, string> = { none: "なし", yes: "あり" };

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={cn("ns-panel", sc.dsec)}>
      <h2>{title}</h2>
      <div className={sc.dbody}>{children}</div>
    </section>
  );
}

export default function LFTDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: post, isLoading } = useLFT(id);
  const user = useAuthStore((s) => s.user);

  if (isLoading) {
    return (
      <div className={cn(sc.page, sc.wait)} data-k="lft">
        <i aria-hidden />
      </div>
    );
  }

  // 帯（紙吹雪の客席の写真）とパンくず。見つからないときは名前を出さない
  const band = (
    <section className={cn("ns-phero", sc.band, sc.deep)} style={{ "--ph": "250px" } as CSSProperties}>
      <div className="ns-photo" style={{ "--img": `url(${PHOTO.confetti})`, "--pos": "center 42%" } as CSSProperties} />
      <div className="ns-phero-shade" />
      <div className="ns-grain" />
      <div className="ns-pad ns-phero-in">
        <div className="min-w-0">
          <nav aria-label="パンくずリスト" className="ns-crumb">
            <Link href="/scout">Scout</Link>
            <ChevronRight aria-hidden />
            <Link href="/scout/lft">LFT</Link>
            {post && (
              <>
                <ChevronRight aria-hidden />
                <span aria-current="page" className="min-w-0 shrink truncate">{post.in_game_name}</span>
              </>
            )}
          </nav>
          <p className="ns-eyebrow">LFT · LOOKING FOR TEAM</p>
        </div>
      </div>
    </section>
  );

  if (!post) {
    return (
      <div className={sc.page} data-k="lft">
        {band}
        <div className="ns-pad">
          <div className={cn("ns-panel", sc.need)} data-glass data-up>
            <span className="ns-hi"><Search aria-hidden /></span>
            <p>LFTが見つかりません</p>
            <Link href="/scout/lft" className="ns-btn-line">一覧に戻る</Link>
          </div>
        </div>
      </div>
    );
  }

  const status = STATUS_LABEL[post.status] ? post.status : "open";
  const isOwner = user?.id === post.user_id;

  return (
    <div className={sc.page} data-k="lft">
      {band}

      <div className="ns-pad">
        {/* ヘッダー */}
        <div className={cn("ns-panel", sc.dh)} data-glass>
          <span className={sc.bigav}>
            {post.avatar_url ? <img src={post.avatar_url} alt="" /> : post.in_game_name.charAt(0)}
          </span>
          <div className={sc.who}>
            <div className={sc.wtop}>
              <span className={sc.st} data-s={status}>{STATUS_LABEL[status]}</span>
            </div>
            <h1 data-en>{post.in_game_name}</h1>
            <div className={sc.facts}>
              <span>現在 <b className={rankColor(post.current_rank)}>{post.current_rank}</b></span>
              <span>最高 <b className={rankColor(post.peak_rank)}>{post.peak_rank}</b></span>
              {post.region && <span><MapPin aria-hidden />{post.region}</span>}
              {post.deadline && <span><Calendar aria-hidden />期限 {post.deadline}</span>}
            </div>
          </div>
          <div className={sc.dacts}>
            {/* 主要導線: プレイヤープロフィールへ（見落とし防止のためボタン化） */}
            <Link href={`/players/${post.player_id}`} className="ns-btn">
              <User2 aria-hidden /> プロフィールを見る
            </Link>
            {isOwner && (
              <Link href="/scout/lft/me" className="ns-btn-line">
                <Edit2 aria-hidden /> 編集
              </Link>
            )}
          </div>
        </div>

        <div className={sc.dgrid}>
          <div className={sc.stack}>
            <Section title="希望ロール">
              <div className={sc.tags}>
                {post.roles.map((r) => (
                  <span key={r} className={cn("ns-tg", sc.big)} data-en data-tone="v">{r}</span>
                ))}
              </div>
            </Section>

            {post.agents.length > 0 && (
              <Section title="メインエージェント">
                <div className={sc.tags}>
                  {post.agents.map((a) => (
                    <span key={a} className={cn("ns-tg", sc.big)} data-en>{a}</span>
                  ))}
                </div>
              </Section>
            )}

            <Section title="活動情報">
              <dl className={sc.kv3}>
                {post.activity_time.length > 0 && (
                  <div>
                    <dt><Clock aria-hidden />活動時間</dt>
                    <dd>{post.activity_time.join(" / ")}</dd>
                  </div>
                )}
                {post.experience && (
                  <div>
                    <dt><Trophy aria-hidden />大会経験</dt>
                    <dd>{EXP_LABEL[post.experience] ?? post.experience}</dd>
                  </div>
                )}
                {post.premier && (
                  <div>
                    <dt>Premier経験</dt>
                    <dd>{PREMIER_LABEL[post.premier] ?? post.premier}</dd>
                  </div>
                )}
              </dl>
            </Section>
          </div>

          <div className={sc.stack}>
            {post.description && (
              <Section title="自己PR">
                <p className={sc.txt}>{post.description}</p>
              </Section>
            )}

            {post.conditions && (
              <Section title="希望条件">
                <p className={sc.txt}>{post.conditions}</p>
              </Section>
            )}

            {(post.discord || post.twitter) && (
              <Section title="連絡先">
                <div className={sc.contact}>
                  {post.discord && (
                    <div>
                      <MessageSquare aria-hidden />
                      <span>{post.discord}</span>
                    </div>
                  )}
                  {post.twitter && (
                    <a href={`https://twitter.com/${post.twitter.replace(/^@/, "")}`} target="_blank" rel="noopener noreferrer">
                      <Twitter aria-hidden />
                      {post.twitter}
                    </a>
                  )}
                </div>
              </Section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
