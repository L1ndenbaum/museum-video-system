import { useState, useCallback } from "react";
import type { Video, TranscriptLine } from "@/entities/video";
import type { DemoSeed, Notify, PushActivity, NewVideoInput } from "./contracts";
import { nowLabel } from "@/shared/lib/format";

const defaultCover = "/images/prototype/fallback.svg";
export function useDemoMedia(seed: DemoSeed, notify: Notify, pushActivity: PushActivity) {
  const [videos, setVideos] = useState<Video[]>(seed.videos);
  const [transcripts, setTranscripts] = useState<Record<string, TranscriptLine[]>>(
    seed.transcripts,
  );
  const [summaryConfirmed, setSummaryConfirmed] = useState<Record<string, boolean>>({});
  const addVideo = useCallback(
    (input: NewVideoInput) => {
      const videoId = crypto.randomUUID();
      const video: Video = {
        id: videoId,
        title: input.title,
        cover: defaultCover,
        duration: input.duration,
        status: "transcribing",
        tier: input.tier,
        seriesId: input.seriesId,
        episode: input.episode,
        lecturer: input.lecturer,
        topics: [],
        segments: 0,
        catalogScore: 12,
        owner: input.owner || "宣教部 · 陆知微",
        updatedAt: nowLabel(),
        tags: input.tags,
        sizeMb: Math.round(input.duration * 1.4),
      };
      setVideos((prev) => [video, ...prev]);
      pushActivity("上传了讲座素材", video.title, "ri-upload-cloud-2-line");
      notify("演示素材已添加；未上传文件或调用 AI");
    },
    [notify, pushActivity],
  );

  const updateVideo = useCallback(
    (id: string, patch: Partial<Video>) => {
      setVideos((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...patch, updatedAt: nowLabel() } : item)),
      );
      notify("素材编目信息已更新");
    },
    [notify],
  );

  const deleteVideo = useCallback(
    (id: string) => {
      setVideos((prev) => prev.filter((item) => item.id !== id));
      setTranscripts((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      notify("素材及其切片已删除", "info");
    },
    [notify],
  );

  const updateLineText = useCallback((videoId: string, lineId: string, text: string) => {
    setTranscripts((prev) => ({
      ...prev,
      [videoId]: (prev[videoId] || []).map((line) =>
        line.id === lineId ? { ...line, text, correction: undefined } : line,
      ),
    }));
  }, []);

  const confirmCorrections = useCallback(
    (videoId: string) => {
      setTranscripts((prev) => ({
        ...prev,
        [videoId]: (prev[videoId] || []).map((line) =>
          line.correction
            ? {
                ...line,
                text: line.text.replace(line.correction.from, line.correction.to),
                correction: undefined,
              }
            : line,
        ),
      }));
      setVideos((prev) =>
        prev.map((item) =>
          item.id === videoId
            ? { ...item, catalogScore: Math.min(100, item.catalogScore + 4) }
            : item,
        ),
      );
      notify("生僻字修正已全部应用");
    },
    [notify],
  );

  const confirmSummary = useCallback(
    (videoId: string) => {
      setSummaryConfirmed((prev) => ({ ...prev, [videoId]: true }));
      setVideos((prev) =>
        prev.map((item) =>
          item.id === videoId
            ? {
                ...item,
                catalogScore: Math.min(100, item.catalogScore + 8),
                status: item.status === "pending" ? "reviewing" : item.status,
                updatedAt: nowLabel(),
              }
            : item,
        ),
      );
      const target = videos.find((item) => item.id === videoId);
      pushActivity("确认了 AI 摘要", target?.title ?? videoId, "ri-file-text-line");
      notify("摘要已确认，可用于检索、专题聚合与短视频脚本");
    },
    [notify, pushActivity, videos],
  );

  const setVideoTags = useCallback((videoId: string, tags: string[]) => {
    setVideos((prev) =>
      prev.map((item) => (item.id === videoId ? { ...item, tags, updatedAt: nowLabel() } : item)),
    );
  }, []);

  return {
    videos,
    setVideos,
    transcripts,
    summaryConfirmed,
    addVideo,
    updateVideo,
    deleteVideo,
    updateLineText,
    confirmCorrections,
    confirmSummary,
    setVideoTags,
  };
}
