"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { participantsApi, type AnswerPatch, type EntryForm } from "../api/participants-api";

export const participantKeys = {
  all: ["participants"] as const,
  form: (tournamentId: string) => [...participantKeys.all, "form", tournamentId] as const,
  list: (tournamentId: string) => [...participantKeys.all, "list", tournamentId] as const,
};

export function useEntryForm(tournamentId: string, enabled = true) {
  return useQuery({
    queryKey: participantKeys.form(tournamentId),
    queryFn: () => participantsApi.form(tournamentId),
    select: (res) => res.data,
    enabled: !!tournamentId && enabled,
  });
}

export function useSaveEntryForm(tournamentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (form: EntryForm & { style?: string }) => participantsApi.saveForm(tournamentId, form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: participantKeys.all });
      qc.invalidateQueries({ queryKey: ["tournaments"] });
    },
  });
}

export function useParticipants(tournamentId: string, enabled = true) {
  return useQuery({
    queryKey: participantKeys.list(tournamentId),
    queryFn: () => participantsApi.list(tournamentId),
    select: (res) => res.data,
    enabled: !!tournamentId && enabled,
  });
}

/** 回答を直したら、一覧・自分の申請・名簿の招待の表示を読み直す。 */
function useRefreshAnswers() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: participantKeys.all });
    qc.invalidateQueries({ queryKey: ["tournaments"] });
    qc.invalidateQueries({ queryKey: ["rosters"] });
  };
}

export function useUpdateTeamAnswers(tournamentId: string) {
  const refresh = useRefreshAnswers();
  return useMutation({
    mutationFn: ({ registrationId, answers }: { registrationId: string; answers: AnswerPatch }) =>
      participantsApi.updateTeamAnswers(tournamentId, registrationId, answers),
    onSuccess: refresh,
  });
}

export function useUpdateMemberAnswers() {
  const refresh = useRefreshAnswers();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ entryId, answers, nameReading }: { entryId: string; answers: AnswerPatch; nameReading?: string }) =>
      participantsApi.updateMemberAnswers(entryId, answers, nameReading),
    onSuccess: () => {
      refresh();
      qc.invalidateQueries({ queryKey: ["players", "me"] });
    },
  });
}
