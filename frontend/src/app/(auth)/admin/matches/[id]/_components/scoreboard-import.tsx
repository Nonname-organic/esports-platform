"use client";

import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, ImageUp, Loader2, ScanLine, X } from "lucide-react";
import a from "@/components/night/acct.module.css";
import s from "@/components/night/admin.module.css";
import { ALL_VALORANT_AGENTS, combatScore } from "@/lib/valorant";
import { matchApi } from "@/features/matches/api/match-api";
import { matchKeys } from "@/features/matches/hooks/use-matches";
import type {
  MatchDetail,
  ScoreboardParseResult,
  ScoreboardParseRow,
} from "@/types/match";

interface ScoreboardImportProps {
  match: MatchDetail;
}

/** 編集中の1行。OCR結果を初期値に、運営が修正できる状態で保持する */
interface EditableRow {
  key: string;
  ocrName: string;
  playerId: string;
  agent: string;
  acs: string;
  kills: string;
  deaths: string;
  assists: string;
  firstBloods: string;
  matchConfidence: number;
  /** 読み取れなかった項目（入力欄を強調する） */
  missing: string[];
}

/** 数値入力欄と、バックエンドが返す未読取ラベルの対応 */
const STAT_FIELDS: { field: keyof EditableRow & string; label: string }[] = [
  { field: "acs", label: "ACS" },
  { field: "kills", label: "K" },
  { field: "deaths", label: "D" },
  { field: "assists", label: "A" },
  { field: "firstBloods", label: "FB" },
];

function toEditable(row: ScoreboardParseRow, index: number): EditableRow {
  const num = (v: number | null) => (v == null ? "" : String(v));
  return {
    key: `${index}-${row.ocr_name}`,
    ocrName: row.ocr_name,
    playerId: row.player_id ?? "",
    agent: row.agent ?? "",
    acs: num(row.acs),
    kills: num(row.kills),
    deaths: num(row.deaths),
    assists: num(row.assists),
    firstBloods: num(row.first_bloods),
    matchConfidence: row.match_confidence,
    missing: row.missing ?? [],
  };
}

