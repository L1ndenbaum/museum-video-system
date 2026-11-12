import type { AssetTier, VideoStatus } from "../model/types";
import { statusMeta, tierMeta } from "../lib/metadata";
export function StatusPill({ status }: { status: VideoStatus }) {
  const meta = statusMeta[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-2 py-0.5 text-xs ${meta.className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}

export function TierPill({ tier }: { tier: AssetTier }) {
  const meta = tierMeta[tier];
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded border px-1.5 py-0.5 text-xs ${meta.className}`}
    >
      {meta.short}
    </span>
  );
}
