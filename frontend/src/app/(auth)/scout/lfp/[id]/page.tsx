"use client";

import { use, type CSSProperties, type ReactNode } from "react";
import { rankColor } from "@/lib/valorant";
import Link from "next/link";
import { ChevronRight, Shield, MapPin, Users, Calendar, MessageSquare, Edit2, Trash2, Loader2, Search } from "lucide-react";
import { useLFP, useDeleteLFP } from "@/features/lfp/hooks/use-lfp";
import { useAuthStore } from "@/store/auth-store";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { BackLink } from "@/components/back-link";
import { PHOTO } from "@/components/night/photos";
import sc from "@/components/night/scout.module.css";


const STATUS_LABEL: Record<string, string> = {
  open: "募集中",
  paused: "一時停止",
  closed: "募集終了",
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={cn("ns-panel", sc.dsec)}>
      <h2>{title}</h2>
      <div className={sc.dbody}>{children}</div>
    </section>
  );
}

export default function LFPDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: post, isLoading } = useLFP(id);
  const user = useAuthStore((s) => s.user);
  const router = useRouter();
  const deleteLFP = useDeleteLFP();

  if (isLoading) {
    return (
      <div className={cn(sc.page, sc.wait)} data-k="lfp">
        <i aria-hidden />
      </div>
    );
  }

  // 帯（アリーナの写真）と戻るリンク・パンくず。見つからないときはタイトルを出さない
  const band = (
    <section className={cn("ns-phero", sc.band, sc.deep)} style={{ "--ph": "250px" } as CSSProperties}>
      <div className="ns-photo" style={{ "--img": `url(${PHOTO.arena})`, "--pos": "center 40%" } as CSSProperties} />
      <div className="ns-phero-shade" />
      <div className="ns-grain" />
      <div className="ns-pad ns-phero-in">
        <div className="min-w-0">
          <BackLink />
          <nav aria-label="パンくずリスト" className="ns-crumb">
            <Link href="/scout">Scout</Link>
            <ChevronRight aria-hidden />
            <Link href="/scout/lfp">チーム募集</Link>
            {post && (
              <>
                <ChevronRight aria-hidden />
                <span aria-current="page" className="min-w-0 shrink truncate">{post.title}</span>
              </>
            )}
          </nav>
          <p className="ns-eyebrow">LFP · LOOKING FOR PLAYERS</p>
        </div>
      </div>
    </section>
  );

  if (!post) {
    return (
      <div className={sc.page} data-k="lfp">
        {band}
        <div className="ns-pad">
          <div className={cn("ns-panel", sc.need)} data-glass data-up>
            <span className="ns-hi"><Search aria-hidden /></span>
            <p>募集が見つかりません</p>
            <Link href="/scout/lfp" className="ns-btn-line">一覧に戻る</Link>
          </div>
        </div>
      </div>
    );
  }

  const status = STATUS_LABEL[post.status] ? post.status : "open";
  const isOwner = user?.id === post.owner_id;

  const handleDelete = async () => {
    if (!confirm("この募集を削除しますか？")) return;
    await deleteLFP.mutateAsync(post.id);
    router.push("/scout/lfp");
  };

  return (
    <div className={sc.page} data-k="lfp">
      {band}

      <div className="ns-pad">
        {/* ヘッダー */}
        <div className={cn("ns-panel", sc.dh)} data-glass>
          <span className={sc.bigav} data-logo={post.team_logo_url ? "" : undefined}>
            {post.team_logo_url ? <img src={post.team_logo_url} alt="" /> : <Shield aria-hidden />}
          </span>
          <div className={sc.who}>
            <div className={sc.wtop}>
              <span className={sc.st} data-s={status}>{STATUS_LABEL[status]}</span>
              <Link href={`/teams/${post.team_id}`}>{post.team_name} [{post.team_tag}]</Link>
            </div>
            <h1>{post.title}</h1>
            <div className={sc.facts}>
              <span><b className={rankColor(post.min_rank)}>{post.min_rank}〜</b></span>
              <span><Users aria-hidden />{post.headcount}名募集</span>
              {post.region && <span><MapPin aria-hidden />{post.region}</span>}
              {post.deadline && <span><Calendar aria-hidden />期限 {post.deadline}</span>}
            </div>
          </div>
          {isOwner && (
            <div className={sc.dacts}>
              <Link href={`/scout/lfp/${post.id}/edit`} className="ns-btn-line">
                <Edit2 aria-hidden /> 編集
              </Link>
              <button type="button" onClick={handleDelete} disabled={deleteLFP.isPending} className="ns-btn-danger">
                {deleteLFP.isPending ? <Loader2 aria-hidden className="animate-spin" /> : <Trash2 aria-hidden />} 削除
              </button>
            </div>
          )}
        </div>

        <div className={sc.dgrid}>
          <div className={sc.stack}>
            {/* 募集ロール */}
            <Section title="募集ロール">
              <div className={sc.tags}>
                {post.roles.map((r) => (
                  <span key={r} className={cn("ns-tg", sc.big)} data-en data-tone="t">{r}</span>
                ))}
              </div>
            </Section>

            {/* 活動情報 */}
            <Section title="活動情報">
              <dl className={sc.kv3} data-n="2">
                {post.activity_level && (
                  <div>
                    <dt>活動レベル</dt>
                    <dd>{post.activity_level}</dd>
                  </div>
                )}
                {post.activity_time.length > 0 && (
                  <div>
                    <dt>活動時間</dt>
                    <dd>{post.activity_time.join(" / ")}</dd>
                  </div>
                )}
                {post.age_requirement && (
                  <div>
                    <dt>年齢条件</dt>
                    <dd>{post.age_requirement}</dd>
                  </div>
                )}
                {post.tournaments.length > 0 && (
                  <div>
                    <dt>大会参加予定</dt>
                    <dd>{post.tournaments.join(" / ")}</dd>
                  </div>
                )}
              </dl>
            </Section>

            {/* Discord */}
            {post.discord && (
              <Section title="連絡先">
                <div className={sc.contact}>
                  <div>
                    <MessageSquare aria-hidden />
                    <span>{post.discord}</span>
                  </div>
                </div>
              </Section>
            )}
          </div>

          <div className={sc.stack}>
            {/* 加入条件 */}
            {post.description && (
              <Section title="加入条件">
                <p className={sc.txt}>{post.description}</p>
              </Section>
            )}

            {/* チーム紹介 */}
            {post.team_intro && (
              <Section title="チーム紹介">
                <p className={sc.txt}>{post.team_intro}</p>
              </Section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
