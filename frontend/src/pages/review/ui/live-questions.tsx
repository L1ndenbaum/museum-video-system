import { useRef, useState } from "react";
import { AlertCircle, LoaderCircle, RotateCcw } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import * as videoApi from "@/entities/video";
import { errorMessage } from "@/shared/lib/file";
import { formatDuration } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { Modal } from "@/shared/ui/primitives";
import { timestamp } from "@/shared/lib/time";
import type { PlayableSegment } from "../model/search-results";
import { QuestionPanel } from "./question-panel";

function captionTime(ms: number) {
  const parts = [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60];
  return (
    parts.map((n) => String(n).padStart(2, "0")).join(":") +
    "." +
    String(ms % 1000).padStart(3, "0")
  );
}

function clipCaptions(hit: PlayableSegment) {
  const text = hit.transcript
    .replace(/\s+/g, " ")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  const cue = `${captionTime(hit.start_ms)} --> ${captionTime(hit.end_ms)}\n${text}\n`;
  return "data:text/vtt;charset=utf-8," + encodeURIComponent("WEBVTT\n\n" + (text ? cue : ""));
}

function ClipPlayer({ hit, close }: { hit: PlayableSegment; close: () => void }) {
  const [mediaError, setMediaError] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const playback = useQuery({
    queryKey: ["playback", hit.id],
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) => videoApi.requestPlayback({ body: { segment_id: hit.id } }, { signal }),
  });
  const ticket = playback.data;
  const durationSeconds = Math.max(0, Math.round((hit.end_ms - hit.start_ms) / 1000));

  const seekToClipStart = () => {
    const el = videoRef.current;
    if (!el || !ticket) return;
    el.currentTime = ticket.start_ms / 1000;
    void el.play().catch(() => {});
  };

  return (
    <Modal
      open
      size="lg"
      title={hit.filename}
      description={`${timestamp(hit.start_ms)} – ${timestamp(hit.end_ms)} · ${hit.category}`}
      onClose={close}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-border bg-muted/50 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded border border-primary/35 bg-primary/10 px-2 py-0.5 font-label text-[11px] tabular-nums text-primary">
              {timestamp(hit.start_ms)} – {timestamp(hit.end_ms)}
            </span>
            {durationSeconds > 0 && (
              <span className="font-label text-[11px] text-muted-foreground">
                片段时长 {formatDuration(durationSeconds)}
              </span>
            )}
            {hit.category && (
              <span className="rounded border border-border bg-background px-2 py-0.5 text-[11px] text-foreground">
                {hit.category}
              </span>
            )}
          </div>
          {ticket && !mediaError && (
            <button
              type="button"
              onClick={seekToClipStart}
              className="inline-flex cursor-pointer items-center gap-1 font-label text-[11px] text-primary transition-colors hover:text-primary/80"
            >
              <RotateCcw aria-hidden="true" className="size-3" />
              回到片段起点（{timestamp(ticket.start_ms)}）
            </button>
          )}
        </div>

        {playback.isPending && (
          <output className="flex aspect-video w-full items-center justify-center gap-2 rounded border border-border bg-inverse text-xs text-inverse-foreground/80">
            <LoaderCircle
              aria-hidden="true"
              className="size-4 animate-spin motion-reduce:animate-none"
            />
            正在读取播放地址…
          </output>
        )}

        {ticket && (
          <div className="overflow-hidden rounded border border-border bg-inverse">
            <video
              ref={videoRef}
              key={playback.dataUpdatedAt}
              src={ticket.url}
              preload="auto"
              controls
              autoPlay
              playsInline
              aria-label="片段播放器"
              className="aspect-video w-full bg-inverse"
              onLoadedMetadata={(e) => {
                e.currentTarget.currentTime = ticket.start_ms / 1000;
              }}
              onError={() => setMediaError(true)}
            >
              <track kind="captions" label="片段转写" srcLang="und" src={clipCaptions(hit)} />
            </video>
          </div>
        )}

        {(mediaError || playback.isError) && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded border border-primary/35 bg-primary/10 px-3.5 py-2.5 text-xs text-primary"
          >
            <p className="flex items-center gap-1.5">
              <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
              <span>
                {mediaError ? "视频加载失败，请重新获取播放地址。" : errorMessage(playback.error)}
              </span>
            </p>
            <Button
              size="xs"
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

        {hit.summary && (
          <section className="rounded border border-border bg-muted/40 px-3.5 py-3">
            <p className="font-label text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              片段摘要
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-foreground">{hit.summary}</p>
          </section>
        )}

        {hit.transcript && (
          <section>
            <p className="font-label text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              对应转写
            </p>
            <blockquote className="mt-1.5 rounded border border-border/80 border-l-[3px] border-l-primary/50 bg-background px-3.5 py-2.5 text-sm leading-relaxed text-foreground">
              {hit.transcript}
            </blockquote>
          </section>
        )}
      </div>
    </Modal>
  );
}

export default function LiveQuestions() {
  const [selected, select] = useState<PlayableSegment | null>(null);
  return (
    <div>
      <QuestionPanel onPlay={select} />
      {selected && <ClipPlayer key={selected.id} hit={selected} close={() => select(null)} />}
    </div>
  );
}
