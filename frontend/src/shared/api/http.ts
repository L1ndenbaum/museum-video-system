import {
  flattenEnvelopeResponse,
  http as sdkHttp,
  type HttpRequestOptions,
} from "@stellarmesh/sdk";

const client = sdkHttp
  .withBaseURL("/api/v1")
  .withTimeout(15_000)
  .withResponseTransform(flattenEnvelopeResponse({ isSuccess: (code) => code === "SUCCESS" }))
  .withErrorCodeExtractor((body) => {
    return body && typeof body === "object" && "code" in body && typeof body.code === "string"
      ? body.code
      : undefined;
  });

export const http = {
  post<TRequest, TResponse>(url: string) {
    const request = client.post<unknown, TResponse>(url);
    // SDK 接受裸 DTO；项目只在调用侧提供 { body } 结构，不改变 HTTP 请求体。
    return ({ body }: { body: TRequest }, options?: HttpRequestOptions) => request(body, options);
  },
};

// 对象上传使用独立客户端，保留原始 S3 响应，不解包信封也不携带业务认证。
export const objectHttp = sdkHttp.withTimeout(3_600_000);
