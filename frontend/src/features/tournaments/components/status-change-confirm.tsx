"use client";

import type { ReactNode } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import type { RegistrationInfo } from "@/features/tournaments/api/tournament-api";
import type { TournamentDetail, TournamentStatus } from "@/types/tournament";

/** 受付終了（＝当落確定）と、その巻き戻しに対する確認ダイアログ。 */
export function StatusChangeConfirm({
  target, tournament, registrations, busy, onConfirm, onCancel, backLabel,
}: {
  target: TournamentStatus | null;
  tournament: TournamentDetail;
  registrations: RegistrationInfo[];
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  /** 受付終了から戻すときの、戻し先のステータス名 */
  backLabel?: string;
}) {
  if (!target) return null;

  const mode = tournament.approval_mode ?? "manual";
  const pending = registrations.filter((r) => r.status === "pending").length;
  const approved = registrations.filter((r) => r.status === "approved").length;
  const slots = Math.max(tournament.max_teams - approved, 0);

  // 受付終了へ進む場合
  if (target === "registration_closed") {
    const notes: ReactNode[] = [];
    let description: ReactNode;

    if (mode === "lottery") {
      description = (
        <>
          受付を終了すると<span className="font-bold text-white">抽選が実行され、参加チームが自動で決まります</span>。
          この操作で当落が確定します。
        </>
      );
      notes.push(<>申請中の <span className="font-bold text-white">{pending}</span> チームから、
        残り <span className="font-bold text-white">{slots}</span> 枠を無作為に選びます</>);
      notes.push("落選したチームは補欠になります（辞退が出たら繰り上げ承認できます）");
      notes.push("受付中に戻すことはできますが、一度確定した当落は取り消されません");
    } else if (mode === "auto") {
      description = <>受付を終了すると、新しい参加申請を受け付けなくなります。</>;
      notes.push("先着順のため、既に申請済みのチームの当落は決定済みです");
      notes.push("受付中に戻せば、再び申請を受け付けられます");
    } else {
      description = <>受付を終了すると、新しい参加申請を受け付けなくなります。</>;
      if (pending > 0) {
        notes.push(<>審査中の <span className="font-bold text-white">{pending}</span> チームは
          そのまま残ります。参加チームを確定するには個別に承認してください</>);
      }
      notes.push("受付中に戻せば、再び申請を受け付けられます");
    }

    return (
      <ConfirmDialog
        open
        title="参加受付を終了しますか？"
        description={description}
        notes={notes}
        confirmLabel={mode === "lottery" ? "抽選して受付終了" : "受付を終了する"}
        busy={busy}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );
  }

  // 受付終了から巻き戻す場合
  return (
    <ConfirmDialog
      open
      title="受付終了を取り消しますか？"
      description={<>ステータスを「{backLabel ?? target}」に戻します。</>}
      notes={[
        <>確定済みの当落（承認済み {approved} チーム）はそのまま維持されます</>,
        "受付中に戻した場合、新たな申請を受け付けられます",
        mode === "lottery"
          ? "再度受付終了にすると、新しく申請されたチームだけを対象に抽選します"
          : "既に決定済みのチームが取り消されることはありません",
      ]}
      confirmLabel="ステータスを戻す"
      busy={busy}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
