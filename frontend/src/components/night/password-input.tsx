"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * 表示を切り替えるボタンつきのパスワード欄。
 * visible と onVisibleChange を渡すと、ほかの欄（確認用など）と一緒に切り替えられる。
 */
export function PasswordInput({
  className, visible, onVisibleChange, ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  visible?: boolean;
  onVisibleChange?: (visible: boolean) => void;
}) {
  const [own, setOwn] = useState(false);
  const shown = visible ?? own;
  return (
    <div className="ns-inpw">
      <input {...props} type={shown ? "text" : "password"} className={cn("ns-inp", className)} />
      <button
        type="button"
        onClick={() => (onVisibleChange ? onVisibleChange(!shown) : setOwn(!shown))}
        aria-label="パスワードの表示を切り替え"
        aria-pressed={shown}
      >
        {shown ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
      </button>
    </div>
  );
}
