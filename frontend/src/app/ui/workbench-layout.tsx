import { useDialogFocus } from "@/shared/ui/use-dialog-focus";
import { useState } from "react";
import { Outlet } from "react-router-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { useWorkspace } from "@/features/catalog-workspace";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";

export function WorkbenchLayout({ username }: { username?: string }) {
  const focus = useDialogFocus();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { mode, toast, dismissToast } = useWorkspace();
  return (
    <div className="flex min-h-screen bg-muted">
      <a
        href="#workspace-main"
        className="sr-only focus:not-sr-only focus:fixed focus:z-[100] focus:bg-background focus:p-3"
      >
        跳转到页面内容
      </a>
      <div className="sticky top-0 hidden h-screen lg:block">
        <Sidebar username={username} />
      </div>
      <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-inverse/50" />
          <Dialog.Content
            {...focus}
            aria-describedby={undefined}
            className="fixed inset-y-0 left-0 z-50 w-[252px] outline-none"
          >
            <Dialog.Title className="sr-only">工作台导航</Dialog.Title>
            <Dialog.Close
              className="absolute right-2 top-2 z-10 bg-inverse p-1 text-inverse-foreground"
              aria-label="关闭菜单"
            >
              <i className="ri-close-line" aria-hidden="true" />
            </Dialog.Close>
            <Sidebar username={username} onNavigate={() => setMobileOpen(false)} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <div className="min-w-0 flex-1">
        <Topbar username={username} onOpenMenu={() => setMobileOpen(true)} />
        {mode === "demo" && (
          // 横幅吸顶，半透明提示色必须叠在不透明底色上，否则滚动内容会透出来。
          <div className="sticky top-16 z-30 bg-background">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-notice/40 bg-notice/10 px-4 py-2 text-xs text-notice md:px-6">
              <span>
                <strong>演示工作台</strong> · 全部为示例数据，修改仅在本次会话生效，刷新后重置。
              </span>
              <a href="/workbench" className="font-medium underline underline-offset-4">
                退出演示，进入正式工作台
              </a>
            </div>
          </div>
        )}
        <main
          id="workspace-main"
          tabIndex={-1}
          className="min-h-[calc(100vh-120px)] px-4 py-5 outline-none md:px-6 md:py-6"
        >
          <Outlet context={username} />
        </main>
        <footer className="flex flex-wrap justify-between gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground md:px-6">
          <span>藏知 · 典藏知识中台</span>
          {mode === "demo" ? (
            <span>演示操作不上传文件、不调用模型、不写入业务数据库</span>
          ) : (
            <a href="/demo/workbench" className="text-primary underline underline-offset-4">
              查看完整交互演示
            </a>
          )}
        </footer>
      </div>
      {toast && (
        <output className="fixed inset-x-4 bottom-6 z-[80] mx-auto flex w-fit max-w-lg items-center gap-3 border border-border bg-background px-4 py-3 text-sm shadow-lg">
          <i
            aria-hidden="true"
            className={toast.tone === "error" ? "ri-error-warning-line" : "ri-information-line"}
          />
          {toast.message}
          <button aria-label="关闭提示" onClick={dismissToast}>
            <i className="ri-close-line" aria-hidden="true" />
          </button>
        </output>
      )}
    </div>
  );
}
