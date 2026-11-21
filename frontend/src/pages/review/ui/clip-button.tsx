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
      size="xs"
      className="mx-1 my-0.5 h-7 max-w-full gap-1.5 rounded border-primary/35 bg-primary/5 px-2 align-middle text-xs font-normal text-primary hover:border-primary/55 hover:bg-primary/10 hover:text-primary"
      onClick={() => onPlay(hit)}
    >
      <Play aria-hidden="true" className="size-3 fill-current" />
      <span className="truncate font-medium">{hit.filename}</span>
      <span className="shrink-0 font-label text-[11px] tabular-nums opacity-85">
        {timestamp(hit.start_ms)} – {timestamp(hit.end_ms)}
      </span>
    </Button>
  );
}
