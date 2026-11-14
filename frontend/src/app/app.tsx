import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LiveWorkspaceProvider } from "@/features/catalog-workspace";
import { WorkbenchLayout } from "./ui/workbench-layout";
import { ErrorBoundary } from "./ui/error-boundary";

import { AccountGate } from "@/features/account-session";
import { sessionChangeKey } from "@/shared/lib/session";

const AuthPage = lazy(() => import("@/pages/auth"));
const Home = lazy(() => import("@/pages/home"));
const Dashboard = lazy(() => import("@/pages/dashboard"));
const Assets = lazy(() => import("@/pages/assets"));
const Review = lazy(() => import("@/pages/review"));
const Knowledge = lazy(() => import("@/pages/knowledge"));
const Graph = lazy(() => import("@/pages/graph"));
const Market = lazy(() => import("@/pages/market"));
const Developer = lazy(() => import("@/pages/developer"));
const NotFound = lazy(() => import("@/pages/not-found"));
const DemoProvider = lazy(() => import("./providers/demo-provider"));
const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: 1 }, mutations: { retry: false } },
});

export function App() {
  // 两个入口通过完整导航切换，演示状态与查询缓存不跨环境复用。
  const demo = /^\/demo(?:\/|$)/.test(window.location.pathname);
  useEffect(() => {
    function changed(event: StorageEvent) {
      if (!demo && event.key === sessionChangeKey) window.location.reload();
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [demo]);
  const Provider = demo ? DemoProvider : LiveWorkspaceProvider;
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter basename={demo ? "/demo" : "/"}>
          <Suspense
            fallback={
              <div className="p-12 text-sm" aria-live="polite">
                正在载入工作台…
              </div>
            }
          >
            <Provider>
              <Routes>
                <Route path="/" element={<Home />} />
                {!demo && <Route path="/login" element={<AuthPage key="login" />} />}
                {!demo && <Route path="/register" element={<AuthPage register key="register" />} />}
                <Route
                  path="/workbench"
                  element={
                    demo ? (
                      <WorkbenchLayout />
                    ) : (
                      <AccountGate>
                        {(account) => <WorkbenchLayout username={account.username} />}
                      </AccountGate>
                    )
                  }
                >
                  <Route index element={<Dashboard />} />
                  <Route path="assets" element={<Assets />} />
                  <Route path="review" element={<Review />} />
                  <Route path="knowledge" element={<Knowledge />} />
                  <Route path="graph" element={<Graph />} />
                  <Route path="market" element={<Market />} />
                  <Route path="developer" element={<Developer />} />
                </Route>
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Provider>
          </Suspense>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
