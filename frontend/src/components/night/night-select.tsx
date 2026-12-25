import { forwardRef } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** 矢印つきの select（ns-selw）。register(...) をそのまま渡せるよう ref を select へ通す */
export const NightSelect = forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement> & { wrapClassName?: string }
>(function NightSelect({ wrapClassName, children, ...props }, ref) {
  return (
    <div className={cn("ns-selw", wrapClassName)}>
      <select ref={ref} {...props}>{children}</select>
      <ChevronDown aria-hidden />
    </div>
  );
});
