"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { labelOf, previousOf, readStack, visit, writeStack } from "@/lib/nav-history";

/** 画面の移動を覚える。ルートの Providers に 1 つだけ置く（useSearchParams のため Suspense の中に置く） */
export function NavTracker() {
  const pathname = usePathname();
  const search = useSearchParams();
  useEffect(() => {
    const q = search.toString();
    writeStack(visit(readStack(), pathname + (q ? `?${q}` : "")));
  }, [pathname, search]);
  return null;
}

/**
 * 来た画面に戻るリンク（「〇〇に戻る」）。履歴に無いとき（URL を直接開いたなど）は fallback に戻し、
 * fallback も無ければ出さない。sessionStorage を読むので、表示はマウントの後。
 */
export function BackLink({ fallback }: { fallback?: string }) {
  const pathname = usePathname();
  const [href, setHref] = useState<string | null>(null);
  useEffect(() => {
    setHref(previousOf(readStack(), pathname) ?? fallback ?? null);
  }, [pathname, fallback]);
  if (!href) return null;
  return (
    <Link href={href} className="mb-3 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-white">
      <ChevronLeft className="h-3.5 w-3.5" /> {labelOf(href)}に戻る
    </Link>
  );
}
