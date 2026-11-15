import { useEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isHttpClientError } from "@stellarmesh/sdk";
import * as videoApi from "@/entities/video";
import { sizeLabel } from "@/shared/lib/file";
import type { CreateUploadRequest } from "@/shared/api/generated";
import { fingerprint, readCheckpoint, type UploadCheckpoint } from "./upload-checkpoint";
import { uploadParts } from "./upload-parts";

type VideoContentType = CreateUploadRequest["content_type"];
const videoTypes: Record<string, VideoContentType> = {
  mp4: "video/mp4",
  mov: "video/quicktime",
  mkv: "video/x-matroska",
  webm: "video/webm",
  avi: "video/x-msvideo",
};

export function useVideoLibrary() {
  const username = useOutletContext<string>();
  const key = "museum.multipart.v1." + username;
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [checkpoint, setCheckpoint] = useState(() => readCheckpoint(key));
  const [phase, setPhase] = useState("");
  const [progress, setProgress] = useState(0);
  const [page, setPage] = useState(0);
  useEffect(() => () => controller.current?.abort(), []);
  const info = useQuery({
    queryKey: ["system"],
    queryFn: () => videoApi.requestSystemInfo({ body: {} }),
  });
  const videos = useQuery({
    queryKey: ["videos", page],
    refetchInterval: (query) =>
      info.data?.analysis_enabled &&
      query.state.data?.items.some((v) => ["queued", "running"].includes(v.analysis_status))
        ? 5000
        : false,
    queryFn: () => videoApi.requestVideos({ body: { limit: 20, offset: page * 20 } }),
  });

  function save(value: UploadCheckpoint) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      throw new Error("无法保存上传进度，请允许此站点使用本地存储后重试。");
    }
    setCheckpoint(value);
  }
  function clear() {
    localStorage.removeItem(key);
    setCheckpoint(null);
    setFile(null);
    setProgress(0);
    if (fileInput.current) fileInput.current.value = "";
  }

  const upload = useMutation({
    mutationFn: async () => {
      const control = new AbortController();
      controller.current = control;
      const signal = control.signal;
      try {
        let saved = checkpoint;
        if (!saved?.canConfirm) {
          if (!file) throw new Error("请选择原视频文件继续上传。");
          const contentType = videoTypes[file.name.split(".").pop()?.toLowerCase() ?? ""];
          if (!contentType || !file.size)
            throw new Error("请选择非空的 MP4、MOV、MKV、WebM 或 AVI 文件。");
          if (info.data && file.size > info.data.upload_max_bytes)
            throw new Error(`单个视频不能超过 ${sizeLabel(info.data.upload_max_bytes)}。`);
          if (
            saved &&
            (file.name !== saved.request.filename || file.size !== saved.request.size_bytes)
          )
            throw new Error("文件与未完成的任务不一致，请重新选择原文件。");
          setPhase("正在校验本地文件…");
          const digest = await fingerprint(file, signal);
          if (saved && saved.fingerprint !== digest)
            throw new Error("文件内容已变化，请选择原文件，或放弃旧任务后重新上传。");
          if (!saved) {
            saved = {
              request: {
                request_id: crypto.randomUUID(),
                filename: file.name,
                content_type: contentType,
                size_bytes: file.size,
              },
              fingerprint: digest,
              canConfirm: false,
            };
            save(saved);
          }
        }
        const state = await videoApi.requestStartUpload({ body: saved.request }, { signal });
        signal.throwIfAborted();
        if (state.status === "uploaded") return;
        const complete = state.uploaded_parts.length === state.part_count;
        saved = { ...saved, videoId: state.video_id, canConfirm: complete };
        save(saved);
        if (!complete) {
          if (!file) throw new Error("请选择原视频文件以补传缺少的分片。");
          setPhase("正在上传分片");
          await uploadParts(file, state, signal, setProgress);
          signal.throwIfAborted();
          save({ ...saved, canConfirm: true });
        }
        setProgress(100);
        setPhase("正在合并并校验入库…");
        await videoApi.requestCompleteUpload({ body: { video_id: state.video_id } }, { signal });
      } catch (err) {
        if (signal.aborted) throw new Error("上传已暂停，继续时将核对已收到的分片。");
        throw err;
      } finally {
        controller.current = null;
      }
    },
    onSuccess: async () => {
      clear();
      await queryClient.invalidateQueries({ queryKey: ["videos"] });
    },
  });
  const discard = useMutation({
    mutationFn: async () => {
      if (!checkpoint) return;
      try {
        // 创建响应丢失时，用同一个幂等键找回会话再中止。
        const id =
          checkpoint.videoId ??
          (await videoApi.requestStartUpload({ body: checkpoint.request })).video_id;
        await videoApi.requestAbortUpload({ body: { video_id: id } });
      } catch (err) {
        if (
          !isHttpClientError(err) ||
          !["VIDEO_NOT_FOUND", "UPLOAD_EXPIRED", "UPLOAD_ABORTED", "UPLOAD_GONE"].includes(
            String(err.apiCode),
          )
        )
          throw err;
      }
    },
    onSuccess: async () => {
      clear();
      upload.reset();
      await queryClient.invalidateQueries({ queryKey: ["videos"] });
    },
  });
  return {
    fileInput,
    file,
    setFile,
    progress,
    setProgress,
    checkpoint,
    phase,
    pause: () => controller.current?.abort(),
    discard,
    page,
    setPage,
    info,
    videos,
    upload,
  };
}
