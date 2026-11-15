import type { AgentItem } from "@/shared/api/generated";
import { searchResults, type PlayableSegment } from "../model/search-results";
import { ClipButton } from "./clip-button";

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
  const sources = new Map<string, PlayableSegment>();
  for (const item of items) {
    if (item.kind === "tool_call") {
      for (const hit of searchResults(item) ?? []) sources.set(String(hit.source), hit);
    }
  }
  const parts = [];
  let start = 0;
  for (const match of text.matchAll(/\[[^[\]\n]*\]\(#source-([1-9][0-9]*)\)/g)) {
    const hit = sources.get(match[1]);
    if (!hit) continue;
    parts.push(text.slice(start, match.index));
    parts.push(<ClipButton key={match.index} hit={hit} onPlay={onPlay} />);
    start = match.index + match[0].length;
  }
  return (
    <p className="whitespace-pre-wrap break-words text-sm leading-7">
      {parts}
      {text.slice(start)}
    </p>
  );
}
