import { useState } from "react";
import type { TranscriptLine } from "@/features/catalog-workspace";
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

  return (
    <ul className="divide-y divide-background-200">
      {lines.map((line) => {
        const isActive = activeLineId === line.id;
        const isSelected = selectedIds.includes(line.id);
        return (
          <li
            key={line.id}
            className={`px-4 py-3 transition-colors md:px-5 ${isActive ? "bg-primary-50/70" : isSelected ? "bg-accent-50/60" : ""}`}
          >
            <div className="flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={isSelected}
                onChange={() => onToggle(line.id)}
                aria-label={`选择 ${line.time} 的这段文字`}
                className="mt-1 h-3.5 w-3.5 shrink-0 cursor-pointer accent-primary-600"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <button
                    type="button"
                    onClick={() => onSeek(line.time)}
                    className="cursor-pointer font-label text-[12px] text-primary-700 transition-colors hover:text-primary-800"
                  >
                    {line.time}
                  </button>
                  <span className="text-[11px] text-foreground-400">{line.speaker}</span>
                  <span className="ml-auto whitespace-nowrap rounded bg-background-100 px-1.5 py-0.5 text-[11px] text-foreground-500">
                    {line.tag}
                  </span>
                </div>

                {editingId === line.id ? (
                  <div className="mt-2">
                    <textarea
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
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
                        className="cursor-pointer whitespace-nowrap rounded-lg border border-foreground-950/15 px-2.5 py-1 text-xs text-foreground-600 transition-colors hover:bg-background-100"
                      >
                        取消
                      </button>
                      <span className="ml-auto font-label text-[11px] text-foreground-400">
                        {draft.length} / 200
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="mt-1.5 text-[0.82rem] leading-relaxed text-foreground-800">
                    {line.text}
                    {line.correction ? (
                      <span className="ml-1 rounded bg-accent-100 px-1 py-0.5 font-label text-[11px] text-accent-900">
                        {line.correction.from}
                      </span>
                    ) : null}
                  </p>
                )}

                {line.correction && editingId !== line.id ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-accent-300 bg-accent-50 px-2.5 py-1.5">
                    <i
                      aria-hidden="true"
                      className="ri-magic-line text-xs leading-none text-accent-700"
                    />
                    <span className="text-[12px] text-accent-900">
                      生僻字热词库建议：
                      <span className="line-through opacity-60">{line.correction.from}</span> →{" "}
                      <strong className="font-medium">{line.correction.to}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => onApplyCorrection(line)}
                      className="ml-auto cursor-pointer whitespace-nowrap rounded border border-accent-400 bg-background-50 px-2 py-0.5 text-[11px] text-accent-900 transition-colors hover:bg-accent-100"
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
                  className={`${iconButton} shrink-0 border-transparent bg-transparent`}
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
