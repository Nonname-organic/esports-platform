"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Save } from "lucide-react";
import { NightSelect } from "@/components/night/night-select";
import s from "@/components/night/admin.module.css";
import type { MatchGame, MatchTeam } from "@/types/match";

const scoreSchema = z.object({
  team1_score: z.coerce.number().int("整数を入力").min(0, "0以上").max(999),
  team2_score: z.coerce.number().int("整数を入力").min(0, "0以上").max(999),
  map_id: z.string().optional(),
  map_name: z.string().optional(),
  duration_minutes: z.coerce.number().int().min(0).max(180).optional().or(z.literal("")),
});

type ScoreFormValues = z.infer<typeof scoreSchema>;

// ゲーム別マッププール
const GAME_MAPS: Record<string, { id: string; name: string }[]> = {
  VALORANT: [
    { id: "ascent", name: "Ascent" }, { id: "bind", name: "Bind" },
    { id: "haven", name: "Haven" }, { id: "icebox", name: "Icebox" },
    { id: "pearl", name: "Pearl" }, { id: "lotus", name: "Lotus" },
    { id: "fracture", name: "Fracture" }, { id: "breeze", name: "Breeze" },
    { id: "sunset", name: "Sunset" }, { id: "abyss", name: "Abyss" },
    { id: "split", name: "Split" }, { id: "corrode", name: "Corrode" },
    { id: "summit", name: "Summit" },
  ],
  CS2: [
    { id: "mirage", name: "Mirage" }, { id: "inferno", name: "Inferno" },
    { id: "dust2", name: "Dust2" }, { id: "overpass", name: "Overpass" },
    { id: "ancient", name: "Ancient" }, { id: "nuke", name: "Nuke" },
    { id: "vertigo", name: "Vertigo" }, { id: "anubis", name: "Anubis" },
  ],
  LOL: [{ id: "summoners_rift", name: "サモナーズリフト" }],
  APEX: [
    { id: "worlds_edge", name: "ワールズエッジ" },
    { id: "broken_moon", name: "ブロークンムーン" },
    { id: "storm_point", name: "ストームポイント" },
    { id: "kings_canyon", name: "キングスキャニオン" },
    { id: "olympus", name: "オリンパス" },
  ],
  OVERWATCH: [
    { id: "kings_row", name: "キングスロウ" }, { id: "dorado", name: "ドラド" },
    { id: "numbani", name: "ヌンバニ" }, { id: "circuit_royal", name: "サーキットロイヤル" },
    { id: "midtown", name: "ミッドタウン" }, { id: "rialto", name: "リアルト" },
  ],
};

interface ScoreFormProps {
  gameNumber: number;
  team1: MatchTeam | null;
  team2: MatchTeam | null;
  currentGame: MatchGame | undefined;
  game: string;
  isDisabled: boolean;
  onSubmit: (data: {
    gameNumber: number;
    team1_score: number;
    team2_score: number;
    duration_seconds?: number;
  }) => Promise<void>;
}

export function ScoreForm({
  gameNumber,
  team1,
  team2,
  currentGame,
  game,
  isDisabled,
  onSubmit,
}: ScoreFormProps) {
  const maps = GAME_MAPS[game] ?? [];

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ScoreFormValues>({
    resolver: zodResolver(scoreSchema),
    defaultValues: {
      team1_score: currentGame?.team1_score ?? 0,
      team2_score: currentGame?.team2_score ?? 0,
      map_id: currentGame?.map_id ?? "",
      duration_minutes: "",
    },
  });

  const submit = handleSubmit(async (values) => {
    await onSubmit({
      gameNumber,
      team1_score: values.team1_score,
      team2_score: values.team2_score,
      duration_seconds:
        values.duration_minutes !== "" && values.duration_minutes != null
          ? Number(values.duration_minutes) * 60
          : undefined,
    });
    reset({ ...values });
  });

  return (
    <form onSubmit={submit}>
      {/* マップ選択 */}
      <div className={s.fl2}>
        <label htmlFor={`map-${gameNumber}`}>マップ</label>
        <NightSelect id={`map-${gameNumber}`} {...register("map_id")} disabled={isDisabled}>
          <option value="">マップを選択...</option>
          {maps.map((m) => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
        </NightSelect>
        {currentGame?.map_name && <small>現在: {currentGame.map_name}</small>}
      </div>

      {/* スコア入力 */}
      <div className={s.scf}>
        <div>
          <label htmlFor={`s1-${gameNumber}`}>{team1?.name ?? "Team A"}</label>
          <input
            id={`s1-${gameNumber}`}
            type="number"
            {...register("team1_score")}
            min={0}
            disabled={isDisabled}
            aria-invalid={!!errors.team1_score}
            className="ns-inp"
          />
          {errors.team1_score && <p className="ns-ferr">{errors.team1_score.message}</p>}
        </div>

        <span>–</span>

        <div>
          <label htmlFor={`s2-${gameNumber}`}>{team2?.name ?? "Team B"}</label>
          <input
            id={`s2-${gameNumber}`}
            type="number"
            {...register("team2_score")}
            min={0}
            disabled={isDisabled}
            aria-invalid={!!errors.team2_score}
            className="ns-inp"
          />
          {errors.team2_score && <p className="ns-ferr">{errors.team2_score.message}</p>}
        </div>
      </div>

      {/* 試合時間 */}
      <div className={s.fl2}>
        <label htmlFor={`dur-${gameNumber}`}>試合時間（分）</label>
        <input
          id={`dur-${gameNumber}`}
          type="number"
          {...register("duration_minutes")}
          min={0}
          max={180}
          placeholder="例: 45"
          disabled={isDisabled}
          className="ns-inp"
        />
      </div>

      {/* 送信ボタン */}
      <button type="submit" disabled={isDisabled || isSubmitting} className={`ns-btn ${s.gsub}`}>
        <Save aria-hidden />
        {isSubmitting ? "更新中..." : `Game ${gameNumber} スコア更新`}
      </button>
    </form>
  );
}

export { GAME_MAPS };
