import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Modal } from "@/shared/ui/primitives";
import { errorMessage } from "@/shared/lib/file";
import type { SessionSummary } from "@/shared/api/generated";
import type { useQuestions } from "../model/use-questions";

type Props = Pick<ReturnType<typeof useQuestions>, "sessions" | "sessionId" | "removeSession"> & {
  open: (id: string) => void;
};
export function SessionList({ sessions, sessionId, removeSession, open }: Props) {
  const [deleting, setDeleting] = useState<SessionSummary | null>(null);
  const items = sessions.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <nav aria-label="会话历史" className="space-y-2">
      {sessions.isPending && (
        <output className="text-xs text-muted-foreground">正在读取会话…</output>
      )}
      {sessions.isError && (
        <p role="alert" className="text-sm">
          {errorMessage(sessions.error)}{" "}
          <button onClick={() => void sessions.refetch()}>重试</button>
        </p>
      )}
      {sessions.isSuccess && !items.length && (
        <p className="text-xs text-muted-foreground">暂无历史会话</p>
      )}
      {items.map((item) => (
        <div key={item.id} className="flex items-center gap-1">
          <button
            type="button"
            aria-current={item.id === sessionId ? "page" : undefined}
            className="min-w-0 flex-1 rounded px-2 py-2 text-left text-sm hover:bg-muted aria-[current=page]:bg-muted aria-[current=page]:font-medium"
            onClick={() => open(item.id)}
          >
            <span className="line-clamp-2 break-words">{item.title}</span>
            <time
              className="mt-1 block text-xs text-muted-foreground"
              dateTime={item.last_activity_at}
            >
              {new Date(item.last_activity_at).toLocaleDateString()}
            </time>
          </button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`删除会话 ${item.title}`}
            onClick={() => setDeleting(item)}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      ))}
      {sessions.hasNextPage && (
        <Button
          size="sm"
          variant="ghost"
          disabled={sessions.isFetchingNextPage}
          onClick={() => void sessions.fetchNextPage()}
        >
          更早的会话
        </Button>
      )}
      {deleting && (
        <Modal
          open
          title="删除会话"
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
          <p className="text-sm">删除「{deleting.title}」及其中的全部问答记录？</p>
        </Modal>
      )}
    </nav>
  );
}
