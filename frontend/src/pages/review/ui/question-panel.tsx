import { useMutation } from "@tanstack/react-query";
import { MessageSquareText, Play } from "lucide-react";
import { useState } from "react";

import * as qaApi from "@/entities/qa";
import type { SegmentHit } from "@/shared/api/generated";
import { errorMessage } from "@/shared/lib/file";
import { timestamp } from "@/shared/lib/time";
import { Button } from "@/shared/ui/button";
import { Panel, inputClass } from "@/shared/ui/primitives";

export function QuestionPanel({ onPlay }: { onPlay: (hit: SegmentHit) => void }) {
  const [question, setQuestion] = useState("");
  const answer = useMutation({
    mutationFn: (submitted: string) =>
      qaApi.requestAnswer({ body: { question: submitted } }, { timeout: 65_000 }),
  });

  return (
    <>
      <Panel title="向馆藏提问">
        <form
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            if (question.trim() && !answer.isPending) answer.mutate(question.trim());
          }}
        >
          <label className="min-w-0 flex-1">
            <span className="sr-only">馆藏问题</span>
            <textarea
              className={inputClass + " min-h-20 resize-y"}
              placeholder="关于你看到的画面或听到的讲解，你想了解什么？"
              rows={2}
              value={question}
              maxLength={500}
              onChange={(event) => setQuestion(event.target.value)}
            />
          </label>
          <Button type="submit" disabled={answer.isPending || !question.trim()}>
            <MessageSquareText className="size-4" aria-hidden="true" />
            提问
          </Button>
        </form>
      </Panel>
      {answer.isPending && <output className="block text-sm">正在检索馆藏并整理回答…</output>}
      {answer.isError && (
        <div role="alert" className="space-y-2 text-sm">
          <p>{errorMessage(answer.error)}</p>
          <Button variant="outline" onClick={() => answer.mutate(answer.variables)}>
            重试提问
          </Button>
        </div>
      )}
      {answer.data && (
        <Panel title="馆藏回答" subtitle={answer.variables}>
          {!answer.data.paragraphs.length && (
            <p className="text-sm">
              现有视频片段不足以回答这个问题。可以换一个画面、展品或讲解细节再问。
            </p>
          )}
          <div className="space-y-5">
            {answer.data.paragraphs.map((paragraph, index) => (
              <div key={index} className="space-y-2">
                <p className="whitespace-pre-wrap break-words text-sm leading-7">
                  {paragraph.text}
                </p>
                <ul aria-label="引用片段" className="flex flex-wrap gap-2">
                  {paragraph.citations.map((hit) => (
                    <li key={hit.id} className="min-w-0 max-w-full">
                      <Button
                        variant="outline"
                        size="sm"
                        className="max-w-full"
                        onClick={() => onPlay(hit)}
                      >
                        <Play className="size-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{hit.filename}</span>
                        <span>
                          {timestamp(hit.start_ms)} – {timestamp(hit.end_ms)}
                        </span>
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </>
  );
}
