import { useWorkspace } from "@/features/catalog-workspace";
import { PageHeader, Panel } from "@/shared/ui/primitives";
import { FeatureEmpty } from "@/shared/ui/feature-empty";
import DemoPage from "./demo-page";
import { useState } from "react";

function LivePage() {
  const [step, setStep] = useState("AI 摘要");
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AI Cataloging"
        title="AI 编目工作台"
        description="从影像中整理概述、标准标签和知识片段，在同一工作台内完成核对与审校。"
      />
      <div className="flex flex-wrap border-b border-foreground-950/15">
        {["AI 摘要", "标签编目", "知识切片"].map((name, i) => (
          <button
            key={name}
            onClick={() => setStep(name)}
            aria-pressed={step === name}
            className={`border-b-2 px-4 py-3 text-sm ${step === name ? "border-primary-600 text-primary-700" : "border-transparent text-foreground-500"}`}
          >
            0{i + 1} · {name}
          </button>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1fr_1.3fr]">
        <Panel title="视频与证据">
          <div className="flex aspect-video items-center justify-center bg-foreground-950 text-background-50/50">
            <i className="ri-film-line text-4xl" aria-hidden="true" />
          </div>
          <p className="mt-3 text-xs text-foreground-500">
            视频完成内容分析后，可在此查看原片与对应时间片段。
          </p>
        </Panel>
        <Panel title={step}>
          <FeatureEmpty
            title={`${step}尚未开放`}
            description="已上传的视频保留在媒资库。当前不会自动生成摘要、标签或知识切片。"
            path="review"
          />
        </Panel>
      </div>
    </div>
  );
}
export default function Page() {
  return useWorkspace().mode === "demo" ? <DemoPage /> : <LivePage />;
}
