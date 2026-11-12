import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { objectHttp } from "@/shared/api/http";
import * as videoApi from "@/entities/video";
import { sizeLabel } from "@/shared/lib/file";
import type { components } from "@/shared/api/schema";

type VideoContentType = components["schemas"]["CreateUploadRequest"]["content_type"];
const videoTypes: Record<string, VideoContentType> = {
  mp4: "video/mp4",
  mov: "video/quicktime",
  mkv: "video/x-matroska",
  webm: "video/webm",
  avi: "video/x-msvideo",
};

export function useVideoLibrary() {
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [pendingConfirmation, setPendingConfirmation] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const info = useQuery({
    queryKey: ["system"],
    queryFn: () => videoApi.requestSystemInfo({ body: {} }),
  });
  const videos = useQuery({
    queryKey: ["videos", page],
    queryFn: () => videoApi.requestVideos({ body: { limit: 20, offset: page * 20 } }),
  });
  const upload = useMutation({
    mutationFn: async () => {
      if (pendingConfirmation) {
        return videoApi.requestCompleteUpload({ body: { video_id: pendingConfirmation } });
      }
      if (!file) throw new Error("请先选择一个视频文件。");
      const contentType = videoTypes[file.name.split(".").pop()?.toLowerCase() ?? ""];
      if (!contentType) throw new Error("请选择 MP4、MOV、MKV、WebM 或 AVI 视频。");
      if (file.size === 0) throw new Error("不能上传空文件。");
      if (info.data && file.size > info.data.upload_max_bytes) {
        throw new Error(`单个视频不能超过 ${sizeLabel(info.data.upload_max_bytes)}。`);
      }
      setProgress(0);
      const session = await videoApi.requestCreateUpload({
        body: { filename: file.name, content_type: contentType, size_bytes: file.size },
      });
      const requestPut = objectHttp.put<File, void>(session.upload_url);
      await requestPut(file, {
        headers: session.headers,
        onUploadProgress: ({ loaded, total }) =>
          setProgress(Math.round((loaded / (total ?? file.size)) * 100)),
      });
      setPendingConfirmation(session.video_id);
      return videoApi.requestCompleteUpload({ body: { video_id: session.video_id } });
    },
    onSuccess: async () => {
      setPendingConfirmation(null);
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      await queryClient.invalidateQueries({ queryKey: ["videos"] });
    },
  });

  return {
    fileInput,
    file,
    setFile,
    progress,
    setProgress,
    pendingConfirmation,
    page,
    setPage,
    info,
    videos,
    upload,
  };
}
