import { cjk } from "@streamdown/cjk";
import { createContext, useContext, useMemo, type ComponentProps } from "react";
import { Streamdown, defaultRehypePlugins, type Components, type ExtraProps } from "streamdown";
import type { AgentItem } from "@/shared/api/generated";
import { searchResults, type PlayableSegment } from "../model/search-results";
import { ClipButton } from "./clip-button";

type Citations = {
  sources: Map<string, PlayableSegment>;
  onPlay: (clip: PlayableSegment) => void;
};

const CitationContext = createContext<Citations | null>(null);
const plugins = { cjk };
const rehypePlugins = [defaultRehypePlugins.sanitize];

function MessageLink({ href, children }: ComponentProps<"a"> & ExtraProps) {
  const citations = useContext(CitationContext);
  const match = /^#source-([1-9]\d*)$/.exec(href ?? "");
  const clip = match && citations?.sources.get(match[1]);
  return clip && citations ? <ClipButton hit={clip} onPlay={citations.onPlay} /> : <>{children}</>;
}

// 原始 HTML 按文字处理；链接只在本轮已确认的检索结果中解析，图片只显示替代文本。
const components = {
  a: MessageLink,
  strong: "strong",
  img: ({ alt }) => <>{alt}</>,
} satisfies Components;

type Props = {
  text: string;
  streaming?: boolean;
  playback?: { items: AgentItem[]; onPlay: Citations["onPlay"] };
};

export default function MessageMarkdown({ text, streaming = false, playback }: Props) {
  const { items, onPlay } = playback ?? {};
  const citations = useMemo(() => {
    if (!items || !onPlay) return null;
    const sources = new Map<string, PlayableSegment>();
    for (const item of items) {
      if (item.kind === "tool_call") {
        for (const hit of searchResults(item) ?? []) sources.set(String(hit.source), hit);
      }
    }
    return { sources, onPlay };
  }, [items, onPlay]);
  return (
    <CitationContext.Provider value={citations}>
      <Streamdown
        mode={streaming ? "streaming" : "static"}
        isAnimating={streaming}
        plugins={plugins}
        components={components}
        rehypePlugins={rehypePlugins}
        controls={false}
        className="min-w-0 break-words"
      >
        {text}
      </Streamdown>
    </CitationContext.Provider>
  );
}
