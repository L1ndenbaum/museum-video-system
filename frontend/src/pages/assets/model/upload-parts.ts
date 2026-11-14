import { isHttpClientError } from "@stellarmesh/sdk";
import * as videoApi from "@/entities/video";
import { objectHttp } from "@/shared/api/http";
import type { MultipartSession } from "@/shared/api/generated";

export async function uploadParts(
  file: File,
  session: MultipartSession,
  signal: AbortSignal,
  progress: (percent: number) => void,
) {
  const finished = new Set(session.uploaded_parts);
  const lengths = new Map<number, number>();
  const size = (n: number) => Math.min(session.part_size, file.size - (n - 1) * session.part_size);
  for (const part of finished) lengths.set(part, size(part));
  function update(part: number, loaded: number) {
    lengths.set(part, Math.min(size(part), loaded));
    progress(Math.floor((100 * [...lengths.values()].reduce((a, b) => a + b, 0)) / file.size));
  }

  const workers = new AbortController();
  const stop = () => workers.abort();
  signal.throwIfAborted();
  signal.addEventListener("abort", stop, { once: true });
  let next = 1;
  async function worker() {
    while (next <= session.part_count) {
      workers.signal.throwIfAborted();
      const number = next++;
      if (finished.has(number)) continue;
      const start = (number - 1) * session.part_size;
      const chunk = file.slice(start, start + session.part_size);
      async function send() {
        const ticket = await videoApi.requestSignPart(
          { body: { video_id: session.video_id, part_number: number } },
          { signal: workers.signal, retryable: true, maxRetries: 2 },
        );
        const put = objectHttp.put<Blob, string>(ticket.url);
        await put(chunk, {
          headers: ticket.headers,
          responseType: "text",
          signal: workers.signal,
          // 同一 uploadId 与 partNumber 的重试覆写同一片，SDK 负责瞬时故障的退避。
          retryable: true,
          maxRetries: 2,
          onUploadProgress: ({ loaded }) => update(number, loaded),
        });
      }
      try {
        await send();
      } catch (err) {
        if (!isHttpClientError(err) || err.status !== 403) throw err;
        await send(); // 签名已过期时重新向后端签发一次。
      }
      update(number, chunk.size);
    }
  }
  const tasks = Array.from({ length: Math.min(3, session.part_count) }, worker);
  try {
    await Promise.all(tasks);
  } finally {
    workers.abort();
    await Promise.allSettled(tasks);
    signal.removeEventListener("abort", stop);
  }
}
