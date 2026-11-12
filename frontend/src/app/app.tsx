import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LiveWorkspaceProvider } from "@/features/catalog-workspace";
import { WorkbenchLayout } from "./ui/workbench-layout";
import { ErrorBoundary } from "./ui/error-boundary";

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
                <Route path="/workbench" element={<WorkbenchLayout />}>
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
