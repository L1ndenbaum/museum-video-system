import { useEffect, useRef, useState } from "react";
import * as qaApi from "@/entities/qa";
import { errorMessage } from "@/shared/lib/file";
import { sessionChangeKey } from "@/shared/lib/session";

type Entry = qaApi.QuestionTurn & { key: string };

export function useQuestions() {
  const [entries, setEntries] = useState<Entry[]>([]);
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
    const entry: Entry = { key, question, items: [], status: "running" };
    setEntries((previous) => [...previous, entry]);

    function update(patch: Partial<qaApi.QuestionTurn>) {
      setEntries((previous) =>
        previous.map((turn) => (turn.key === key ? { ...turn, ...patch } : turn)),
      );
    }

    try {
      for await (const turn of qaApi.requestAnswer(
        { body: { question } },
        { signal: controller.signal },
      )) {
        if (active.current !== controller || controller.signal.aborted) return;
        update(turn);
      }
    } catch (error) {
      if (active.current === controller && !controller.signal.aborted)
        update({ status: "interrupted", error: errorMessage(error) });
    } finally {
      if (active.current === controller) active.current = null;
    }
  }

  function stop() {
    active.current?.abort();
    active.current = null;
    setEntries((previous) =>
      previous.map((turn) => (turn.status === "running" ? { ...turn, status: "stopped" } : turn)),
    );
  }

  return { entries, ask, stop, running: entries.at(-1)?.status === "running" };
}
