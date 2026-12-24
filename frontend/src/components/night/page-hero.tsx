import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * 案A のページ上部の帯。画像が無いときは描いた背景を出す。
 * frame: サイドバーのある画面は "pad"、無い画面（公開ページ）は "wrap"（中央寄せ）。
 */
export function PageHero({
  eyebrow, title, sub, crumb, actions, img, imgPos, height, lat, frame = "pad", className, titleClassName, children,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  crumb?: ReactNode;
  actions?: ReactNode;
  img?: string | null;
  /** 写真の見せる位置（background-position） */
  imgPos?: string;
  height?: number;
  /** 見出しを英字の書体で出す */
  lat?: boolean;
  frame?: "pad" | "wrap";
  className?: string;
  titleClassName?: string;
  children?: ReactNode;
}) {
  return (
    <section className={cn("ns-phero", className)} style={height ? ({ "--ph": `${height}px` } as CSSProperties) : undefined}>
      {img ? (
        <div className="ns-photo" style={{ "--img": `url(${JSON.stringify(img)})`, ...(imgPos ? { "--pos": imgPos } : {}) } as CSSProperties} />
      ) : (
        <div className="ns-art" />
      )}
      <div className="ns-phero-shade" />
      <div className="ns-beam ns-beam-1" />
      <div className="ns-beam ns-beam-2" />
      <div className="ns-grain" />
      <div className={cn(frame === "wrap" ? "ns-wrap" : "ns-pad", "ns-phero-in")}>
        <div className="min-w-0">
          {crumb}
          {eyebrow && <p className={cn("ns-eyebrow", crumb ? "mt-7" : undefined)}>{eyebrow}</p>}
          <h1 data-lat={lat || undefined} className={titleClassName}>{title}</h1>
          {sub && <p className="ns-phero-sub">{sub}</p>}
          {children}
        </div>
        {actions && <div className="ns-acts">{actions}</div>}
      </div>
    </section>
  );
}
