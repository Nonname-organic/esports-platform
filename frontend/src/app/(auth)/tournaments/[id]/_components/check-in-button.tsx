"use client";

import { useEffect, useState } from "react";
import { Check, Clock, Loader2, LogIn } from "lucide-react";
import { apiClient, ApiError } from "@/lib/api-client";
import { useAuthStore } from "@/store/auth-store";
import { formatDateShort, formatTime, isSameDayJST } from "@/lib/utils";
import s from "./detail.module.css";

interface CheckInWindow {
  state: "open" | "before" | "after";
  start_at: string | null;
  end_at: string | null;
}

interface CheckInState {
  registered: boolean;
  approved?: boolean;
  checked_in?: boolean;
  window?: CheckInWindow;
}

/**
 * "8/30 13:00 〜 13:05" 形式。終了が同日なら時刻のみに省略する。
 *
 * 同日判定も整形も日本時間で行う。閲覧者のタイムゾーンで判定すると、
 * 日本時間では同日に収まるチェックイン枠が別日として出てしまう。
 */
function fmtWindow(start: string | null, end: string | null): string {
  if (start && end) {
    const tail = isSameDayJST(start, end) ? formatTime(end) : formatDateShort(end);
    return `${formatDateShort(start)} 〜 ${tail}`;
  }
  if (start) return `${formatDateShort(start)} から`;
  if (end) return `${formatDateShort(end)} まで`;
  return "";
}

export function CheckInButton({ tournamentId }: { tournamentId: string }) {
  const { isAuthenticated, _hasHydrated } = useAuthStore();
  const [state, setState] = useState<CheckInState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!_hasHydrated || !isAuthenticated) return;
    apiClient
      .get<{ data: CheckInState }>(`/api/v1/tournaments/${tournamentId}/check-in/me`)
      .then((r) => setState(r.data))
      .catch(() => setState(null));
  }, [_hasHydrated, isAuthenticated, tournamentId]);

  // 未ログイン・未登録は非表示（公開ページなのでログインを強制しない）。
  // 承認前（抽選の当落が出る前）も表示しない — チェックインは当選チームの操作
  if (!_hasHydrated || !isAuthenticated) return null;
  if (!state || !state.registered || state.approved !== true) return null;

  const win = state.window;
  const windowLabel = win ? fmtWindow(win.start_at, win.end_at) : "";

  // チェックイン済みは時間帯に関係なく完了表示を維持する
  if (state.checked_in) {
    return (
      <div className={`ns-card ${s.card}`}>
        <p className={s.done}>
          <Check aria-hidden />
          チェックイン済み
        </p>
      </div>
    );
  }

  // 受付前: ボタンは出さず、いつ可能になるかだけ案内する
  if (win?.state === "before") {
    return (
      <div className={`ns-card ${s.card}`}>
        <h3>
          <Clock aria-hidden />
          チェックイン
        </h3>
        <p className={s.ck}>
          チェックイン可能時間: <b>{windowLabel}</b>
        </p>
        <p className={s.ck2}>時間になるとここにチェックインボタンが表示されます</p>
      </div>
    );
  }

  // 受付終了: 未チェックインのチームには終了した旨を表示する
  if (win?.state === "after") {
    return (
      <div className={`ns-card ${s.card} border-[rgba(255,122,138,0.3)]`}>
        <h3>
          <Clock aria-hidden className="!text-[color:var(--rose)]" />
          チェックイン受付終了
        </h3>
        <p className={s.ck}>
          受付時間（{windowLabel}）を過ぎました。参加希望の場合は主催者に連絡してください
        </p>
      </div>
    );
  }

  const handleCheckIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await apiClient.post(`/api/v1/tournaments/${tournamentId}/check-in`);
      setState((prev) => (prev ? { ...prev, checked_in: true } : prev));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "チェックインに失敗しました");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`ns-card ${s.card} ${s.entry}`}>
      <h3>
        <LogIn aria-hidden />
        チェックイン受付中
      </h3>
      {windowLabel ? (
        <p className={s.ck}>
          受付時間: <b>{windowLabel}</b>
        </p>
      ) : (
        <p className={s.ck}>この大会への参加にはチェックインが必要です</p>
      )}
      <button type="button" onClick={handleCheckIn} disabled={loading} className={`ns-btn ${s.cta}`}>
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        チェックインする
      </button>
      {error && <p role="alert" className={s.err}>{error}</p>}
    </div>
  );
}
