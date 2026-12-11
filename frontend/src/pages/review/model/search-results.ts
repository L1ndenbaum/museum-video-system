import type { ToolUIPart } from "ai";
import type { SegmentHit } from "@/shared/api/generated";

export type PlayableSegment = Pick<
  SegmentHit,
  "id" | "filename" | "start_ms" | "end_ms" | "category" | "summary" | "transcript"
>;

export function searchResults(item: ToolUIPart): (PlayableSegment & { source: number })[] | null {
  if (item.type !== "tool-search_segments" || item.state !== "output-available") return null;
  const hits = item.output;
  if (!Array.isArray(hits)) return null;
  return hits.flatMap((hit) => {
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
      return [];
    return [{ ...hit, id: hit.segment_id }];
  });
}
