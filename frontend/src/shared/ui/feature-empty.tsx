import { Link } from "react-router-dom";
import { EmptyState, ghostButton } from "./primitives";
export function FeatureEmpty({
  title,
  description,
  path,
}: {
  title: string;
  description: string;
  path: string;
}) {
  return (
    <EmptyState
      icon="ri-inbox-line"
      title={title}
      description={description}
      action={
        <div className="flex flex-wrap justify-center gap-2">
          <a href={`/demo/workbench/${path}`} className={ghostButton}>
            查看交互演示 ↗
          </a>
          <Link to="/workbench/assets" className={ghostButton}>
            返回媒资库
          </Link>
        </div>
      }
    />
  );
}
