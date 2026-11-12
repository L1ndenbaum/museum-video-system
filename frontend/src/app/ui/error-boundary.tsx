import { Component, type ReactNode } from "react";
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="mx-auto max-w-lg px-6 py-24">
        <h1 className="text-2xl">页面暂时无法显示</h1>
        <p className="my-5 text-sm">请刷新页面重试，或返回工作台。</p>
        <a href="/workbench" className="text-primary-700 underline">
          返回工作台
        </a>
      </main>
    ) : (
      this.props.children
    );
  }
}
