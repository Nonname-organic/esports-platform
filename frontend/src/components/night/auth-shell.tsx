import type { CSSProperties, ReactNode } from "react";
import s from "./auth.module.css";

/** ログイン・登録・パスワード再設定の画面。左に写真の帯、右にフォーム（スマホでは上下に並ぶ）。 */
export function AuthShell({
  img, imgPos, mark, title, lead, alt, children,
}: {
  img: string;
  imgPos?: string;
  /** 見出しの上の印。省略すると AXELIA のロゴを出す */
  mark?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  /** 区切り線の下の一文（新規登録へのリンクなど） */
  alt?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={s.auth}>
      <div className={s.stage} aria-hidden>
        <div className="ns-photo" style={{ "--img": `url(${JSON.stringify(img)})`, ...(imgPos ? { "--pos": imgPos } : {}) } as CSSProperties} />
        <div className={s.shade} />
        <div className="ns-beam ns-beam-1" />
        <div className="ns-grain" />
        <p className="ns-eyebrow">COMPETITIVE TOURNAMENT PLATFORM</p>
        <p className={s.wm}>AXELIA</p>
        <p className={s.tl}>Every Tournament. One Platform.</p>
      </div>
      <div className={s.side}>
        <div className={s.card}>
          {mark ? (
            <span className={s.mark}>{mark}</span>
          ) : (
            <img src="/brand/axelia-logo.png" alt="" width={64} height={56} className={s.logo} />
          )}
          <h1>{title}</h1>
          {lead && <p className={s.lead}>{lead}</p>}
          <div className={s.body}>{children}</div>
          {alt && <p className={s.alt}>{alt}</p>}
        </div>
      </div>
    </div>
  );
}
