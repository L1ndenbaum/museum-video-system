import type { components } from "@/shared/api/schema";
import { http } from "@/shared/api/http";

type Schemas = components["schemas"];
export type UploadedVideo = Schemas["VideoResponse"];
export const requestSystemInfo = http.post<Record<string, never>, Schemas["SystemInfo"]>(
  "/system/info",
);
export const requestCreateUpload = http.post<
  Schemas["CreateUploadRequest"],
  Schemas["CreateUploadResponse"]
>("/uploads/create");
export const requestCompleteUpload = http.post<Schemas["CompleteUploadRequest"], UploadedVideo>(
  "/uploads/complete",
);
export const requestVideos = http.post<Schemas["ListVideosRequest"], Schemas["ListVideosResponse"]>(
  "/videos/list",
);
