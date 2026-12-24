"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import s from "./hero.module.css";

/**
 * Hero の背景（案A NIGHT STAGE）。
 *
 * ポスターを背景に敷き、その上に動画を重ねる。紫の色調は .photo::after が上からかける。
 *
 * 挙動:
 *   - prefers-reduced-motion / Save-Data・2g: 動画を読み込まずポスターだけ。
 *   - IntersectionObserver: 画面外では pause。
 *   - 動画未配置/失敗: onError で動画を外し、ポスターを残す（CLS無し）。
 *
 * 動画URLは env で差し替え可能（CloudFront / Cloudflare R2 等のCDN配信想定）。Mobile用は軽量版を別指定可能。
 */
// GitHub Variables 未設定時、build-arg は空文字 "" になり process.env にも "" が入る。
// 空/空白は「未指定」として undefined 扱いにし、空 src の <source> を絶対に出さない。
const env = (v: string | undefined): string | undefined => (v && v.trim() ? v.trim() : undefined);

// webm はデフォルト同梱しない（未指定なら webm <source> 自体を出さない）。mp4 のみローカル既定を持つ。
const D_WEBM = env(process.env.NEXT_PUBLIC_HERO_VIDEO_WEBM);
const D_MP4 = env(process.env.NEXT_PUBLIC_HERO_VIDEO_MP4) ?? "/hero/hero.mp4";
// Tablet/Mobile は仕様の単一env（_TABLET/_MOBILE = mp4想定）を優先し、webm別指定も許可。
const T_WEBM = env(process.env.NEXT_PUBLIC_HERO_VIDEO_WEBM_TABLET) ?? D_WEBM;
const T_MP4 =
  env(process.env.NEXT_PUBLIC_HERO_VIDEO_MP4_TABLET) ?? env(process.env.NEXT_PUBLIC_HERO_VIDEO_TABLET) ?? D_MP4;
const M_WEBM = env(process.env.NEXT_PUBLIC_HERO_VIDEO_WEBM_MOBILE) ?? T_WEBM;
const M_MP4 =
  env(process.env.NEXT_PUBLIC_HERO_VIDEO_MP4_MOBILE) ?? env(process.env.NEXT_PUBLIC_HERO_VIDEO_MOBILE) ?? T_MP4;
const POSTER = env(process.env.NEXT_PUBLIC_HERO_POSTER) ?? "/hero/hero-poster.svg";

type Tier = "desktop" | "tablet" | "mobile";
function pickTier(): Tier {
  if (typeof window === "undefined") return "desktop";
  if (window.matchMedia("(max-width: 640px)").matches) return "mobile";
  if (window.matchMedia("(max-width: 1024px)").matches) return "tablet";
  return "desktop";
}
const TIER_SOURCES: Record<Tier, { webm?: string; mp4: string }> = {
  desktop: { webm: D_WEBM, mp4: D_MP4 },
  tablet: { webm: T_WEBM, mp4: T_MP4 },
  mobile: { webm: M_WEBM, mp4: M_MP4 },
};

export function HeroBackgroundVideo() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [saveData, setSaveData] = useState(false);
  const [tier, setTier] = useState<Tier>("desktop");

  // prefers-reduced-motion
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(mq.matches);
    apply();
    mq.addEventListener?.("change", apply);
    return () => mq.removeEventListener?.("change", apply);
  }, []);

  // Save-Data / 低速回線（2g系）: 動画を読み込まず Poster のみに落とす
  useEffect(() => {
    const conn = (navigator as unknown as {
      connection?: { saveData?: boolean; effectiveType?: string };
    }).connection;
    if (!conn) return;
    const apply = () =>
      setSaveData(Boolean(conn.saveData) || /(^|-)2g$/.test(conn.effectiveType ?? ""));
    apply();
    (conn as unknown as EventTarget).addEventListener?.("change", apply);
    return () => (conn as unknown as EventTarget).removeEventListener?.("change", apply);
  }, []);

  // ビューポートに応じた別動画（Desktop / Tablet / Mobile）
  useEffect(() => {
    const apply = () => setTier(pickTier());
    apply();
    const mqs = [window.matchMedia("(max-width: 640px)"), window.matchMedia("(max-width: 1024px)")];
    mqs.forEach((mq) => mq.addEventListener?.("change", apply));
    return () => mqs.forEach((mq) => mq.removeEventListener?.("change", apply));
  }, []);

  const sources = useMemo(() => TIER_SOURCES[tier], [tier]);

  // ソース切替時に再読込
  useEffect(() => {
    if (videoRef.current && !reduced && !failed && !saveData) {
      setReady(false);
      videoRef.current.load();
    }
  }, [sources, reduced, failed, saveData]);

  // IntersectionObserver: 画面外で pause / 画面内で play
  useEffect(() => {
    const el = videoRef.current;
    if (!el || reduced || failed || saveData) return;
    const io = new IntersectionObserver(
      (entries) => {
        const e = entries[0];
        if (!e) return;
        if (e.isIntersecting) el.play().catch(() => {});
        else el.pause();
      },
      { threshold: 0.1 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduced, failed, saveData]);

  const showVideo = !reduced && !failed && !saveData;

  return (
    <div className={`ns-photo ${s.photo}`} style={{ "--img": `url(${POSTER})` } as React.CSSProperties} aria-hidden>
      {showVideo && (
        <video
          ref={videoRef}
          key={tier}
          className={s.bgv}
          data-ready={ready ? "" : undefined}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          poster={POSTER}
          onCanPlay={() => setReady(true)}
          onError={() => setFailed(true)}
        >
          {sources.webm ? <source src={sources.webm} type="video/webm" /> : null}
          <source src={sources.mp4} type="video/mp4" />
        </video>
      )}
    </div>
  );
}
