import { useMutation } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import * as accountApi from "@/entities/account";
import { leaveAccountPage } from "@/shared/lib/session";
import { errorMessage } from "@/shared/lib/file";
import { ghostButton } from "@/shared/ui/primitives";

export function Logout({ placement = "topbar" }: { placement?: "topbar" | "sidebar" }) {
  const inSidebar = placement === "sidebar";
  const logout = useMutation({
    mutationFn: () => accountApi.requestLogout({ body: {} }),
    onSuccess: () => leaveAccountPage(inSidebar ? "/" : "/login"),
  });
  return (
    <div className="relative">
      <button
        type="button"
        aria-label="退出登录"
        title="退出登录"
        className={
          inSidebar
            ? "flex h-7 w-7 cursor-pointer items-center justify-center rounded text-inverse-foreground/65 hover:bg-inverse-foreground/10 hover:text-inverse-foreground"
            : ghostButton
        }
        disabled={logout.isPending}
        onClick={() => logout.mutate()}
      >
        <LogOut className="size-4" aria-hidden="true" />
        {!inSidebar && <span className="hidden sm:inline">退出</span>}
      </button>
      {logout.isError && (
        <p
          role="alert"
          className={`absolute right-0 z-10 w-48 border border-border bg-background p-2 text-xs text-primary ${inSidebar ? "bottom-full mb-2" : "top-full mt-2"}`}
        >
          {errorMessage(logout.error)}
        </p>
      )}
    </div>
  );
}
