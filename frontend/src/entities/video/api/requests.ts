import type {
  CompleteUploadRequest,
  CreateUploadRequest,
  CreateUploadResponse,
  ListVideosRequest,
  ListVideosResponse,
  SystemInfo,
  VideoResponse,
} from "@/shared/api/generated";
import { http } from "@/shared/api/http";

export const requestSystemInfo = http.post<Record<string, never>, SystemInfo>("/system/info");
export const requestCreateUpload = http.post<CreateUploadRequest, CreateUploadResponse>(
  "/uploads/create",
);
export const requestCompleteUpload = http.post<CompleteUploadRequest, VideoResponse>(
  "/uploads/complete",
);
export const requestVideos = http.post<ListVideosRequest, ListVideosResponse>("/videos/list");
