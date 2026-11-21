import { useState } from "react";
import { AlertCircle, LoaderCircle, MessageSquare, Trash2 } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Modal } from "@/shared/ui/primitives";
import { cn } from "@/shared/lib/cn";
import { errorMessage } from "@/shared/lib/file";
import type { SessionSummary } from "@/shared/api/generated";
import type { useQuestions } from "../model/use-questions";

type Props = Pick<ReturnType<typeof useQuestions>, "sessions" | "sessionId" | "removeSession"> & {
  open: (id: string) => void;
};

function formatSessionDate(iso: string) {
  return new Date(iso).toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

export function SessionList({ sessions, sessionId, removeSession, open }: Props) {
  const [deleting, setDeleting] = useState<SessionSummary | null>(null);
  const items = sessions.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <nav aria-label="会话历史" className="space-y-1.5">
      {sessions.isPending && (
        <output className="flex items-center gap-1.5 px-2 py-3 text-xs text-muted-foreground">
          <LoaderCircle
            aria-hidden="true"
            className="size-3.5 animate-spin motion-reduce:animate-none"
          />
          正在读取会话…
        </output>
      )}
      {sessions.isError && (
        <div
          role="alert"
          className="rounded border border-primary/35 bg-primary/10 px-2.5 py-2 text-xs text-primary"
        >
          <p className="flex items-start gap-1.5">
            <AlertCircle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            <span>{errorMessage(sessions.error)}</span>
          </p>
          <button
            type="button"
            className="mt-1.5 font-medium underline underline-offset-4"
            onClick={() => void sessions.refetch()}
          >
            重试
          </button>
        </div>
      )}
      {sessions.isSuccess && !items.length && (
        <div className="rounded border border-dashed border-border px-3 py-6 text-center">
          <MessageSquare aria-hidden="true" className="mx-auto size-4 text-muted-foreground/70" />
          <p className="mt-2 text-xs text-muted-foreground">暂无历史会话</p>
        </div>
      )}
      {items.map((item) => {
        const active = item.id === sessionId;
        return (
          <div
            key={item.id}
            className={cn(
              "group relative flex items-start gap-1 rounded border transition-colors",
              active
                ? "border-border border-l-2 border-l-primary bg-muted/80"
                : "border-transparent hover:bg-muted/50",
            )}
          >
            <button
              type="button"
              aria-current={active ? "page" : undefined}
              className="min-w-0 flex-1 px-2.5 py-2 text-left text-[13px] text-foreground"
              onClick={() => open(item.id)}
            >
              <span
                className={cn(
                  "line-clamp-2 break-words leading-snug",
                  active ? "font-medium text-foreground" : "text-foreground/90",
                )}
              >
                {item.title}
              </span>
              <time
                className="mt-1 block font-label text-[11px] text-muted-foreground"
                dateTime={item.last_activity_at}
              >
                {formatSessionDate(item.last_activity_at)}
              </time>
            </button>
            <button
              type="button"
              aria-label={`删除会话 ${item.title}`}
              title="删除会话"
              onClick={() => setDeleting(item)}
              className="mr-1 mt-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted-foreground transition-all hover:bg-primary/10 hover:text-primary md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 focus-visible:opacity-100"
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
            </button>
          </div>
        );
      })}
      {sessions.hasNextPage && (
        <Button
          size="xs"
          variant="ghost"
          className="w-full text-muted-foreground hover:text-foreground"
          disabled={sessions.isFetchingNextPage}
          onClick={() => void sessions.fetchNextPage()}
        >
          {sessions.isFetchingNextPage ? "正在加载…" : "更早的会话"}
        </Button>
      )}
      {deleting && (
        <Modal
          open
          title="删除会话"
          description="删除后该会话中的全部提问与回答将无法恢复。"
          onClose={() => setDeleting(null)}
          footer={
            <>
              <Button variant="outline" onClick={() => setDeleting(null)}>
                取消
              </Button>
              <Button
                onClick={() => {
                  void removeSession(deleting.id);
                  setDeleting(null);
                }}
              >
                删除
              </Button>
            </>
          }
        >
          <p className="rounded border border-border bg-muted px-3.5 py-2.5 text-sm text-foreground">
            删除「{deleting.title}」及其中的全部问答记录？
          </p>
        </Modal>
      )}
    </nav>
  );
}
