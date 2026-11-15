import {
  PanelLeft,
  Plus,
  ArrowUp,
  BookOpenText,
  Check,
  ChevronDown,
  CircleAlert,
  LoaderCircle,
  RotateCcw,
  Search,
  Square,
} from "lucide-react";
import {
  lazy,
  Suspense,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { Modal } from "@/shared/ui/primitives";
import { errorMessage } from "@/shared/lib/file";
import { SessionList } from "./session-list";
import type { ToolCallItem, Turn } from "@/shared/api/generated";
import { Button } from "@/shared/ui/button";
import { searchResults, type PlayableSegment } from "../model/search-results";
import { useQuestions } from "../model/use-questions";
import { ClipButton } from "./clip-button";

const Markdown = lazy(() => import("./message-markdown"));

function MessageMarkdown(props: ComponentProps<typeof Markdown>) {
  return (
    <Suspense fallback={<p className="whitespace-pre-wrap break-words">{props.text}</p>}>
      <Markdown {...props} />
    </Suspense>
  );
}

function SearchStep({
  item,
  onPlay,
  expanded,
  running,
}: {
  item: ToolCallItem;
  onPlay: (hit: PlayableSegment) => void;
  expanded: boolean;
  running: boolean;
}) {
  const [manual, setManual] = useState<boolean | null>(null);
  const open = manual ?? expanded;
  const hits = useMemo(() => searchResults(item), [item]);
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
            ? hits === null
              ? "检索已完成"
              : `找到 ${hits.length} 个候选片段`
            : "检索未完成"}
        <ChevronDown aria-hidden="true" className={open ? "size-3.5 rotate-180" : "size-3.5"} />
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          <p className="mt-2 flex items-baseline gap-2 break-all">
            <Search aria-hidden="true" className="size-3 shrink-0 self-center" />
            {typeof item.arguments.query === "string" && item.arguments.query}
          </p>
          {hits && hits.length > 0 && (
            <ol aria-label="候选片段" className="space-y-2">
              {hits.map((hit) => (
                <li key={hit.source}>
                  <ClipButton hit={hit} onPlay={onPlay} />
                  {hit.summary && <p className="mt-1 line-clamp-2">{hit.summary}</p>}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}

function ModelReasoning({ text, streaming }: { text: string; streaming: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="my-3 border-l border-border pl-4 text-xs text-muted-foreground"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer">{streaming ? "正在思考" : "模型思考"}</summary>
      {open && (
        <div className="mt-2 leading-relaxed">
          <MessageMarkdown text={text} streaming={streaming} />
        </div>
      )}
    </details>
  );
}

function AnswerTurn({
  turn,
  onPlay,
  retry,
  busy,
}: {
  turn: Turn;
  onPlay: (hit: PlayableSegment) => void;
  retry: (question: string) => void;
  busy: boolean;
}) {
  const question = turn.items.find((item) => item.kind === "user_message")?.text ?? "";
  const running = turn.status === "running";
  const hasAnswer = turn.items.some((item) => item.kind === "agent_message");
  return (
    <article className="space-y-3 border-b border-border py-6 first:pt-2 last:border-0">
      <div
        aria-label="我的提问"
        className="ml-auto w-fit max-w-[88%] whitespace-pre-wrap break-words rounded-2xl rounded-br-sm bg-muted px-4 py-2.5 text-sm leading-relaxed"
      >
        {question}
      </div>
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
                onPlay={onPlay}
                running={running}
                expanded={running && !hasAnswer}
              />
            );
          if (item.kind === "reasoning")
            return (
              <ModelReasoning
                key={item.id}
                text={item.text}
                streaming={running && item.status === "draft"}
              />
            );
          if (item.status === "draft" && (!running || !item.text)) return null;
          return (
            <div key={item.id} className="min-w-0 max-w-prose space-y-4 text-sm leading-7">
              <div className="flex items-center gap-2 text-xs font-medium text-primary">
                <BookOpenText aria-hidden="true" className="size-4" />
                {item.status === "draft" ? "正在整理回答" : "馆藏回答"}
              </div>
              {item.status === "draft" ? (
                <MessageMarkdown text={item.text} streaming />
              ) : item.text ? (
                <MessageMarkdown text={item.text} playback={{ items: turn.items, onPlay }} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  现有视频片段不足以回答这个问题。可以换一个画面、展品或讲解细节再问。
                </p>
              )}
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

function QuestionComposer({
  initialQuestion,
  running,
  submit,
  stop,
  disabled,
  canStop,
}: {
  initialQuestion: string;
  running: boolean;
  submit: (question: string) => void;
  stop: () => void;
  disabled: boolean;
  canStop: boolean;
}) {
  const [question, setQuestion] = useState(initialQuestion);
  return (
    <form
      className="border-t border-border bg-muted/40 px-3 py-3 sm:px-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (running || disabled || !question.trim()) return;
        submit(question.trim());
        setQuestion("");
      }}
    >
      <textarea
        aria-label="馆藏问题"
        enterKeyHint="send"
        placeholder="关于馆藏视频，你想了解什么？"
        maxLength={500}
        rows={2}
        className="block w-full resize-y rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground"
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.shiftKey) return;
          // 部分输入法确认候选词时仅通过 keyCode 229 标记组合输入。
          if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
          event.preventDefault();
          if (!event.repeat) event.currentTarget.form?.requestSubmit();
        }}
      />
      <div className="mt-2 flex justify-end">
        {running ? (
          <Button type="button" variant="outline" disabled={!canStop} onClick={stop}>
            <Square aria-hidden="true" />
            停止回答
          </Button>
        ) : (
          <Button type="submit" disabled={disabled || !question.trim()}>
            <ArrowUp aria-hidden="true" />
            提问
          </Button>
        )}
      </div>
    </form>
  );
}

export function QuestionPanel({ onPlay }: { onPlay: (hit: PlayableSegment) => void }) {
  const state = useQuestions();
  const { entries, ask, stop, running, history, sessionId, initialQuestion } = state;
  const [showHistory, setShowHistory] = useState(true);
  const [mobileHistory, setMobileHistory] = useState(false);
  const listContent = (
    <SessionList
      sessions={state.sessions}
      sessionId={sessionId}
      removeSession={state.removeSession}
      open={(id) => {
        state.selectSession(id);
        setMobileHistory(false);
      }}
    />
  );
  const list = useRef<HTMLElement>(null);
  const follow = useRef(true);
  useLayoutEffect(() => {
    if (follow.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [entries]);
  function submit(text: string) {
    follow.current = true;
    void ask(text);
  }
  return (
    <div>
      <header className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl text-foreground">馆藏问答</h1>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="hidden md:inline-flex"
            aria-expanded={showHistory}
            onClick={() => setShowHistory(!showHistory)}
          >
            <PanelLeft aria-hidden="true" />
            会话历史
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="md:hidden"
            onClick={() => setMobileHistory(true)}
          >
            <PanelLeft aria-hidden="true" />
            会话历史
          </Button>
          <Button size="sm" onClick={() => state.selectSession(null)}>
            <Plus aria-hidden="true" />
            新会话
          </Button>
        </div>
      </header>
      {mobileHistory && (
        <Modal open title="会话历史" onClose={() => setMobileHistory(false)}>
          {listContent}
        </Modal>
      )}
      {state.error && (
        <p role="alert" className="py-2 text-sm">
          {state.error}
        </p>
      )}
      <div className="flex items-start gap-3">
        {showHistory && (
          <aside className="sticky top-20 hidden max-h-[75dvh] w-52 shrink-0 overflow-y-auto rounded border border-border bg-background p-3 md:block">
            <h2 className="mb-3 text-sm font-medium">会话历史</h2>
            {listContent}
          </aside>
        )}
        <section
          aria-label="馆藏问答"
          className="flex min-h-80 min-w-0 flex-1 flex-col rounded border border-border bg-background"
        >
          <section
            ref={list}
            aria-label="问答记录"
            onScroll={(event) => {
              const el = event.currentTarget;
              follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
            }}
            className="h-[max(20rem,calc(100dvh-18rem))] min-h-52 overflow-y-auto overscroll-contain px-3 py-4 sm:px-4"
          >
            {sessionId && history.isPending && !entries.length && (
              <output>正在读取问答记录…</output>
            )}
            {sessionId && history.isError && (
              <p role="alert">
                {errorMessage(history.error)}{" "}
                <button onClick={() => void history.refetch()}>重试</button>
              </p>
            )}
            {history.hasNextPage && (
              <Button
                size="sm"
                variant="ghost"
                disabled={history.isFetchingNextPage}
                onClick={() => {
                  follow.current = false;
                  void history.fetchNextPage();
                }}
              >
                查看更早的提问
              </Button>
            )}
            {entries.length === 0 && (!sessionId || history.isSuccess) && (
              <div className="py-6 sm:py-9">
                <BookOpenText aria-hidden="true" className="mb-4 size-6 text-primary" />
                <h2 className="text-xl">向馆藏提问</h2>
                <p className="mt-2 max-w-prose text-sm text-muted-foreground">
                  可以直接提问，也可以请助手查找馆藏片段。回答附有引用时，点击即可播放。
                </p>
              </div>
            )}
            {entries.map((turn) => (
              <AnswerTurn key={turn.id} turn={turn} onPlay={onPlay} busy={running} retry={submit} />
            ))}
          </section>
          <QuestionComposer
            key={sessionId ?? initialQuestion}
            initialQuestion={initialQuestion}
            running={running}
            submit={submit}
            stop={stop}
            disabled={!!sessionId && !history.data && !entries.length}
            canStop={state.canStop}
          />
        </section>
      </div>
    </div>
  );
}
