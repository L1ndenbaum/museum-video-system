import { Link } from "react-router-dom";
import { primaryButton } from "@/shared/ui/primitives";
export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
      <p className="font-label text-6xl text-primary-700">404</p>
      <h1 className="mt-6 text-2xl">这一页暂未收录</h1>
      <p className="my-5 text-sm text-foreground-500">链接可能已变更，请从工作台继续查找。</p>
      <Link to="/workbench" className={primaryButton}>
        返回工作台
      </Link>
    </main>
  );
}
