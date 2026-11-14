import { useMutation } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import * as accountApi from "@/entities/account";
import { leaveAccountPage } from "@/shared/lib/session";
import { errorMessage } from "@/shared/lib/file";
import { ghostButton } from "@/shared/ui/primitives";

export function Logout() {
  const logout = useMutation({
    mutationFn: () => accountApi.requestLogout({ body: {} }),
    onSuccess: () => leaveAccountPage("/login"),
  });
  return (
    <div className="relative">
      <button
        type="button"
        aria-label="退出登录"
        className={ghostButton}
        disabled={logout.isPending}
        onClick={() => logout.mutate()}
      >
        <LogOut className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">退出</span>
      </button>
      {logout.isError && (
        <p
          role="alert"
          className="absolute right-0 top-full mt-2 w-48 border bg-background-50 p-2 text-xs text-primary-700"
        >
          {errorMessage(logout.error)}
        </p>
      )}
    </div>
  );
}
