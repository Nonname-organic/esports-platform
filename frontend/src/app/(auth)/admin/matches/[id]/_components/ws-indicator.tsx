import s from "@/components/night/admin.module.css";
import type { WsStatus } from "@/features/matches/hooks/use-match-admin";

const LABEL: Record<WsStatus, string> = {
  connected: "接続中",
  connecting: "接続試行中",
  disconnected: "切断",
};

export function WsIndicator({ status }: { status: WsStatus }) {
  return (
    <span className={s.wsi} data-s={status}>
      <i aria-hidden />WS {LABEL[status]}
    </span>
  );
}
