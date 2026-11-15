import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import * as videoApi from "@/entities/video";
import { errorMessage } from "@/shared/lib/file";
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
        <blockquote className="mt-3 border-l-2 border-primary/35 pl-3 text-sm">
          {" "}
          {hit.transcript}{" "}
        </blockquote>
      )}
    </Modal>
  );
}

export default function LiveQuestions() {
  const [selected, select] = useState<PlayableSegment | null>(null);
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <h1 className="font-heading text-2xl text-foreground md:text-[1.7rem]">馆藏问答</h1>
      <QuestionPanel onPlay={select} />
      {selected && <ClipPlayer key={selected.id} hit={selected} close={() => select(null)} />}
    </div>
  );
}
