"use client";

import { useId, useRef, useState } from "react";
import { Upload, X, Image as ImageIcon, Loader2 } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import a from "@/components/night/acct.module.css";

interface ImageUploadProps {
  value: string;
  onChange: (url: string) => void;
  purpose: "team_logo" | "team_banner" | "avatar";
  label?: string;
  aspectRatio?: "square" | "banner";
  className?: string;
}

export function ImageUpload({
  value, onChange, purpose, label, aspectRatio = "square", className,
}: ImageUploadProps) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [urlInput, setUrlInput] = useState("");
  const [showUrlInput, setShowUrlInput] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const urlId = useId();

  const handleFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("画像ファイルを選択してください");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("5MB以下の画像を選択してください");
      return;
    }

    setError(null);
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const data = await apiClient.upload<{ url: string; key: string }>(
        `/api/v1/upload/image?purpose=${purpose}`,
        formData,
      );
      onChange(data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "アップロードに失敗しました");
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const handleUrlSubmit = () => {
    if (urlInput.trim()) {
      onChange(urlInput.trim());
      setUrlInput("");
      setShowUrlInput(false);
    }
  };

  return (
    <div className={className ? `ns-fl ${className}` : "ns-fl"}>
      {label && <span className="ns-lb">{label}</span>}

      <div className={a.imu}>
        {/* プレビュー（画像をここへドロップしてもアップロードできる） */}
        <span
          className={a.pv}
          data-wide={aspectRatio === "banner" || undefined}
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
        >
          {uploading ? <Loader2 aria-hidden className="animate-spin" />
            : value ? <img src={value} alt={label ? `${label}のプレビュー` : "プレビュー"} />
            : <ImageIcon aria-hidden />}
        </span>

        <div className={a.r4}>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
              className="ns-btn-line"
              data-small
            >
              <Upload aria-hidden /> {value ? "変更" : "アップロード"}
            </button>
            {value && (
              <button type="button" onClick={() => onChange("")} className="ns-btn-danger" data-small>
                <X aria-hidden /> 外す
              </button>
            )}
          </div>
          <small>JPEG / PNG / WebP / GIF・5MB以下</small>

          {/* URLで指定 */}
          {!showUrlInput ? (
            <button type="button" onClick={() => setShowUrlInput(true)} className={a.lnk2}>
              URLで指定する
            </button>
          ) : (
            <div className="flex w-full items-center gap-2">
              <input
                id={urlId}
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleUrlSubmit())}
                placeholder="https://..."
                aria-label="画像のURL"
                className="ns-inp h-10 min-w-0 flex-1 text-xs"
              />
              <button type="button" onClick={handleUrlSubmit} className="ns-btn-line" data-small>
                設定
              </button>
              <button
                type="button"
                onClick={() => setShowUrlInput(false)}
                aria-label="URLの入力をやめる"
                className="grid h-8 w-8 place-items-center rounded-lg text-[var(--faint)] hover:text-white"
              >
                <X aria-hidden className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* エラー */}
      {error && <p role="alert" className="ns-ferr">{error}</p>}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}
