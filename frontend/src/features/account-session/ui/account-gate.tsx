import type { AccountInfo } from "@/shared/api/generated";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Navigate } from "react-router-dom";
import { isHttpClientError } from "@stellarmesh/sdk";
import * as accountApi from "@/entities/account";
import { loginLocation } from "@/shared/lib/session";
import { errorMessage } from "@/shared/lib/file";
import { ghostButton } from "@/shared/ui/primitives";

export function AccountGate({ children }: { children: (account: AccountInfo) => ReactNode }) {
  const account = useQuery({
    queryKey: ["account", "current"],
    queryFn: () => accountApi.requestCurrent({ body: {} }),
    retry: false,
    staleTime: 0,
  });
  if (account.isPending) return <output className="block p-12 text-sm">正在确认登录状态…</output>;
  if (account.isError) {
    if (isHttpClientError(account.error) && account.error.status === 401) {
      return <Navigate replace to={loginLocation()} />;
    }
    return (
      <main className="p-12">
        <p role="alert">{errorMessage(account.error)}</p>
        <button className={ghostButton + " mt-4"} onClick={() => void account.refetch()}>
          重试
        </button>
      </main>
    );
  }
  return children(account.data);
}
