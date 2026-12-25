import Link from "next/link";
import s from "./chrome.module.css";

// Riot Games の開発者ポリシー（policies/general）の定型文。[Your product] を製品名にしただけで、原文のまま出す
const RIOT_NOTICE_EN =
  "AXELIA AXIS isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.";

/**
 * 全ページ共通のフッター。
 *
 * VALORANTの名称・エージェント名・ゲーム内映像を扱うため、Riot Gamesの
 * 方針が求める「非公認である旨」の表示をここで行う（日本語訳と英語の原文）。
 */
export function Footer() {
  return (
    <footer className={s.ft}>
      <div className={s.ftIn}>
        <div className={s.ftTop}>
          <div>
            <Link href="/" className={s.logo} aria-label="AXELIA">
              <img src="/brand/axelia-logo.png" alt="" width={32} height={28} />
              <span>AXELIA</span>
            </Link>
            <p className={s.ftTag}>VALORANT大会の運営・記録・統計を一元化するプラットフォーム</p>
          </div>

          <nav className={s.ftLinks} aria-label="フッター">
            <Link href="/terms">利用規約</Link>
            <Link href="/privacy">プライバシーポリシー</Link>
            <Link href="/tournaments">大会一覧</Link>
            <Link href="/contact">お問い合わせ</Link>
          </nav>
        </div>

        <div className={s.ftLegal}>
          <p>
            AXELIA AXIS は Riot Games が承認・公認したものではなく、Riot Games または
            その関係者の見解や意見を反映するものではありません。VALORANT および
            Riot Games は Riot Games, Inc. の商標または登録商標です。
          </p>
          <p lang="en">{RIOT_NOTICE_EN}</p>
          <p>© {new Date().getFullYear()} AXELIA</p>
        </div>
      </div>
    </footer>
  );
}
