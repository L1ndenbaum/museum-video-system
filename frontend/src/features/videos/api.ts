import type { components } from "@/api/schema";
import { http } from "@/lib/http";

type Schemas = components["schemas"];
export type Video = Schemas["VideoResponse"];
export const requestSystemInfo = http.post<Record<string, never>, Schemas["SystemInfo"]>(
  "/system/info",
);
export const requestCreateUpload = http.post<
  Schemas["CreateUploadRequest"],
  Schemas["CreateUploadResponse"]
>("/uploads/create");
export const requestCompleteUpload = http.post<Schemas["CompleteUploadRequest"], Video>(
  "/uploads/complete",
);
export const requestVideos = http.post<Schemas["ListVideosRequest"], Schemas["ListVideosResponse"]>(
  "/videos/list",
);
