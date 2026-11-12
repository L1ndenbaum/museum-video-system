import { useWorkspace } from "@/features/catalog-workspace";
import { PageHeader, Panel } from "@/shared/ui/primitives";
import { FeatureEmpty } from "@/shared/ui/feature-empty";
import DemoPage from "./demo-page";

function LivePage() {
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="App Market"
        title="应用市场"
        description="让经过整理的影像与知识服务于展陈导览、新媒体传播、社教研学等应用场景。"
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {["展陈与导览", "新媒体传播", "社教研学", "文创与商业"].map((name, i) => (
          <div key={name} className="border border-foreground-950/15 bg-background-50 p-5">
            <span className="font-label text-xs text-primary-700">0{i + 1}</span>
            <h2 className="mt-3 text-base">{name}</h2>
          </div>
        ))}
      </div>
      <Panel title="应用目录">
        <FeatureEmpty
          title="应用市场尚未开放"
          description="当前没有可安装或授权的应用。可在演示环境中体验分类、详情及启停流程。"
          path="market"
        />
      </Panel>
    </div>
  );
}
export default function Page() {
  return useWorkspace().mode === "demo" ? <DemoPage /> : <LivePage />;
}
