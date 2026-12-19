import type { LinkStatus } from "@/lib/referral";

export function StatusBadge({ status }: { status: LinkStatus }) {
  return <span className={`status-badge ${status}`}>{status}</span>;
}
