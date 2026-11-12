import { useDialogFocus } from "@/shared/ui/use-dialog-focus";
import * as Dialog from "@radix-ui/react-dialog";
import type { TranscriptLine } from "@/features/catalog-workspace";
import TranscriptEditor from "./TranscriptEditor";
import { ghostButton, primaryButton } from "@/shared/ui/primitives";

type TranscriptDrawerProps = {
  open: boolean;
  title: string;
  lines: TranscriptLine[];
  selectedIds: string[];
  activeLineId: string | null;
  correctionCount: number;
  onClose: () => void;
  onToggle: (id: string) => void;
  onSeek: (time: string) => void;
  onUpdateText: (id: string, text: string) => void;
  onApplyCorrection: (line: TranscriptLine) => void;
  onConfirmAll: () => void;
  onClear: () => void;
  onOpenSlice: () => void;
};

export default function TranscriptDrawer({
  open,
  title,
  lines,
  selectedIds,
  activeLineId,
  correctionCount,
  onClose,
  onToggle,
  onSeek,
  onUpdateText,
  onApplyCorrection,
  onConfirmAll,
  onClear,
  onOpenSlice,
}: TranscriptDrawerProps) {
  const focus = useDialogFocus();
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-foreground-950/40" />
        <Dialog.Content
          {...focus}
          aria-describedby={undefined}
          className="fixed inset-y-0 right-0 z-50 flex h-full w-full max-w-xl flex-col border-l border-foreground-950/15 bg-background-50 shadow-2xl"
        >
          <header className="flex items-start justify-between gap-4 border-b border-foreground-950/10 px-4 py-3.5 md:px-5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-label text-[11px] uppercase tracking-[0.22em] text-foreground-400">
                  Transcript
                </p>
                {correctionCount > 0 ? (
                  <span className="whitespace-nowrap rounded border border-accent-300 bg-accent-50 px-1.5 py-0.5 text-[11px] text-accent-900">
                    {correctionCount} 处待确认
                  </span>
                ) : (
                  <span className="whitespace-nowrap rounded border border-primary-200 bg-primary-50 px-1.5 py-0.5 text-[11px] text-primary-700">
                    已校对
                  </span>
                )}
              </div>
              <Dialog.Title className="mt-1.5 truncate font-heading text-[0.95rem] text-foreground-950">
                {title} · 逐字稿
              </Dialog.Title>
              <p className="mt-1 text-[12px] leading-relaxed text-foreground-500">
                逐字稿是摘要、标签与切片的原料。改错别字、核对生僻字都在这里完成。
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭"
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border border-foreground-950/15 bg-background-50 text-foreground-600 transition-colors hover:bg-background-100"
            >
              <i aria-hidden="true" className="ri-close-line text-base leading-none" />
            </button>
          </header>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-foreground-950/10 bg-background-100/60 px-4 py-2 md:px-5">
            <p className="font-label text-[12px] text-foreground-500">
              {lines.length} 段 · 已选{" "}
              <span className="text-foreground-900">{selectedIds.length}</span> 段
            </p>
            <div className="flex items-center gap-2">
              {correctionCount > 0 ? (
                <button
                  type="button"
                  onClick={onConfirmAll}
                  className="cursor-pointer whitespace-nowrap rounded-md border border-accent-300 bg-accent-50 px-2 py-1 text-[12px] text-accent-900 transition-colors hover:bg-accent-100"
                >
                  确认全部修正（{correctionCount}）
                </button>
              ) : null}
              <button
                type="button"
                onClick={onClear}
                disabled={selectedIds.length === 0}
                className="cursor-pointer whitespace-nowrap rounded-md border border-foreground-950/15 bg-background-50 px-2 py-1 text-[12px] text-foreground-600 transition-colors hover:bg-background-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                清空
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto scrollbar-thin">
            <TranscriptEditor
              lines={lines}
              selectedIds={selectedIds}
              activeLineId={activeLineId}
              onToggle={onToggle}
              onSeek={(time) => onSeek(time)}
              onUpdateText={onUpdateText}
              onApplyCorrection={onApplyCorrection}
            />
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-foreground-950/10 px-4 py-3 md:px-5">
            <p className="text-[12px] text-foreground-500">勾选连续几段，即可截取为一条知识切片</p>
            <div className="flex items-center gap-2">
              <button type="button" onClick={onClose} className={ghostButton}>
                收起
              </button>
              <button
                type="button"
                onClick={onOpenSlice}
                disabled={selectedIds.length === 0}
                className={primaryButton}
              >
                <i aria-hidden="true" className="ri-scissors-cut-line text-base leading-none" />
                挂载到知识点
              </button>
            </div>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
