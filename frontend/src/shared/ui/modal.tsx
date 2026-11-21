import { X } from "lucide-react";
import { useDialogFocus } from "./use-dialog-focus";
import type { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { cn } from "@/shared/lib/cn";

export function Modal({
  open,
  title,
  description,
  size = "md",
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  description?: string;
  size?: "md" | "lg";
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const focus = useDialogFocus();
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-inverse/45 backdrop-blur-[2px]" />
        <Dialog.Content
          {...focus}
          {...(!description ? { "aria-describedby": undefined } : {})}
          className={cn(
            "fixed bottom-0 left-1/2 z-[60] max-h-[90dvh] w-full -translate-x-1/2 overflow-y-auto rounded-t border border-border bg-background shadow-xl outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded",
            size === "lg" ? "max-w-3xl" : "max-w-lg",
          )}
        >
          <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
            <div className="min-w-0">
              <Dialog.Title className="font-heading text-base text-foreground">
                {title}
              </Dialog.Title>
              {description && (
                <Dialog.Description className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {description}
                </Dialog.Description>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭弹窗"
              className="flex h-8 w-8 shrink-0 items-center justify-center border border-border text-muted-foreground hover:text-primary"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </header>
          <div className="px-5 py-4">{children}</div>
          {footer && (
            <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3.5">
              {footer}
            </footer>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
