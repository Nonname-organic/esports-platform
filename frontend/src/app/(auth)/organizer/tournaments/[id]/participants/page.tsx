"use client";

import { use } from "react";
import { ParticipantsView } from "@/features/participants/components/participants-view";

/** 運営用の参加者一覧（主催者・registrations・lineups のスタッフ。権限はサーバーが判定する）。 */
export default function ParticipantsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <ParticipantsView id={id} />;
}
