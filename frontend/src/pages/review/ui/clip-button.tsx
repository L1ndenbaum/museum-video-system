import { Play } from "lucide-react";
import { timestamp } from "@/shared/lib/time";
import { Button } from "@/shared/ui/button";
import type { PlayableSegment } from "../model/search-results";

export function ClipButton({
  hit,
  onPlay,
}: {
  hit: PlayableSegment;
  onPlay: (hit: PlayableSegment) => void;
}) {
  return (
    <Button
      variant="outline"
      size="sm"
      className="mx-1 max-w-full gap-2 border-border align-middle text-primary"
      onClick={() => onPlay(hit)}
    >
      <Play aria-hidden="true" className="size-3.5" />
      <span className="truncate">{hit.filename}</span>
      <span className="shrink-0 tabular-nums">
        {timestamp(hit.start_ms)} – {timestamp(hit.end_ms)}
      </span>
    </Button>
  );
}
