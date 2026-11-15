import { useWorkspace } from "@/features/catalog-workspace";
import { PageHeader, Panel } from "@/shared/ui/primitives";
import { FeatureEmpty } from "@/shared/ui/feature-empty";
import DemoPage from "./demo-page";

function LivePage() {
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Knowledge System"
        title="知识体系"
        description="以「知识域 → 知识单元 → 知识点」组织内容，将不同讲座的影像证据聚合在同一问题下。"
      />
      <div className="grid gap-4 xl:grid-cols-[240px_1fr]">
        <Panel title="知识域">
          <div className="py-12 text-center text-xs text-muted-foreground">
            <i className="ri-node-tree mb-4 block text-3xl" aria-hidden="true" />
            知识分类尚未配置
          </div>
        </Panel>
        <Panel title="知识点" subtitle="定义、标准标签与多模态证据">
          <FeatureEmpty
            title="知识体系尚未开放"
            description="知识点管理与证据关联服务接入后，将在这里展示实际数据。"
            path="knowledge"
          />
        </Panel>
      </div>
      <Panel title="数据集就绪度">
        <p className="text-sm text-muted-foreground">等待知识点、标签与视频片段建立关联后评估。</p>
      </Panel>
    </div>
  );
}
export default function Page() {
  return useWorkspace().mode === "demo" ? <DemoPage /> : <LivePage />;
}
