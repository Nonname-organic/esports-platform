"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, XCircle, CheckCircle2 } from "lucide-react";
import { NightSelect } from "@/components/night/night-select";
import a from "@/components/night/acct.module.css";
import s from "@/components/night/admin.module.css";
import type { MatchDetail, BanPick } from "@/types/match";
import type { useMatchAdmin } from "@/features/matches/hooks/use-match-admin";
import { GAME_MAPS } from "./score-form";
import { TeamMark } from "./team-mark";

const bpSchema = z.object({
  team_id: z.string().min(1, "チームを選択"),
  action: z.enum(["ban", "pick"]),
  map_id: z.string().min(1, "マップを選択"),
});

type BPFormValues = z.infer<typeof bpSchema>;

interface BanPickPanelProps {
  match: MatchDetail;
  game: string;
  registerBanPick: ReturnType<typeof useMatchAdmin>["registerBanPick"];
}

// BO形式別 Ban/Pickシーケンス定義
const BP_SEQUENCE: Record<string, { action: "ban" | "pick"; team: 1 | 2 }[]> = {
  BO3: [
    { action: "ban", team: 1 }, { action: "ban", team: 2 },
    { action: "pick", team: 1 }, { action: "pick", team: 2 },
    { action: "ban", team: 1 }, { action: "ban", team: 2 },
    { action: "pick", team: 1 },  // tiebreaker
  ],
  BO5: [
    { action: "ban", team: 1 }, { action: "ban", team: 2 },
    { action: "pick", team: 1 }, { action: "pick", team: 2 },
    { action: "pick", team: 1 }, { action: "pick", team: 2 },
    { action: "ban", team: 1 }, { action: "ban", team: 2 },
    { action: "pick", team: 1 },  // tiebreaker
  ],
  BO1: [
    { action: "ban", team: 1 }, { action: "ban", team: 2 },
    { action: "ban", team: 1 }, { action: "ban", team: 2 },
    { action: "ban", team: 1 }, { action: "ban", team: 2 },
    { action: "pick", team: 1 }, // remaining
  ],
};

