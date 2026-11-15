import {
  ArrowUp,
  BookOpenText,
  Check,
  ChevronDown,
  CircleAlert,
  LoaderCircle,
  Play,
  RotateCcw,
  Search,
  Square,
} from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { SegmentHit, ToolCallItem } from "@/shared/api/generated";
import { timestamp } from "@/shared/lib/time";
import { Button } from "@/shared/ui/button";
import { useQuestions, type QuestionEntry } from "../model/use-questions";

function searchCount(result: string | null | undefined): number | null {
  if (result == null) return null;
  try {
    const hits: unknown = JSON.parse(result);
    return Array.isArray(hits) ? hits.length : null;
  } catch {
    return null;
  }
}

function SearchStep({
  item,
  expanded,
  running,
}: {
  item: ToolCallItem;
  expanded: boolean;
  running: boolean;
}) {
  const [manual, setManual] = useState<boolean | null>(null);
  const open = manual ?? expanded;
  const count = useMemo(() => searchCount(item.result_text), [item.result_text]);
  const pending = running && item.status === "running";
  const Icon = pending ? LoaderCircle : item.status === "completed" ? Check : CircleAlert;
  return (
    <div className="my-3 border-l border-border pl-4 text-xs text-muted-foreground">
      <button
        type="button"
        className="flex max-w-full items-center gap-2 hover:text-foreground"
        aria-expanded={open}
        onClick={() => setManual(!open)}
      >
        <Icon
          aria-hidden="true"
          className={pending ? "size-3.5 animate-spin motion-reduce:animate-none" : "size-3.5"}
        />
        {pending
          ? "正在检索馆藏片段"
          : item.status === "completed"
            ? count === null
              ? "检索已完成"
              : `找到 ${count} 个候选片段`
            : "检索未完成"}
        <ChevronDown aria-hidden="true" className={open ? "size-3.5 rotate-180" : "size-3.5"} />
      </button>
      {open && (
        <p className="mt-2 flex items-baseline gap-2 break-all">
          <Search aria-hidden="true" className="size-3 shrink-0 self-center" />
          {typeof item.arguments.query === "string" && item.arguments.query}
        </p>
      )}
    </div>
  );
}

