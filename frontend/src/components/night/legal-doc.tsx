import type { ReactNode } from "react";
import { PageHero } from "./page-hero";
import s from "./legal.module.css";

export type LegalSection = { heading: string; body: string[]; list?: string[] };

/** 利用規約・プライバシーポリシーの本文。左の番号は並び順から振る（見出しの「1. 」は番号と重なるので外す）。 */
export function LegalDoc({
  eyebrow, title, updated, img, sections,
}: {
  eyebrow: ReactNode;
  title: string;
  updated: string;
  img: string;
  sections: LegalSection[];
}) {
  return (
    <>
      <PageHero frame="wrap" height={300} img={img} eyebrow={eyebrow} title={title} sub={`最終更新日: ${updated}`} className={s.hero} />
      <div className="ns-wrap">
        <div className={s.doc}>
          {sections.map(({ heading, body, list }, i) => (
            <section key={heading} className={s.sec}>
              <span className={s.no}>{String(i + 1).padStart(2, "0")}</span>
              <div>
                <h2>{heading.replace(/^\d+\.\s*/, "")}</h2>
                {body.map((p) => <p key={p}>{p}</p>)}
                {list && (
                  <ul>
                    {list.map((item) => (
                      <li key={item}><span aria-hidden>・</span><span>{item}</span></li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