export function BanPickPanel({ match, game, registerBanPick }: BanPickPanelProps) {
  const [isAdding, setIsAdding] = useState(false);
  const maps = GAME_MAPS[game] ?? [];
  const sequence = BP_SEQUENCE[match.format] ?? [];
  const nextOrder = match.ban_picks.length + 1;
  const nextStep = sequence[nextOrder - 1];

  const isDisabled = match.status !== "ongoing";

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<BPFormValues>({
    resolver: zodResolver(bpSchema),
    defaultValues: {
      team_id: nextStep?.team === 1 ? (match.team1?.id ?? "") : (match.team2?.id ?? ""),
      action: nextStep?.action ?? "ban",
      map_id: "",
    },
  });

  const watchedAction = watch("action");

  const submit = handleSubmit(async (values) => {
    await registerBanPick.mutateAsync({
      ...values,
      order: nextOrder,
    });
    reset({
      team_id: "",
      action: "ban",
      map_id: "",
    });
    setIsAdding(false);
  });

  const usedMapIds = new Set(match.ban_picks.map((bp) => bp.map_id));

  return (
    <section className={a.card2}>
      <div className={s.bph}>
        <h2>Ban / Pick</h2>
        {!isDisabled && sequence.length > 0 && nextOrder <= sequence.length && (
          <button type="button" onClick={() => setIsAdding((v) => !v)} className="ns-btn-line" data-small="" aria-expanded={isAdding}>
            {!isAdding && <Plus aria-hidden />}
            {isAdding ? "キャンセル" : "次のステップを登録"}
          </button>
        )}
      </div>

      {/* 登録済みBP一覧 */}
      <div className={s.bpl}>
        {match.ban_picks.length === 0 && !isAdding && (
          <p className={`${s.note3} py-[18px] text-center`} style={{ marginTop: 0 }}>
            Ban/Pickはまだ登録されていません
          </p>
        )}

        {match.ban_picks
          .sort((x, y) => x.order - y.order)
          .map((bp) => (
            <BpRow key={bp.order} bp={bp} team1={match.team1} team2={match.team2} />
          ))}

        {/* 次のステップのプレビュー */}
        {!isAdding && nextOrder <= sequence.length && nextStep && (
          <div className={s.bpr} data-nx="">
            <span className={s.bpo}>{nextOrder}</span>
            <span className={s.bpa} data-a={nextStep.action}>{nextStep.action}</span>
            <TeamLabel team={nextStep.team === 1 ? match.team1 : match.team2} right={nextStep.team === 2} />
            <span className={s.bpu}>未登録</span>
          </div>
        )}
      </div>

      {/* 登録フォーム */}
      {isAdding && !isDisabled && (
        <form onSubmit={submit} className={s.bpf}>
          <p>
            Step {nextOrder} を登録
            {nextStep && (
              <span>
                （推奨: {nextStep.team === 1 ? match.team1?.name : match.team2?.name} が{" "}
                {nextStep.action === "ban" ? "BAN" : "PICK"}）
              </span>
            )}
          </p>

          <div className={s.bpg}>
            {/* チーム */}
            <div>
              <label htmlFor="bp-team">チーム</label>
              <NightSelect id="bp-team" {...register("team_id")}>
                <option value="">選択...</option>
                {match.team1 && <option value={match.team1.id}>{match.team1.name}</option>}
                {match.team2 && <option value={match.team2.id}>{match.team2.name}</option>}
              </NightSelect>
              {errors.team_id && <p className="ns-ferr">{errors.team_id.message}</p>}
            </div>

            {/* アクション */}
            <div>
              <label id="bp-act">アクション</label>
              <div className={s.bat} role="group" aria-labelledby="bp-act">
                {(["ban", "pick"] as const).map((act) => (
                  <button key={act} type="button" data-a={act} aria-pressed={watchedAction === act} onClick={() => setValue("action", act)}>
                    {act}
                  </button>
                ))}
              </div>
            </div>

            {/* マップ */}
            <div>
              <label htmlFor="bp-map">マップ</label>
              <NightSelect id="bp-map" {...register("map_id")}>
                <option value="">選択...</option>
                {maps.map((m) => (
                  <option key={m.id} value={m.id} disabled={usedMapIds.has(m.id)}>
                    {m.name} {usedMapIds.has(m.id) ? "(使用済)" : ""}
                  </option>
                ))}
              </NightSelect>
              {errors.map_id && <p className="ns-ferr">{errors.map_id.message}</p>}
            </div>
          </div>

          <div className={s.fbt}>
            <button type="submit" disabled={isSubmitting} className="ns-btn ns-btn-sm h-11">
              <CheckCircle2 aria-hidden />
              {isSubmitting ? "登録中..." : "登録"}
            </button>
          </div>

          {registerBanPick.isError && (
            <p role="alert" className="ns-msg mt-3" data-tone="err">
              <XCircle aria-hidden />登録に失敗しました
            </p>
          )}
        </form>
      )}
    </section>
  );
}

function BpRow({
  bp,
  team1,
  team2,
}: {
  bp: BanPick;
  team1: MatchDetail["team1"];
  team2: MatchDetail["team2"];
}) {
  const isTeam1 = bp.team_id === team1?.id;

  return (
    <div className={s.bpr} data-a={bp.action}>
      <span className={s.bpo}>{bp.order}</span>
      <span className={s.bpa} data-a={bp.action}>{bp.action}</span>
      <TeamLabel team={isTeam1 ? team1 : team2} right={!isTeam1} />
      <span className={s.bpm}>{bp.map_name}</span>
      <span className={s.bpi} title={bp.map_id}>{bp.map_id}</span>
    </div>
  );
}

function TeamLabel({ team, right }: { team: MatchDetail["team1"] | undefined; right?: boolean }) {
  return (
    <span className={s.bpt}>
      <TeamMark team={team} right={right} size="xs" />
      <span>{team?.name ?? "TBD"}</span>
    </span>
  );
}
