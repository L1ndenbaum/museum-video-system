import type { StartMultipartRequest } from "@/shared/api/generated";

export type UploadCheckpoint = {
  request: StartMultipartRequest;
  fingerprint: string;
  videoId?: string;
  canConfirm: boolean;
};

const blockSize = 8 * 1024 * 1024;
function hex(bytes: ArrayBuffer) {
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, "0")).join("");
}

// 对固定大小块分别求摘要，再对摘要序列求摘要。重选文件时校验全部内容，每次只读取一个文件块。
export async function fingerprint(file: File, signal: AbortSignal) {
  const hashes = [];
  for (let offset = 0; offset < file.size; offset += blockSize) {
    signal.throwIfAborted();
    const bytes = await file.slice(offset, offset + blockSize).arrayBuffer();
    hashes.push(hex(await crypto.subtle.digest("SHA-256", bytes)));
  }
  signal.throwIfAborted();
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(hashes.join(""))));
}

export function readCheckpoint(key: string): UploadCheckpoint | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null") as UploadCheckpoint | null;
    if (
      value &&
      typeof value.request?.filename === "string" &&
      typeof value.request.request_id === "string" &&
      typeof value.fingerprint === "string" &&
      typeof value.canConfirm === "boolean"
    )
      return value;
  } catch {
    /* 无历史进度时仍可选择文件，创建会话前会检查能否写入。 */
  }
  return null;
}
