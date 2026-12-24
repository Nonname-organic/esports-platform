"use client";

import { ScrollText, Loader2 } from "lucide-react";
import { useRules } from "@/features/rules/hooks/use-rules";
import { SimpleMarkdown } from "@/components/simple-markdown";

export function RulesTab({ tournamentId }: { tournamentId: string }) {
  const { data: doc, isLoading } = useRules(tournamentId);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-brand-500" />
      </div>
    );
  }

  const sections = (doc?.sections ?? [])
    .filter((s) => s.body_md.trim().length > 0)
    .sort((a, b) => a.order - b.order);

  if (sections.length === 0) {
    return (
      <div className="ns-empty">
        <ScrollText aria-hidden />
        <b>ルールはまだ公開されていません。</b>
      </div>
    );
  }

  return (
    <div className="max-w-[900px] space-y-4">
      {sections.map((s) => (
        <section key={s.id} className="ns-card px-[30px] py-[26px] max-md:px-5 max-md:py-5">
          <h2 className="mb-3 flex items-center gap-2.5 text-lg font-black tracking-[0.06em] text-white">
            <ScrollText className="h-[18px] w-[18px] text-[color:var(--v2)]" aria-hidden />
            {s.title}
          </h2>
          <SimpleMarkdown source={s.body_md} />
        </section>
      ))}
    </div>
  );
}
