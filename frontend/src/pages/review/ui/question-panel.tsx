import {
  AlertCircle,
  ArrowUp,
  BookOpenText,
  Check,
  ChevronDown,
  CircleAlert,
  LoaderCircle,
  PanelLeft,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  lazy,
  Suspense,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { useDialogFocus } from "@/shared/ui/use-dialog-focus";
import { cn } from "@/shared/lib/cn";
import { errorMessage } from "@/shared/lib/file";
import { formatDuration } from "@/shared/lib/format";
import { isStaticToolUIPart, type ToolUIPart, type UIMessage } from "ai";
import type { RunMetadata } from "@/shared/api/generated";
import { Button } from "@/shared/ui/button";
import { searchResults, type PlayableSegment } from "../model/search-results";
import { useQuestions } from "../model/use-questions";
import { ClipButton } from "./clip-button";
import { SessionList } from "./session-list";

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
  item: ToolUIPart;
  onPlay: (hit: PlayableSegment) => void;
  expanded: boolean;
  running: boolean;
}) {
  const [manual, setManual] = useState<boolean | null>(null);
  const open = manual ?? expanded;
  const hits = useMemo(() => searchResults(item), [item]);
  const pending = running && (item.state === "input-available" || item.state === "input-streaming");
  const completed = item.state === "output-available";
  const Icon = pending ? LoaderCircle : completed ? Check : CircleAlert;
  const queryText =
    item.input &&
    typeof item.input === "object" &&
    "query" in item.input &&
    typeof item.input.query === "string"
      ? item.input.query
      : "";

  return (
    <div className="my-3 rounded border border-border bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground">
      <button
        type="button"
        className="flex w-full items-center gap-2 text-left transition-colors hover:text-foreground"
        aria-expanded={open}
        onClick={() => setManual(!open)}
      >
        <span
          className={cn(
            "flex h-5 w-5 shrink-0 items-center justify-center rounded",
            pending
              ? "bg-notice/15 text-notice"
              : completed
                ? "bg-primary/10 text-primary"
                : "bg-muted text-muted-foreground",
          )}
        >
          <Icon
            aria-hidden="true"
            className={pending ? "size-3 animate-spin motion-reduce:animate-none" : "size-3"}
          />
        </span>
        <span className="font-medium text-foreground/90">
          {pending
            ? "正在检索馆藏片段"
            : completed
              ? hits === null
                ? "检索已完成"
                : `找到 ${hits.length} 个候选片段`
              : "检索未完成"}
        </span>
        {queryText && !open && (
          <span className="hidden min-w-0 flex-1 truncate text-muted-foreground sm:inline">
            · {queryText}
          </span>
        )}
        <ChevronDown
          aria-hidden="true"
          className={cn("ml-auto size-3.5 shrink-0 transition-transform", open && "rotate-180")}
        />
      </button>
      {open && (
        <div className="mt-2.5 space-y-2.5 border-t border-border/70 pt-2.5">
          {queryText && (
            <p className="flex items-baseline gap-2 break-all text-muted-foreground">
              <Search aria-hidden="true" className="size-3 shrink-0 self-center text-primary" />
              <span>{queryText}</span>
            </p>
          )}
          {hits && hits.length > 0 && (
            <ol aria-label="候选片段" className="space-y-2">
              {hits.map((hit) => {
                const durationSec = Math.max(0, Math.round((hit.end_ms - hit.start_ms) / 1000));
                return (
                  <li
                    key={hit.source}
                    className="rounded border border-border/80 bg-background px-3 py-2"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="-ml-1">
                        <ClipButton hit={hit} onPlay={onPlay} />
                      </span>
                      {hit.category && (
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                          {hit.category}
                        </span>
                      )}
                      {durationSec > 0 && (
                        <span className="font-label text-[11px] text-muted-foreground">
                          {formatDuration(durationSec)}
                        </span>
                      )}
                    </div>
                    {hit.summary && (
                      <p className="mt-1 line-clamp-2 leading-relaxed text-muted-foreground">
                        {hit.summary}
                      </p>
                    )}
                  </li>
                );
              })}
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
      className="my-3 rounded border border-border/80 bg-muted/30 px-3.5 py-2 text-xs text-muted-foreground"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-muted-foreground transition-colors hover:text-foreground">
        <Sparkles aria-hidden="true" className="size-3.5 text-notice" />
        <span>{streaming ? "正在思考" : "模型思考"}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn("ml-auto size-3.5 transition-transform", open && "rotate-180")}
        />
      </summary>
      {open && (
        <div className="mt-2 border-t border-border/70 pt-2 leading-relaxed">
          <MessageMarkdown text={text} streaming={streaming} />
        </div>
      )}
    </details>
  );
}

function Answer({
  prompt,
  reply,
  onPlay,
  retry,
  busy,
}: {
  prompt: UIMessage<RunMetadata>;
  reply?: UIMessage<RunMetadata>;
  onPlay: (hit: PlayableSegment) => void;
  retry: (question: string) => void;
  busy: boolean;
}) {
  const question = prompt.parts.find((part) => part.type === "text")?.text ?? "";
  const status = reply?.metadata?.status ?? "running";
  const running = status === "running";
  const error = reply?.metadata?.error;
  const parts = reply?.parts ?? [];
  const tools = parts.filter(isStaticToolUIPart);
  // SDK 会保留被拒绝的回答和工具前的文本，只有最后一步的正文可以作为草稿。
  const text = parts.reduce((body, part) => {
    if (
      part.type === "step-start" ||
      part.type === "data-model-response-rejected" ||
      isStaticToolUIPart(part)
    )
      return "";
    return part.type === "text" ? body + part.text : body;
  }, "");
  return (
    <article className="space-y-3 border-b border-border py-6 first:pt-2 last:border-0">
      <div
        aria-label="我的提问"
        className="ml-auto w-fit max-w-[88%] whitespace-pre-wrap break-words rounded border border-border/80 bg-muted/80 px-4 py-2.5 text-sm leading-relaxed text-foreground"
      >
        {question}
      </div>
      {parts.map((part, index) => {
        if (isStaticToolUIPart(part) && part.type === "tool-search_segments")
          return (
            <SearchStep
              key={part.toolCallId}
              item={part}
              onPlay={onPlay}
              running={running}
              expanded={running && !text}
            />
          );
        if (part.type === "reasoning")
          return (
            <ModelReasoning
              key={index}
              text={part.text}
              streaming={running && part.state === "streaming"}
            />
          );
        return null;
      })}
      {(status === "completed" || !!text) && (
        <div className="min-w-0 max-w-prose space-y-3 text-sm leading-7">
          <div className="flex items-center gap-2 text-xs font-medium text-primary">
            <span className="flex h-5 w-5 items-center justify-center rounded bg-primary/10 text-primary">
              <BookOpenText aria-hidden="true" className="size-3.5" />
            </span>
            {running
              ? "正在整理回答"
              : status === "completed"
                ? "馆藏回答"
                : "未完成的回答（未经校验）"}
          </div>
          {text ? (
            <MessageMarkdown
              text={text}
              streaming={running}
              playback={status === "completed" ? { tools, onPlay } : undefined}
            />
          ) : (
            <p className="rounded border border-dashed border-border bg-muted/30 px-3.5 py-2.5 text-sm text-muted-foreground">
              现有视频片段不足以回答这个问题。可以换一个画面、展品或讲解细节再问。
            </p>
          )}
        </div>
      )}
      {running &&
        !text &&
        !parts.some((part) => part.type === "reasoning" && part.state === "streaming") && (
          <output className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <LoaderCircle
              aria-hidden="true"
              className="size-3.5 animate-spin text-primary motion-reduce:animate-none"
            />
            正在准备回答…
          </output>
        )}
      {status === "stopped" && (
        <p className="inline-flex items-center gap-1.5 rounded bg-muted px-2.5 py-1 text-xs text-muted-foreground">
          已停止回答
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded border border-primary/35 bg-primary/10 px-3.5 py-2.5 text-sm text-primary"
        >
          <span className="flex items-center gap-1.5">
            <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
            {error.message}
          </span>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => retry(question)}>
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
      <div className="rounded border border-border bg-background transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
        <textarea
          aria-label="馆藏问题"
          enterKeyHint="send"
          placeholder="关于馆藏视频，你想了解什么？"
          maxLength={500}
          rows={2}
          className="block w-full resize-none bg-transparent px-3.5 pt-2.5 pb-1 text-sm text-foreground outline-none placeholder:text-muted-foreground"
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
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
          <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
            <span className="hidden sm:inline">Enter 发送 · Shift+Enter 换行</span>
            <span className="font-label tabular-nums">{question.length} / 500</span>
          </div>
          {running ? (
            <Button type="button" size="sm" variant="outline" disabled={!canStop} onClick={stop}>
              <Square aria-hidden="true" className="size-3.5" />
              停止回答
            </Button>
          ) : (
            <Button type="submit" size="sm" disabled={disabled || !question.trim()}>
              <ArrowUp aria-hidden="true" className="size-4" />
              提问
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}

export function QuestionPanel({ onPlay }: { onPlay: (hit: PlayableSegment) => void }) {
  const state = useQuestions();
  const focus = useDialogFocus();
  const { entries, ask, stop, running, history, sessionId, initialQuestion } = state;
  const [showHistory, setShowHistory] = useState(true);
  const [mobileHistory, setMobileHistory] = useState(false);

  const sessionCount = state.sessions.data?.pages.reduce((sum, page) => sum + page.items.length, 0);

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
    <div className="space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="h-2 w-2 shrink-0 bg-primary" />
            <p className="font-label text-xs uppercase tracking-[0.3em] text-muted-foreground">
              Collection QA
            </p>
          </div>
          <h1 className="mt-1.5 font-heading text-2xl text-foreground md:text-[1.7rem]">
            馆藏问答
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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

      <Dialog.Root open={mobileHistory} onOpenChange={setMobileHistory}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-inverse/45 backdrop-blur-[1px]" />
          <Dialog.Content
            {...focus}
            aria-describedby={undefined}
            className="fixed inset-y-0 right-0 z-50 flex h-full w-full max-w-xs flex-col border-l border-border bg-background shadow-2xl outline-none"
          >
            <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3.5">
              <Dialog.Title className="font-heading text-base text-foreground">
                会话历史
              </Dialog.Title>
              <button
                type="button"
                aria-label="关闭会话历史"
                onClick={() => setMobileHistory(false)}
                className="flex h-8 w-8 items-center justify-center rounded border border-border text-muted-foreground hover:text-primary"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </header>
            <div className="flex-1 overflow-y-auto p-3 scrollbar-thin">{listContent}</div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {state.error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded border border-primary/35 bg-primary/10 px-4 py-2.5 text-sm text-primary"
        >
          <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
          <span>{state.error}</span>
        </div>
      )}

      <div className="flex items-start gap-4">
        {showHistory && (
          <aside className="sticky top-20 hidden max-h-[calc(100dvh-10rem)] w-60 shrink-0 flex-col overflow-hidden rounded border border-border bg-background md:flex">
            <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
              <h2 className="font-heading text-sm text-foreground">会话历史</h2>
              {sessionCount !== undefined && (
                <span className="font-label text-[11px] text-muted-foreground">
                  {sessionCount} 条
                </span>
              )}
            </div>
            <div className="flex-1 overflow-y-auto p-2.5 scrollbar-thin">{listContent}</div>
          </aside>
        )}

        <section
          aria-label="馆藏问答"
          className="flex min-h-80 min-w-0 flex-1 flex-col overflow-hidden rounded border border-border bg-background"
        >
          <section
            ref={list}
            aria-label="问答记录"
            onScroll={(event) => {
              const el = event.currentTarget;
              follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
            }}
            className="h-[max(20rem,calc(100dvh-18rem))] min-h-56 overflow-y-auto overscroll-contain px-4 py-4 scrollbar-thin sm:px-6"
          >
            {sessionId && history.isPending && !entries.length && (
              <output className="flex items-center justify-center gap-2 py-12 text-xs text-muted-foreground">
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin motion-reduce:animate-none"
                />
                正在读取问答记录…
              </output>
            )}
            {sessionId && history.isError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-primary/35 bg-primary/10 px-3.5 py-2.5 text-sm text-primary"
              >
                <span className="flex items-center gap-1.5">
                  <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
                  {errorMessage(history.error)}
                </span>
                <Button size="xs" variant="outline" onClick={() => void history.refetch()}>
                  重试
                </Button>
              </div>
            )}
            {history.hasNextPage && (
              <div className="mb-3 flex justify-center">
                <Button
                  size="xs"
                  variant="outline"
                  disabled={history.isFetchingNextPage}
                  onClick={() => {
                    follow.current = false;
                    void history.fetchNextPage();
                  }}
                >
                  {history.isFetchingNextPage ? "正在读取…" : "查看更早的提问"}
                </Button>
              </div>
            )}
            {entries.length === 0 && (!sessionId || history.isSuccess) && (
              <div className="mx-auto flex max-w-md flex-col items-center justify-center py-12 text-center sm:py-16">
                <span className="flex h-11 w-11 items-center justify-center rounded border border-border bg-muted text-primary">
                  <BookOpenText aria-hidden="true" className="size-5" />
                </span>
                <h2 className="mt-4 font-heading text-lg text-foreground">向馆藏提问</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  可以直接提问，也可以请助手查找馆藏片段。回答附有引用时，点击即可在弹窗中定位播放。
                </p>
              </div>
            )}
            {entries.map(
              (message, index) =>
                message.role === "user" && (
                  <Answer
                    key={message.id}
                    prompt={message}
                    reply={entries[index + 1]}
                    onPlay={onPlay}
                    busy={running}
                    retry={submit}
                  />
                ),
            )}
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
