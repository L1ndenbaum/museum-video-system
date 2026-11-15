import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Play, Search } from "lucide-react";
import * as videoApi from "@/entities/video";
import type { SegmentHit } from "@/shared/api/generated";
import { errorMessage } from "@/shared/lib/file";
import { Button } from "@/shared/ui/button";
import { Modal, PageHeader, Panel, inputClass } from "@/shared/ui/primitives";

function timestamp(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function captionTime(ms: number) {
  const parts = [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60];
  return (
    parts.map((n) => String(n).padStart(2, "0")).join(":") +
    "." +
    String(ms % 1000).padStart(3, "0")
  );
}

function clipCaptions(hit: SegmentHit) {
  const text = hit.transcript
    .replace(/\s+/g, " ")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  const cue = `${captionTime(hit.start_ms)} --> ${captionTime(hit.end_ms)}\n${text}\n`;
  return "data:text/vtt;charset=utf-8," + encodeURIComponent("WEBVTT\n\n" + (text ? cue : ""));
}

function SearchBox({ query, submit }: { query: string; submit: (query: string) => void }) {
  const [text, setText] = useState(query);
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit(text.trim());
      }}
    >
      <input
        type="search"
        aria-label="片段检索词"
        className={inputClass}
        maxLength={500}
        placeholder="例如：讲解员介绍青铜器的铸造工艺"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <Button type="submit" disabled={!text.trim()}>
        <Search aria-hidden="true" className="size-4" />
        检索
      </Button>
    </form>
  );
}

function ClipPlayer({ hit, close }: { hit: SegmentHit; close: () => void }) {
  const [mediaError, setMediaError] = useState(false);
  const playback = useQuery({
    queryKey: ["playback", hit.id],
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) => videoApi.requestPlayback({ body: { segment_id: hit.id } }, { signal }),
  });
  const ticket = playback.data;
  return (
    <Modal
      open
      title={hit.filename}
      description={`${timestamp(hit.start_ms)} – ${timestamp(hit.end_ms)} · ${hit.category}`}
      onClose={close}
    >
      {playback.isPending && <output>正在读取播放地址…</output>}
      {ticket && (
        <video
          key={playback.dataUpdatedAt}
          src={ticket.url}
          preload="auto"
          controls
          playsInline
          aria-label="片段播放器"
          className="aspect-video w-full bg-black"
          onLoadedMetadata={(e) => {
            e.currentTarget.currentTime = ticket.start_ms / 1000;
          }}
          onError={() => setMediaError(true)}
        >
          <track kind="captions" label="片段转写" srcLang="und" src={clipCaptions(hit)} />
        </video>
      )}
      {(mediaError || playback.isError) && (
        <div role="alert">
          <p>{mediaError ? "视频加载失败，请重新获取播放地址。" : errorMessage(playback.error)}</p>
          <Button
            variant="outline"
            onClick={() => {
              setMediaError(false);
              void playback.refetch();
            }}
          >
            重新加载
          </Button>
        </div>
      )}
      <p className="mt-3 text-sm">{hit.summary}</p>
      {hit.transcript && (
        <blockquote className="mt-3 border-l-2 border-primary-300 pl-3 text-sm">
          {" "}
          {hit.transcript}{" "}
        </blockquote>
      )}
    </Modal>
  );
}

export default function LiveSearch() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q")?.trim() ?? "";
  const [selected, select] = useState<SegmentHit | null>(null);
  const hits = useQuery({
    queryKey: ["segments", query],
    enabled: Boolean(query),
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) =>
      videoApi.requestSegments({ body: { query, limit: 12 } }, { signal, timeout: 30000 }),
  });
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AI Cataloging"
        title="AI 编目工作台"
        description="搜索馆藏影像的画面、标签和讲解内容，打开片段即可定位播放。"
      />
      <Panel title="视频片段检索">
        <SearchBox
          key={query}
          query={query}
          submit={(q) => {
            select(null);
            setParams(q ? { q } : {});
          }}
        />
        {query && hits.isPending && <output className="mt-4 block text-sm">正在检索…</output>}
        {hits.isError && (
          <div role="alert" className="mt-4 text-sm">
            <p>{errorMessage(hits.error)}</p>
            <Button variant="outline" onClick={() => void hits.refetch()}>
              重试检索
            </Button>
          </div>
        )}
        {hits.data && !hits.data.items.length && (
          <p className="mt-4 text-sm">尚无可检索片段，请先在媒资库查看分析进度。</p>
        )}
      </Panel>
      {hits.data && hits.data.items.length > 0 && (
        <Panel title="相关片段" subtitle={`按内容相关度排序 · ${hits.data.items.length} 条`}>
          <ol className="divide-y divide-foreground-950/10">
            {hits.data.items.map((hit) => (
              <li key={hit.id} className="space-y-2 py-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="min-w-0 break-all font-heading">{hit.filename}</h3>
                  <Button size="sm" variant="outline" onClick={() => select(hit)}>
                    <Play className="size-3.5" aria-hidden="true" />
                    {timestamp(hit.start_ms)} – {timestamp(hit.end_ms)}
                  </Button>
                </div>
                <p className="text-sm">{hit.summary}</p>
                {hit.transcript && (
                  <p className="line-clamp-2 text-sm text-foreground-600">
                    讲解 · {hit.transcript}
                  </p>
                )}
                <p className="text-xs text-primary-700">
                  {[hit.category, ...hit.tags].join(" · ")}
                </p>
              </li>
            ))}
          </ol>
        </Panel>
      )}
      {selected && <ClipPlayer key={selected.id} hit={selected} close={() => select(null)} />}
    </div>
  );
}