function AnswerTurn({
  turn,
  onPlay,
  retry,
  busy,
}: {
  turn: QuestionEntry;
  onPlay: (hit: SegmentHit) => void;
  retry: (question: string) => void;
  busy: boolean;
}) {
  const question = turn.items.find((item) => item.kind === "user_message")?.text ?? "";
  const running = turn.status === "running";
  const hasAnswer = turn.items.some((item) => item.kind === "agent_message");
  return (
    <article className="space-y-3 border-b border-border py-6 first:pt-2 last:border-0">
      <h3 className="whitespace-pre-wrap break-words font-heading text-lg leading-relaxed">
        {question}
      </h3>
      {/* 最终回答跟在本轮过程之后，即使模型在选择工具前已经输出过草稿。 */}
      {[...turn.items]
        .sort((a, b) => Number(a.kind === "agent_message") - Number(b.kind === "agent_message"))
        .map((item) => {
          if (item.kind === "user_message") return null;
          if (item.kind === "tool_call" && item.name !== "search_segments")
            return <p key={item.id}>{item.name}</p>;
          if (item.kind === "tool_call")
            return (
              <SearchStep
                key={item.id}
                item={item}
                running={running}
                expanded={running && !hasAnswer}
              />
            );
          if (item.kind === "reasoning")
            return (
              <details
                className="my-3 border-l border-border pl-4 text-xs text-muted-foreground"
                key={item.id}
              >
                <summary className="cursor-pointer">
                  {running && item.status === "draft" ? "正在思考" : "模型思考"}
                </summary>
                <p className="mt-2 whitespace-pre-wrap break-words leading-relaxed">{item.text}</p>
              </details>
            );
          if (item.status === "draft" && (!running || !item.text)) return null;
          return (
            <div key={item.id} className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-medium text-primary">
                <BookOpenText aria-hidden="true" className="size-4" />
                {item.status === "draft" ? "正在整理回答" : "馆藏回答"}
              </div>
              {item.status === "completed" && item.paragraphs?.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  现有视频片段不足以回答这个问题。可以换一个画面、展品或讲解细节再问。
                </p>
              )}
              {!item.paragraphs && (
                <p className="whitespace-pre-wrap break-words text-sm leading-7">{item.text}</p>
              )}
              {item.paragraphs?.map((p, i) => (
                <div key={i} className="space-y-2">
                  <p className="whitespace-pre-wrap break-words text-sm leading-7">{p.text}</p>
                  {item.status === "completed" && p.citations.length > 0 && (
                    <ul aria-label="引用片段" className="flex flex-wrap gap-2">
                      {p.citations.map((hit) => (
                        <li key={hit.id} className="min-w-0 max-w-full">
                          <Button
                            variant="outline"
                            size="sm"
                            className="max-w-full gap-2 border-border text-primary"
                            onClick={() => onPlay(hit)}
                          >
                            <Play aria-hidden="true" className="size-3.5" />
                            <span className="truncate">{hit.filename}</span>
                            <span className="shrink-0 tabular-nums">
                              {timestamp(hit.start_ms)} – {timestamp(hit.end_ms)}
                            </span>
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          );
        })}
      {running && turn.items.length === 1 && (
        <output className="text-xs text-muted-foreground">正在准备回答…</output>
      )}
      {turn.status === "stopped" && <p className="text-sm text-muted-foreground">已停止回答</p>}
      {turn.error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
          <span>{turn.error.message}</span>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => retry(question)}>
            <RotateCcw aria-hidden="true" />
            重新提问
          </Button>
        </div>
      )}
    </article>
  );
}

export function QuestionPanel({ onPlay }: { onPlay: (hit: SegmentHit) => void }) {
  const { entries, ask, stop, running } = useQuestions();
  const [question, setQuestion] = useState("");
  const list = useRef<HTMLElement>(null);
  const follow = useRef(true);
  useLayoutEffect(() => {
    if (follow.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [entries]);
  function submit(text: string) {
    follow.current = true;
    setQuestion("");
    void ask(text.trim());
  }
  return (
    <section
      aria-label="馆藏问答"
      className="mx-auto flex min-h-80 max-w-4xl flex-col border border-border bg-background"
    >
      <section
        ref={list}
        aria-label="问答记录"
        onScroll={(event) => {
          const el = event.currentTarget;
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        className="max-h-[58dvh] min-h-52 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-8"
      >
        {entries.length === 0 && (
          <div className="py-6 sm:py-9">
            <BookOpenText aria-hidden="true" className="mb-4 size-6 text-primary" />
            <h2 className="text-xl">向馆藏提问</h2>
            <p className="mt-2 max-w-prose text-sm text-muted-foreground">
              可以直接提问，也可以请助手查找馆藏片段。回答附有引用时，点击即可播放。
            </p>
          </div>
        )}
        {entries.map((turn) => (
          <AnswerTurn key={turn.key} turn={turn} onPlay={onPlay} busy={running} retry={submit} />
        ))}
      </section>
      <form
        className="border-t border-border bg-muted/40 px-5 py-4 sm:px-8"
        onSubmit={(event) => {
          event.preventDefault();
          if (!running && question.trim()) submit(question);
        }}
      >
        <textarea
          aria-label="馆藏问题"
          placeholder="关于馆藏视频，你想了解什么？"
          maxLength={500}
          rows={2}
          className="block w-full resize-y rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">每次独立提问 · 记录仅在本页保留</span>
          {running ? (
            <Button type="button" variant="outline" onClick={stop}>
              <Square aria-hidden="true" />
              停止回答
            </Button>
          ) : (
            <Button type="submit" disabled={!question.trim()}>
              <ArrowUp aria-hidden="true" />
              提问
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}
