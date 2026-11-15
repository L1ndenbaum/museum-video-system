import { Play } from "lucide-react";
import type { AgentItem, SegmentHit } from "@/shared/api/generated";
import { timestamp } from "@/shared/lib/time";
import { Button } from "@/shared/ui/button";

export type PlayableSegment = Pick<
  SegmentHit,
  "id" | "filename" | "start_ms" | "end_ms" | "category" | "summary" | "transcript"
>;

function sourcesFrom(items: AgentItem[]) {
  const sources = new Map<string, PlayableSegment>();
  for (const item of items) {
    if (
      item.kind !== "tool_call" ||
      item.name !== "search_segments" ||
      item.status !== "completed" ||
      !item.result_text
    )
      continue;
    let hits: unknown;
    try {
      hits = JSON.parse(item.result_text);
    } catch {
      continue;
    }
    if (!Array.isArray(hits)) continue;
    for (const hit of hits) {
      if (
        !hit ||
        !Number.isSafeInteger(hit.source) ||
        hit.source < 1 ||
        typeof hit.segment_id !== "string" ||
        typeof hit.filename !== "string" ||
        !Number.isSafeInteger(hit.start_ms) ||
        !Number.isSafeInteger(hit.end_ms) ||
        typeof hit.category !== "string" ||
        typeof hit.summary !== "string" ||
        typeof hit.transcript !== "string"
      )
        continue;
      sources.set(String(hit.source), { ...hit, id: hit.segment_id });
    }
  }
  return sources;
}

export function CitedAnswer({
  text,
  items,
  onPlay,
}: {
  text: string;
  items: AgentItem[];
  onPlay: (clip: PlayableSegment) => void;
}) {
  // 只把本轮真实命中的内部引用渲染为按钮，其他正文按文本显示。
  const sources = sourcesFrom(items);
  const parts = [];
  let start = 0;
  for (const match of text.matchAll(/\[[^[\]\n]*\]\(#source-([1-9][0-9]*)\)/g)) {
    const hit = sources.get(match[1]);
    if (!hit) continue;
    parts.push(text.slice(start, match.index));
    parts.push(
      <Button
        key={match.index}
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
      </Button>,
    );
    start = match.index + match[0].length;
  }
  return (
    <p className="whitespace-pre-wrap break-words text-sm leading-7">
      {parts}
      {text.slice(start)}
    </p>
  );
}
