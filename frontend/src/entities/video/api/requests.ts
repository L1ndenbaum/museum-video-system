import type {
  CompleteUploadRequest,
  MultipartPartRequest,
  MultipartSession,
  StartMultipartRequest,
  PartTicket,
  ListVideosRequest,
  ListVideosResponse,
  SystemInfo,
  VideoResponse,
} from "@/shared/api/generated";
import { http } from "@/shared/api/http";

export const requestSystemInfo = http.post<Record<string, never>, SystemInfo>("/system/info");
export const requestStartUpload = http.post<StartMultipartRequest, MultipartSession>(
  "/uploads/multipart/start",
);
export const requestSignPart = http.post<MultipartPartRequest, PartTicket>(
  "/uploads/multipart/part",
);
export const requestCompleteUpload = http.post<CompleteUploadRequest, VideoResponse>(
  "/uploads/multipart/complete",
);
export const requestAbortUpload = http.post<CompleteUploadRequest, null>(
  "/uploads/multipart/abort",
);
export const requestVideos = http.post<ListVideosRequest, ListVideosResponse>("/videos/list");
