import { useWorkspace } from "@/features/catalog-workspace";
import { PageHeader, Panel } from "@/shared/ui/primitives";
import { FeatureEmpty } from "@/shared/ui/feature-empty";
import DemoPage from "./demo-page";

function LivePage() {
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Knowledge Graph"
        title="知识图谱"
        description="查看知识域、单元和知识点的层级关系，发现不同讲座之间的内容关联。"
      />
      <Panel title="知识关系网络" subtitle="实线表示层级归属，虚线表示知识关联">
        <div className="paper-grid py-12">
          <FeatureEmpty
            title="暂无知识关系数据"
            description="知识体系服务尚未开放。演示工作台提供节点筛选、关系聚焦与详情查看。"
            path="graph"
          />
        </div>
      </Panel>
    </div>
  );
}
export default function Page() {
  return useWorkspace().mode === "demo" ? <DemoPage /> : <LivePage />;
}
