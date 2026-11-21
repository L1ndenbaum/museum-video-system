import { useState, type KeyboardEvent } from "react";
import type { TranscriptLine } from "@/features/catalog-workspace";
import { cn } from "@/shared/lib/cn";
import { iconButton, inputClass, primaryButton } from "@/shared/ui/primitives";

type TranscriptEditorProps = {
  lines: TranscriptLine[];
  selectedIds: string[];
  activeLineId: string | null;
  onToggle: (id: string) => void;
  onSeek: (time: string) => void;
  onUpdateText: (id: string, text: string) => void;
  onApplyCorrection: (line: TranscriptLine) => void;
};

function HighlightedTranscriptText({ text, wrongTerm }: { text: string; wrongTerm?: string }) {
  if (!wrongTerm) return <>{text}</>;
  const index = text.indexOf(wrongTerm);
  if (index === -1) {
    return (
      <>
        {text}
        <span className="ml-1 rounded bg-notice/15 px-1 py-0.5 font-label text-[11px] text-notice">
          {wrongTerm}
        </span>
      </>
    );
  }
  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded bg-notice/15 px-0.5 text-notice underline decoration-notice/60 decoration-wavy underline-offset-4">
        {wrongTerm}
      </mark>
      {text.slice(index + wrongTerm.length)}
    </>
  );
}

export default function TranscriptEditor({
  lines,
  selectedIds,
  activeLineId,
  onToggle,
  onSeek,
  onUpdateText,
  onApplyCorrection,
}: TranscriptEditorProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const startEdit = (line: TranscriptLine) => {
    setEditingId(line.id);
    setDraft(line.text);
  };

  const saveEdit = () => {
    if (editingId && draft.trim()) {
      onUpdateText(editingId, draft.trim());
    }
    setEditingId(null);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Escape") {
      // 仅取消行内编辑，避免事件冒泡到 Radix 抽屉将其整体关闭。
      event.stopPropagation();
      setEditingId(null);
    } else if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      saveEdit();
    }
  };

  return (
    <ul className="divide-y divide-border">
      {lines.map((line) => {
        const isActive = activeLineId === line.id;
        const isSelected = selectedIds.includes(line.id);
        return (
          <li
            key={line.id}
            className={cn(
              "px-4 py-3 transition-colors md:px-5",
              isActive ? "bg-primary/10" : isSelected ? "bg-notice/10" : "hover:bg-muted/40",
            )}
          >
            <div className="flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={isSelected}
                onChange={() => onToggle(line.id)}
                aria-label={`选择 ${line.time} 的这段文字`}
                className="mt-1 h-3.5 w-3.5 shrink-0 cursor-pointer accent-primary"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <button
                    type="button"
                    onClick={() => onSeek(line.time)}
                    title="定位到此时间点"
                    className="inline-flex cursor-pointer items-center gap-1 rounded px-1 py-0.5 -ml-1 font-label text-[12px] text-primary transition-colors hover:bg-primary/10"
                  >
                    <i aria-hidden="true" className="ri-play-mini-fill text-[11px] leading-none" />
                    {line.time}
                  </button>
                  <span className="text-[11px] text-muted-foreground">{line.speaker}</span>
                  <span className="ml-auto whitespace-nowrap rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                    {line.tag}
                  </span>
                </div>

                {editingId === line.id ? (
                  <div className="mt-2">
                    <textarea
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={handleKeyDown}
                      rows={3}
                      maxLength={200}
                      className={`${inputClass} resize-none leading-relaxed`}
                    />
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={saveEdit}
                        className={`${primaryButton} px-2.5 py-1 text-xs`}
                      >
                        保存
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="cursor-pointer whitespace-nowrap rounded border border-border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        取消
                      </button>
                      <span className="ml-auto font-label text-[11px] text-muted-foreground">
                        {draft.length} / 200
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="mt-1.5 text-[0.84rem] leading-relaxed text-foreground">
                    <HighlightedTranscriptText text={line.text} wrongTerm={line.correction?.from} />
                  </p>
                )}

                {line.correction && editingId !== line.id ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2 rounded border border-notice/40 bg-notice/10 px-2.5 py-1.5">
                    <i
                      aria-hidden="true"
                      className="ri-magic-line text-xs leading-none text-notice"
                    />
                    <span className="text-[12px] text-notice">
                      生僻字热词库建议：
                      <span className="line-through opacity-65">{line.correction.from}</span> →{" "}
                      <strong className="font-medium">{line.correction.to}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => onApplyCorrection(line)}
                      className="ml-auto cursor-pointer whitespace-nowrap rounded border border-notice/45 bg-background px-2.5 py-0.5 text-[11px] font-medium text-notice transition-colors hover:border-notice hover:bg-notice/15"
                    >
                      应用
                    </button>
                  </div>
                ) : null}
              </div>

              {editingId !== line.id ? (
                <button
                  type="button"
                  onClick={() => startEdit(line)}
                  aria-label="编辑这段文字"
                  title="编辑文字"
                  className={`${iconButton} shrink-0 border-transparent bg-transparent hover:border-border hover:bg-background`}
                >
                  <i aria-hidden="true" className="ri-edit-2-line text-sm leading-none" />
                </button>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
