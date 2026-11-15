import { useEffect, useRef, useState } from "react";
import type { Turn } from "@/shared/api/generated";
import * as qaApi from "@/entities/qa";
import { errorMessage } from "@/shared/lib/file";
import { sessionChangeKey } from "@/shared/lib/session";

export type QuestionEntry = Pick<Turn, "status" | "items" | "error"> & {
  key: string;
};

function endLocalTurn(
  turn: QuestionEntry,
  status: "interrupted" | "stopped",
  error?: QuestionEntry["error"],
): QuestionEntry {
  return {
    ...turn,
    status,
    error,
    items: turn.items.map((item) =>
      item.kind === "tool_call" && item.status === "running"
        ? { ...item, status: "interrupted" }
        : item,
    ),
  };
}

export function useQuestions() {
  const [entries, setEntries] = useState<QuestionEntry[]>([]);
  const nextKey = useRef(0);
  const active = useRef<AbortController | null>(null);

  useEffect(() => {
    const reset = (event: StorageEvent) => {
      if (event.key === sessionChangeKey) {
        active.current?.abort();
        active.current = null;
        setEntries([]);
      }
    };
    window.addEventListener("storage", reset);
    return () => {
      window.removeEventListener("storage", reset);
      active.current?.abort();
      active.current = null;
    };
  }, []);

  async function ask(question: string) {
    if (active.current || !question.trim()) return;
    const controller = new AbortController();
    active.current = controller;
    const key = String(++nextKey.current);
    // 首个服务端用户 Item 到达前也能显示问题，响应失败时仍可重新提问。
    const entry: QuestionEntry = {
      key,
      items: [{ id: key, kind: "user_message", text: question }],
      status: "running",
    };
    setEntries((previous) => [...previous, entry]);

    try {
      for await (const turn of qaApi.requestAnswer(
        { body: { question } },
        { signal: controller.signal },
      )) {
        if (active.current !== controller || controller.signal.aborted) return;
        setEntries((previous) =>
          previous.map((entry) => (entry.key === key ? { ...turn, key } : entry)),
        );
      }
    } catch (error) {
      if (active.current === controller && !controller.signal.aborted)
        setEntries((previous) =>
          previous.map((entry) =>
            entry.key === key
              ? endLocalTurn(entry, "interrupted", {
                  code: "QA_STREAM_INTERRUPTED",
                  message: errorMessage(error),
                })
              : entry,
          ),
        );
    } finally {
      if (active.current === controller) active.current = null;
    }
  }

  function stop() {
    active.current?.abort();
    active.current = null;
    setEntries((previous) =>
      previous.map((turn) => (turn.status === "running" ? endLocalTurn(turn, "stopped") : turn)),
    );
  }

  return { entries, ask, stop, running: entries.at(-1)?.status === "running" };
}
