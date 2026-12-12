import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Chat, useChat } from "@ai-sdk/react";
import { infiniteQueryOptions, useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import type { UIMessage } from "ai";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { v7 } from "uuid";
import * as qaApi from "@/entities/qa";
import type { AskQuestionRequest, RunMetadata, SessionCursor } from "@/shared/api/generated";
import { errorMessage } from "@/shared/lib/file";

function historyOptions(account: string, id: string | null) {
  return infiniteQueryOptions({
    queryKey: ["qa-history", account, id],
    initialPageParam: null as number | null,
    queryFn: ({ pageParam, signal }) =>
      qaApi.requestHistory({ body: { session_id: id!, before_position: pageParam } }, { signal }),
    getNextPageParam: (last) => last.next_before,
  });
}

type QuestionChat = Chat<UIMessage<RunMetadata>>;

export function useQuestions() {
  const [params, setParams] = useSearchParams();
  const sessionId = params.get("session");
  const viewId = useRef(sessionId);
  useLayoutEffect(() => {
    viewId.current = sessionId;
  }, [sessionId]);
  const account = useOutletContext<string>();
  const client = useQueryClient();
  const listKey = ["qa-sessions", account];
  const active = useRef<QuestionChat | null>(null);
  const [liveId, setLiveId] = useState<string | null>(null);
  const [retry, setRetry] = useState<AskQuestionRequest | null>(null);
  const [error, setError] = useState("");
  const [chat, setChat] = useState(() => new Chat<UIMessage<RunMetadata>>({}));
  const { messages } = useChat({ chat });
  const sessions = useInfiniteQuery({
    queryKey: listKey,
    initialPageParam: null as SessionCursor | null,
    queryFn: ({ pageParam, signal }) =>
      qaApi.requestSessions({ body: { before: pageParam } }, { signal }),
    getNextPageParam: (last) => last.next_cursor,
  });
  const history = useInfiniteQuery({
    ...historyOptions(account, sessionId),
    enabled: !!sessionId && !liveId,
    staleTime: 1_000,
    refetchInterval: (query) =>
      query.state.data?.pages[0]?.messages.at(-1)?.metadata.status === "running" ? 1500 : false,
  });
  // OpenAPI 无法表示 SDK 的 tool-${name} 模板字面量。仅在读取服务端 UIMessage 时收窄一次。
  const stored = (history.data?.pages
    .slice()
    .reverse()
    .flatMap((page) => page.messages) ?? []) as UIMessage<RunMetadata>[];
  const pendingId = liveId ?? retry?.run_id;
  const entries =
    pendingId && !stored.some((message) => message.id === pendingId)
      ? [...stored, ...messages]
      : stored;
  const latest = entries.at(-1);
  const running = !!liveId || latest?.metadata?.status === "running";
  const runningId = liveId ?? (latest?.role === "assistant" && running ? latest.id : null);

  const leave = useCallback(() => {
    void active.current?.stop();
    active.current = null;
    setLiveId(null);
    setRetry(null);
    setError("");
  }, []);
  useEffect(() => {
    window.addEventListener("popstate", leave);
    return () => {
      window.removeEventListener("popstate", leave);
      void active.current?.stop();
      active.current = null;
    };
  }, [leave]);

  function selectSession(id: string | null) {
    leave();
    viewId.current = id;
    setParams(id ? { session: id } : {});
  }

  async function ask(question: string) {
    if (active.current || running || !question.trim()) return;
    const body =
      retry?.question === question ? retry : { run_id: v7(), question, session_id: sessionId };
    // 每次提交独立订阅一条 SDK 流。旧请求不能覆盖导航后的页面或新提问。
    let confirmed: string | undefined;
    const submission: QuestionChat = new Chat({
      id: body.run_id,
      transport: qaApi.questionTransport((id) => {
        if (active.current !== submission) return;
        if (body.session_id && body.session_id !== id) throw new Error("会话与请求不匹配");
        confirmed = id;
        if (!body.session_id) setParams({ session: id }, { replace: true });
        void client.invalidateQueries({ queryKey: listKey });
      }),
    });
    active.current = submission;
    setChat(submission);
    setRetry(null);
    setLiveId(body.run_id);
    setError("");
    const user: UIMessage<RunMetadata> = {
      id: "user-" + body.run_id,
      role: "user",
      parts: [{ type: "text", text: question }],
    };
    try {
      await submission.sendMessage(user, { body });
      if (active.current !== submission) return;
      if (!confirmed) throw submission.error ?? new Error("连接已中断，请重试");
      // 无论是正常结束、流中断还是同一 run 重发，都以持久化历史为准，草稿不能成为可播放的引用。
      const options = historyOptions(account, confirmed);
      await client.cancelQueries({ queryKey: options.queryKey });
      const result = await client.fetchInfiniteQuery({ ...options, staleTime: 0, retry: false });
      if (!result.pages[0]?.messages.some((message) => message.id === body.run_id))
        throw new Error("连接已中断，请重试");
    } catch (reason) {
      if (active.current !== submission) return;
      // 未拿到服务端历史时保留幂等标识，重试不会再次执行模型。
      setRetry(body);
      submission.messages = [
        user,
        {
          id: body.run_id,
          role: "assistant",
          parts: [],
          metadata: {
            status: "interrupted",
            error: { code: "QA_INTERRUPTED", message: errorMessage(reason) },
          },
        },
      ];
    } finally {
      if (active.current === submission) {
        active.current = null;
        setLiveId(null);
        void client.invalidateQueries({ queryKey: listKey });
      }
    }
  }

  async function stop() {
    if (!sessionId || !runningId) return;
    try {
      await qaApi.requestStop({ body: { session_id: sessionId, run_id: runningId } });
      await client.invalidateQueries({ queryKey: historyOptions(account, sessionId).queryKey });
    } catch (reason) {
      if (viewId.current === sessionId) setError(errorMessage(reason));
    }
  }
  async function removeSession(id: string) {
    try {
      await qaApi.requestDeleteSession({ body: { session_id: id } });
      if (id === viewId.current) selectSession(null);
      client.removeQueries({ queryKey: historyOptions(account, id).queryKey });
      await client.invalidateQueries({ queryKey: listKey });
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }
  return {
    sessions,
    history,
    sessionId,
    selectSession,
    removeSession,
    initialQuestion: params.get("q")?.trim().slice(0, 500) ?? "",
    entries,
    running,
    ask,
    stop,
    error,
    canStop: !!sessionId && !!runningId,
  };
}
