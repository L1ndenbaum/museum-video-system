import {
  AuthRefreshResult,
  createAuthSession,
  flattenEnvelopeResponse,
  http as sdkHttp,
  type HttpRequestOptions,
} from "@stellarmesh/sdk";

import { loginLocation, sessionChangeKey } from "@/shared/lib/session";

let epoch = 0;
window.addEventListener("storage", (event) => {
  if (event.key === sessionChangeKey) epoch++;
});
const auth = createAuthSession({
  // 本页登录、退出后会完整导航；其他标签页切换账号时立即丢弃旧请求结果。
  getSessionEpoch: () => epoch,
  shouldRefresh: (error) =>
    error.status === 401 && window.location.pathname.startsWith("/workbench"),
  refreshSession: async () => AuthRefreshResult.EXPIRED,
  onUnauthorized: () => window.location.replace(loginLocation()),
});

const client = sdkHttp
  .withBaseURL("/api/v1")
  .withAuth(auth, { withCredentials: true })
  .withTimeout(15_000)
  .withResponseTransform(flattenEnvelopeResponse({ isSuccess: (code) => code === "SUCCESS" }))
  .withErrorCodeExtractor((body) => {
    return body && typeof body === "object" && "code" in body && typeof body.code === "string"
      ? body.code
      : undefined;
  });

// AI SDK 需要原始 Response 解析流，仍沿用工作台的登录失效与跨标签页账号切换处理。
export async function streamFetch(input: RequestInfo | URL, init?: RequestInit) {
  const requestedAt = epoch;
  const response = await fetch(input, { ...init, credentials: "include" });
  if (requestedAt !== epoch) throw new Error("登录账号已切换");
  if (response.status === 401) window.location.replace(loginLocation());
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    if (body && typeof body === "object" && "message" in body && typeof body.message === "string")
      throw new Error(body.message);
    throw new Error("暂时无法生成回答，请重试");
  }
  return response;
}

export const http = {
  post<TRequest, TResponse>(url: string) {
    const request = client.post<unknown, TResponse>(url);
    // SDK 接受裸 DTO；项目只在调用侧提供 { body } 结构，不改变 HTTP 请求体。
    return ({ body }: { body: TRequest }, options?: HttpRequestOptions) => request(body, options);
  },
};

// 对象上传使用独立客户端，保留原始 S3 响应，不解包信封也不携带业务认证。
export const objectHttp = sdkHttp.withTimeout(3_600_000);
