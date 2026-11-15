import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { v7 } from "uuid";
import * as qaApi from "@/entities/qa";
import type { SessionHistory, SessionCursor, Turn } from "@/shared/api/generated";
import { errorMessage } from "@/shared/lib/file";

type HistoryData = InfiniteData<SessionHistory, number | null>;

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
  const historyKey = (id: string | null) => ["qa-history", account, id];
  const active = useRef<AbortController | null>(null);
  const [live, setLive] = useState<Turn | null>(null);
  const [error, setError] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [retryId, setRetryId] = useState<string | null>(null);
  const sessions = useInfiniteQuery({
    queryKey: listKey,
    initialPageParam: null as SessionCursor | null,
    queryFn: ({ pageParam, signal }) =>
      qaApi.requestSessions({ body: { before: pageParam } }, { signal }),
    getNextPageParam: (last) => last.next_cursor,
  });
  const history = useInfiniteQuery({
    queryKey: historyKey(sessionId),
    enabled: !!sessionId,
    initialPageParam: null as number | null,
    queryFn: ({ pageParam, signal }) =>
      qaApi.requestHistory(
        { body: { session_id: sessionId!, before_position: pageParam } },
        { signal },
      ),
    getNextPageParam: (last) => last.next_before,
    refetchInterval: (query) =>
      !streaming && query.state.data?.pages[0]?.turns.at(-1)?.status === "running" ? 1500 : false,
  });
  const stored =
    history.data?.pages
      .slice()
      .reverse()
      .flatMap((page) => page.turns) ?? [];
  const visible = live && (live.session_id || null) === sessionId ? live : null;
  const entries = visible ? [...stored.filter((turn) => turn.id !== visible.id), visible] : stored;
  const running = streaming || entries.at(-1)?.status === "running";

  useEffect(() => {
    // 浏览器前进、后退也会切换会话，丢弃旧请求的迟到回调。
    function navigated() {
      active.current?.abort();
      active.current = null;
      setLive(null);
      setRetryId(null);
      setStreaming(false);
      setError("");
    }
    window.addEventListener("popstate", navigated);
    return () => {
      window.removeEventListener("popstate", navigated);
      active.current?.abort();
    };
  }, []);

  function remember(turn: Turn) {
    client.setQueryData<HistoryData>(historyKey(turn.session_id), (old) => {
      const [first, ...rest] = old?.pages ?? [];
      const turns = [...(first?.turns ?? []).filter((t) => t.id !== turn.id), turn];
      return {
        pages: [{ turns, next_before: first?.next_before ?? null }, ...rest],
        pageParams: old?.pageParams ?? [null],
      };
    });
  }

  function selectSession(id: string | null) {
    active.current?.abort();
    active.current = null;
    setStreaming(false);
    setLive(null);
    setRetryId(null);
    setError("");
    if (id) void client.invalidateQueries({ queryKey: historyKey(id) });
    viewId.current = id;
    setParams(id ? { session: id } : {});
  }

  async function ask(question: string) {
    if (active.current || running || !question.trim()) return;
    const id =
      retryId && visible?.items[0]?.kind === "user_message" && visible.items[0].text === question
        ? retryId
        : v7();
    setRetryId(null);
    const controller = new AbortController();
    active.current = controller;
    setStreaming(true);
    setError("");
    let current: Turn = {
      id,
      version: 4,
      session_id: sessionId ?? "",
      status: "running",
      items: [{ id, kind: "user_message", text: question }],
    };
    setLive(current);
    let acknowledged = false;
    try {
      for await (const turn of qaApi.requestAnswer(
        { body: { question, turn_id: id, session_id: sessionId } },
        { signal: controller.signal },
      )) {
        if (controller.signal.aborted) return;
        if (turn.id !== id || (sessionId && sessionId !== turn.session_id))
          throw new Error("问答轮次与请求不匹配");
        current = turn;
        if (!acknowledged && !sessionId) {
          remember(turn);
          setParams({ session: turn.session_id }, { replace: true });
        }
        if (!acknowledged) void client.invalidateQueries({ queryKey: listKey });
        acknowledged = true;
        setLive(turn);
      }
      if (!controller.signal.aborted) {
        remember(current);
        setLive(null);
      }
    } catch (reason) {
      if (!controller.signal.aborted) {
        // 首帧也可能在提交后丢失。用相同的轮次标识重发即可取回原快照。
        if (!acknowledged) setRetryId(id);
        setLive({
          ...current,
          status: "interrupted",
          error: { code: "QA_STREAM_INTERRUPTED", message: errorMessage(reason) },
        });
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        setStreaming(false);
        void client.invalidateQueries({ queryKey: listKey });
      }
    }
  }

  async function stop() {
    const turn = entries.at(-1);
    if (!turn?.session_id || turn.status !== "running") return;
    const controller = active.current;
    try {
      const result = await qaApi.requestStop({
        body: { session_id: turn.session_id, turn_id: turn.id },
      });
      remember(result);
      if (viewId.current !== turn.session_id || active.current !== controller) return;
      active.current?.abort();
      active.current = null;
      setStreaming(false);
      setLive(null);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  async function removeSession(id: string) {
    try {
      await qaApi.requestDeleteSession({ body: { session_id: id } });
      if (id === viewId.current) selectSession(null);
      client.removeQueries({ queryKey: historyKey(id) });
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
    canStop: !!entries.at(-1)?.session_id,
  };
}
