"use client";

import { useState } from "react";
import { Radio, Loader2, Check, XCircle } from "lucide-react";
import a from "@/components/night/acct.module.css";
import s from "@/components/night/admin.module.css";
import { matchApi } from "@/features/matches/api/match-api";
import { ApiError } from "@/lib/api-client";
import type { MatchDetail } from "@/types/match";

/**
 * この試合を配信対象にする設定。
 *
 * 設定するのは最初の1回だけで、配信の開始・終了にあわせてこの画面を
 * 操作する必要はない。運営の手間を増やさないため、状態の管理はせず
 * 「この試合はここで配信する」という事実だけを持たせている。
 *
 * 設定するとブラケットに「配信」の印が出て、そこから配信へ直接飛べる。
 */
export function StreamSetting({ match }: { match: MatchDetail }) {
  const [url, setUrl] = useState(match.stream_url ?? "");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    setDone(false);
    try {
      await matchApi.setStreamUrl(String(match.id), url.trim());
      setDone(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "保存に失敗しました");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={a.card2}>
      <h2><Radio aria-hidden />配信設定</h2>
      <p className={a.lead2}>ブラケットに印が出て、そこから配信へ飛べます</p>

      <div className={s.st6}>
        <div>
          <label htmlFor="stream-url">配信URL（Twitch / YouTube など）</label>
          <input
            id="stream-url"
            type="url"
            value={url}
            onChange={(e) => { setUrl(e.target.value); setDone(false); }}
            placeholder="https://twitch.tv/your-channel"
            className="ns-inp"
          />
        </div>
        <button type="button" onClick={save} disabled={saving} className="ns-btn">
          {saving && <Loader2 className="animate-spin" aria-hidden />}
          保存
        </button>
      </div>
      <p className={s.note3}>
        最初に1回設定するだけで、配信の開始・終了にあわせた操作は要りません。
        空のまま保存すると配信対象から外れます。
      </p>
      {done && (
        <p className="ns-msg mt-3" data-tone="ok">
          <Check aria-hidden />
          {url.trim() ? "配信試合に設定しました" : "配信設定を解除しました"}
        </p>
      )}
      {error && <p role="alert" className="ns-msg mt-3" data-tone="err"><XCircle aria-hidden />{error}</p>}
    </section>
  );
}
