"use client";

import { useState } from "react";
import { AlertTriangle, Check, XCircle } from "lucide-react";
import a from "@/components/night/acct.module.css";
import s from "@/components/night/admin.module.css";
import type { MatchDetail, BOFormat } from "@/types/match";
import { ScoreForm } from "./score-form";
import type { useMatchAdmin } from "@/features/matches/hooks/use-match-admin";

const GAME_COUNT: Record<BOFormat, number> = {
  BO1: 1,
  BO3: 3,
  BO5: 5,
};

interface GameManagerProps {
  match: MatchDetail;
  game: string;
  updateScore: ReturnType<typeof useMatchAdmin>["updateScore"];
}

export function GameManager({ match, game, updateScore }: GameManagerProps) {
  const maxGames = GAME_COUNT[match.format];
  const [activeGame, setActiveGame] = useState(1);

  // 対戦チームが決まっていれば、開始の前でも入力できる（保存で試合を開始する）
  const notStarted = match.status === "scheduled";
  const isDisabled = !(match.status === "ongoing" || (notStarted && match.team1 && match.team2));

  const currentGame = match.games.find((g) => g.game_number === activeGame);

  // ゲームの勝者を判定（最高スコアを持つチーム）
  const getGameResult = (gameNum: number) => {
    const g = match.games.find((g) => g.game_number === gameNum);
    if (!g || !g.winner_id) return null;
    return g.winner_id === match.team1?.id ? "team1" : "team2";
  };

  const handleScoreSubmit = async (data: {
    gameNumber: number;
    team1_score: number;
    team2_score: number;
    duration_seconds?: number;
  }) => {
    await updateScore.mutateAsync(data);
  };

  return (
    <section className={a.card2}>
      {/* ゲームタブ */}
      <div className={s.gtabs}>
        {Array.from({ length: maxGames }, (_, i) => i + 1).map((gameNum) => {
          const result = getGameResult(gameNum);
          const hasGame = match.games.some((g) => g.game_number === gameNum);

          return (
            <button
              key={gameNum}
              type="button"
              onClick={() => setActiveGame(gameNum)}
              aria-current={activeGame === gameNum || undefined}
            >
              Game {gameNum}
              {result && <i data-w={result === "team1" ? "1" : "2"} />}
              {hasGame && !result && <i />}
            </button>
          );
        })}
      </div>

      {/* 現在のゲームスコア表示 */}
      {currentGame && (currentGame.team1_score > 0 || currentGame.team2_score > 0) && (
        <div className={s.curs}>
          <span>
            <small>現在のスコア</small>
            {currentGame.map_name && <em>{currentGame.map_name}</em>}
          </span>
          <b>{currentGame.team1_score}<i>–</i>{currentGame.team2_score}</b>
        </div>
      )}

      {/* スコア入力フォーム */}
      {isDisabled && (
        <p className="ns-msg mt-4" data-tone="warn">
          <AlertTriangle aria-hidden />スコアを入力できるのは、進行中の試合と、対戦チームが決まった開始前の試合です
        </p>
      )}
      {!isDisabled && notStarted && (
        <p className={s.note3}>保存すると試合を開始します（出場登録もここで固定されます）</p>
      )}

      <ScoreForm
        gameNumber={activeGame}
        team1={match.team1}
        team2={match.team2}
        currentGame={currentGame}
        game={game}
        isDisabled={isDisabled}
        onSubmit={handleScoreSubmit}
      />

      {updateScore.isError && (
        <p role="alert" className="ns-msg mt-3" data-tone="err"><XCircle aria-hidden />スコアの更新に失敗しました。再試行してください。</p>
      )}
      {updateScore.isSuccess && (
        <p className="ns-msg mt-3" data-tone="ok"><Check aria-hidden />スコアを更新しました</p>
      )}
    </section>
  );
}
