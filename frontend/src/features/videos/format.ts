import { isHttpClientError } from "@stellarmesh/sdk";

export function sizeLabel(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return bytes >= 1024 ** 3
    ? `${(bytes / 1024 ** 3).toFixed(1)} GB`
    : `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

export function errorMessage(error: unknown) {
  if (isHttpClientError(error)) {
    const data: unknown = error.data;
    if (data && typeof data === "object" && "message" in data && typeof data.message === "string") {
      return data.message;
    }
    if (error.kind === "network") return "暂时无法连接服务，请检查网络后重试。";
  }
  return error instanceof Error ? error.message : "操作失败，请重试。";
}