export function ScoreboardImport({ match }: ScoreboardImportProps) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const [gameNumber, setGameNumber] = useState(1);
  const [parsed, setParsed] = useState<ScoreboardParseResult | null>(null);
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [team1Score, setTeam1Score] = useState("");
  const [team2Score, setTeam2Score] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // 保存した時点で未確定だったか（開始の前なら保存で開始する）。勝敗が決まるマップの保存で、サーバーが試合を確定する
  const [savedWhileOngoing, setSavedWhileOngoing] = useState(false);
  const [dragging, setDragging] = useState(false);

  /** 選択された選手がどちらのチームかを候補一覧から引く */
  const teamIdOf = (playerId: string): string => {
    for (const team of parsed?.teams ?? []) {
      if (team.players.some((p) => p.id === playerId)) return team.id;
    }
    return "";
  };

  const parseMutation = useMutation({
    mutationFn: (file: File) => matchApi.parseScoreboard(match.id, file),
    onSuccess: (res) => {
      const data = res.data;
      setParsed(data);
      setRows(data.rows.map(toEditable));
      if (data.detected_score) {
        setTeam1Score(String(data.detected_score[0]));
        setTeam2Score(String(data.detected_score[1]));
      }
      setError(null);
      setSaved(false);
    },
    onError: (e: Error) => {
      setParsed(null);
      setRows([]);
      setError(e.message);
    },
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      matchApi.saveGamePlayerStats(match.id, gameNumber, {
        team1_score: Number(team1Score),
        team2_score: Number(team2Score),
        player_stats: rows
          .filter((r) => r.playerId)
          .map((r) => ({
            player_id: r.playerId,
            team_id: teamIdOf(r.playerId),
            agent: r.agent || null,
            kills: Number(r.kills) || 0,
            deaths: Number(r.deaths) || 0,
            assists: Number(r.assists) || 0,
            score: combatScore(Number(r.acs) || 0, Number(team1Score) + Number(team2Score)),
            first_bloods: Number(r.firstBloods) || 0,
          })),
      }),
    onSuccess: () => {
      setSavedWhileOngoing(match.status !== "completed");
      qc.invalidateQueries({ queryKey: matchKeys.detail(match.id) });
      setSaved(true);
      setError(null);
    },
    onError: (e: Error) => setError(e.message),
  });

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    setSaved(false);
    parseMutation.mutate(file);
  };

  const update = (key: string, field: keyof EditableRow, value: string) => {
    setRows((prev) =>
      prev.map((r) => (r.key === key ? { ...r, [field]: value } : r)),
    );
  };

  // 同じ選手を2行に割り当ててしまうと保存時に重複するため、事前に検出して止める
  const assigned = rows.map((r) => r.playerId).filter(Boolean);
  const duplicated = assigned.length !== new Set(assigned).size;
  const missingPlayer = rows.some((r) => !r.playerId);
  const scoreFilled = team1Score !== "" && team2Score !== "";
  const canSave =
    rows.length > 0 && !duplicated && !missingPlayer && scoreFilled &&
    !saveMutation.isPending;

  return (
    <section className={a.card2}>
      <h2><ScanLine aria-hidden />スコアボード取り込み</h2>
      <p className={a.lead2}>
        スクリーンショット1枚で全選手の成績を登録。開始前の試合は保存で開始し、勝敗が決まるマップの保存で確定
      </p>

      {/* マップ選択 */}
      <div className={s.rowm}>
        <span id="sb-map">マップ</span>
        <div className={s.mbt} role="group" aria-labelledby="sb-map">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-pressed={gameNumber === n} onClick={() => setGameNumber(n)}>
              {n}
            </button>
          ))}
        </div>
      </div>

      {/* アップロード領域 */}
      <div
        role="button"
        tabIndex={0}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
        onClick={() => fileRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            fileRef.current?.click();
          }
        }}
        className={s.dz2}
        data-drag={dragging || undefined}
      >
        {parseMutation.isPending ? (
          <>
            <Loader2 className="animate-spin" aria-hidden />
            <small>スコアボードを解析中…</small>
          </>
        ) : (
          <>
            <ImageUp aria-hidden />
            <b>スコアボードのスクリーンショットをドロップ</b>
            <small>クリックして選択も可能（PNG / JPEG / WebP）</small>
          </>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
      </div>

      {error && (
        <p role="alert" className="ns-msg mt-3.5" data-tone="err">
          <X aria-hidden />
          {error}
        </p>
      )}

      {parsed && parsed.warnings.length > 0 && (
        <ul className={s.wrn}>
          {parsed.warnings.map((w) => (
            <li key={w}>
              <AlertTriangle aria-hidden />
              {w}
            </li>
          ))}
        </ul>
      )}

      {parsed && (
        <>
          {/* ラウンドスコア */}
          <div className={s.rsc}>
            <small>ラウンドスコア</small>
            <span>{match.team1?.name ?? "Team 1"}</span>
            <input
              value={team1Score}
              onChange={(e) => setTeam1Score(e.target.value.replace(/\D/g, ""))}
              inputMode="numeric"
              aria-label={`${match.team1?.name ?? "Team 1"} のラウンド数`}
              className="ns-inp"
            />
            <span>-</span>
            <input
              value={team2Score}
              onChange={(e) => setTeam2Score(e.target.value.replace(/\D/g, ""))}
              inputMode="numeric"
              aria-label={`${match.team2?.name ?? "Team 2"} のラウンド数`}
              className="ns-inp"
            />
            <span>{match.team2?.name ?? "Team 2"}</span>
          </div>

          {/* 編集テーブル */}
          <div className={s.sbw}>
            <table className={s.sbt2}>
              <thead>
                <tr>
                  <th>読み取り名</th>
                  <th>選手</th>
                  <th>エージェント</th>
                  <th>ACS</th>
                  <th>K</th>
                  <th>D</th>
                  <th>A</th>
                  <th>FB</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.key}>
                    <td>
                      <span className={s.on2}>{row.ocrName}</span>
                      {row.playerId && row.matchConfidence < 0.85 && (
                        <span className={s.q} title="名前の一致度が低いため確認してください">?</span>
                      )}
                    </td>
                    <td>
                      <select
                        value={row.playerId}
                        onChange={(e) => update(row.key, "playerId", e.target.value)}
                        aria-label={`${row.ocrName} の選手`}
                        data-bad={row.playerId ? undefined : ""}
                      >
                        <option value="">選手を選択</option>
                        {(parsed.teams ?? []).map((team) => (
                          <optgroup key={team.id} label={team.name}>
                            {team.players.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        value={row.agent}
                        onChange={(e) => update(row.key, "agent", e.target.value)}
                        aria-label={`${row.ocrName} のエージェント`}
                        data-ag=""
                        data-miss={row.agent ? undefined : ""}
                      >
                        <option value="">未設定</option>
                        {ALL_VALORANT_AGENTS.map((ag) => (
                          <option key={ag} value={ag}>
                            {ag}
                          </option>
                        ))}
                      </select>
                    </td>
                    {STAT_FIELDS.map(({ field, label }) => (
                      <td key={field}>
                        <input
                          value={row[field]}
                          onChange={(e) =>
                            update(row.key, field, e.target.value.replace(/\D/g, ""))
                          }
                          inputMode="numeric"
                          aria-label={`${row.ocrName} の ${label}`}
                          title={
                            row.missing.includes(label)
                              ? "読み取れませんでした。入力してください"
                              : undefined
                          }
                          data-miss={row.missing.includes(label) ? "" : undefined}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 保存 */}
          <div className={s.svb}>
            {duplicated && <p>同じ選手が複数行に設定されています</p>}
            {!duplicated && missingPlayer && <p>選手が未選択の行があります</p>}
            {!duplicated && !missingPlayer && !scoreFilled && <p>ラウンドスコアを入力してください</p>}
            {saved && (
              <p data-ok="">
                <Check aria-hidden />
                マップ{gameNumber}の成績を保存しました
                {savedWhileOngoing && match.status === "completed" &&
                  "。勝敗が決まったので試合を確定し、ブラケットに反映しました"}
              </p>
            )}
            <button
              type="button"
              disabled={!canSave}
              onClick={() => saveMutation.mutate()}
              className="ns-btn ns-btn-sm h-11"
            >
              {saveMutation.isPending && <Loader2 className="animate-spin" aria-hidden />}
              マップ{gameNumber}として保存
            </button>
          </div>
        </>
      )}
    </section>
  );
}
