import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { TranscriptLine } from "@/features/catalog-workspace";
import type { CatalogSuggestion } from "@/entities/video";
import VideoPlayer from "./VideoPlayer";
import TranscriptDrawer from "./TranscriptDrawer";
import SummaryPanel from "./SummaryPanel";
import TagPanel from "./TagPanel";
import SlicePanel from "./SlicePanel";
import SliceModal from "./SliceModal";
import { useWorkspace } from "@/features/catalog-workspace";
import {
  EmptyState,
  PageHeader,
  ghostButton,
  primaryButton,
  selectClass,
} from "@/shared/ui/primitives";
import { StatusPill } from "@/entities/video";
import { timeToSeconds } from "@/shared/lib/format";
import { tierMeta } from "@/entities/video";

const steps = [
  { id: "summary", label: "AI 摘要", icon: "ri-file-text-line" },
  { id: "tags", label: "标签编目", icon: "ri-price-tag-3-line" },
  { id: "slices", label: "知识切片", icon: "ri-scissors-cut-line" },
] as const;

type StepId = (typeof steps)[number]["id"];

function ReviewSession({ videoId }: { videoId: string }) {
  const {
    videos,
    slices,
    series,
    domains,
    topics,
    points,
    tagDimensions,
    transcripts,
    catalogs,
    summaryConfirmed,
    addSlice,
    deleteSlice,
    updateLineText,
    confirmCorrections,
    confirmSummary,
    setVideoTags,
  } = useWorkspace();
  const [, setSearchParams] = useSearchParams();
  const activeVideo = videos.find((item) => item.id === videoId) ?? null;

  const [currentSeconds, setCurrentSeconds] = useState(0);
  const [wantsPlaying, setPlaying] = useState(false);
  const playing = wantsPlaying && currentSeconds < (activeVideo?.duration ?? 0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sliceOpen, setSliceOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeStep, setActiveStep] = useState<StepId>("summary");

  const activeId = activeVideo?.id ?? "";

  useEffect(() => {
    if (!playing || !activeVideo) return undefined;
    const timer = window.setInterval(() => {
      setCurrentSeconds((prev) => Math.min(activeVideo.duration, prev + 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [playing, activeVideo]);

  const lines: TranscriptLine[] = useMemo(
    () => (activeVideo ? transcripts[activeVideo.id] || [] : []),
    [activeVideo, transcripts],
  );

  const activeLineId = useMemo(() => {
    let found: string | null = null;
    lines.forEach((line) => {
      if (timeToSeconds(line.time) <= currentSeconds) found = line.id;
    });
    return found;
  }, [lines, currentSeconds]);

  const activeSeries = activeVideo
    ? series.find((item) => item.id === activeVideo.seriesId)
    : undefined;
  const videoTopics = activeVideo
    ? topics.filter((topic) => activeVideo.topics.includes(topic.id))
    : [];
  const selectedLines = lines.filter((line) => selectedIds.includes(line.id));
  const correctionCount = lines.filter((line) => line.correction).length;
  const videoSlices = activeVideo ? slices.filter((slice) => slice.videoId === activeVideo.id) : [];
  const catalog = activeVideo ? catalogs[activeVideo.id] : undefined;
  const range = {
    start: selectedLines[0]?.time ?? "",
    end: selectedLines[selectedLines.length - 1]?.time ?? "",
  };
  const defaultPointId = useMemo(() => {
    if (!activeVideo) return "";
    const candidate = points.find((point) => activeVideo.topics.includes(point.topicId));
    return candidate?.id || points[0]?.id || "";
  }, [activeVideo, points]);

  const toggleLine = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const applyCorrection = (line: TranscriptLine) => {
    if (!line.correction) return;
    updateLineText(activeId, line.id, line.text.replace(line.correction.from, line.correction.to));
  };

  const attachSuggestion = (suggestion: CatalogSuggestion) => {
    if (!activeVideo) return;
    addSlice({
      videoId: activeVideo.id,
      pointId: suggestion.pointId,
      title: suggestion.title,
      startTime: suggestion.start,
      endTime: suggestion.end,
    });
    setCurrentSeconds(timeToSeconds(suggestion.start));
  };

  if (!activeVideo) {
    return (
      <EmptyState
        icon="ri-film-line"
        title="媒资库还是空的"
        description="先到媒资库新增或上传一条讲座，再回到编目台处理摘要、标签与切片。"
        action={
          <Link to="/workbench/assets" className={ghostButton}>
            前往媒资库
          </Link>
        }
      />
    );
  }

  const stepMeta: Record<StepId, { title: string; subtitle: string }> = {
    summary: {
      title: "第一段 · 让机器先读懂",
      subtitle: "AI 产出概述、论证脉络与关键论点，人工判断是否成立。",
    },
    tags: {
      title: "第二段 · 变成可检索的编目",
      subtitle: "标签只能取自标准词表，决定这条素材能否被跨系列聚合。",
    },
    slices: {
      title: "第三段 · 拆成可复用的资产",
      subtitle: "把画面对齐到知识点，形成应用可以直接调用的一段影像。",
    },
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Catalog Studio"
        title="AI 编目工作台"
        description="一场讲座要交出三样东西：能读懂的摘要、能被检索的标签、能被应用调用的切片。逐字稿是原料，随开随用，不再占据主位。"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/workbench/knowledge" className={ghostButton}>
              <i aria-hidden="true" className="ri-node-tree text-base leading-none" />
              知识体系
            </Link>
            <select
              value={activeVideo.id}
              onChange={(event) => setSearchParams({ video: event.target.value })}
              aria-label="切换讲座"
              className={`${selectClass} max-w-[260px]`}
            >
              {videos.map((video) => (
                <option key={video.id} value={video.id}>
                  {video.title}
                </option>
              ))}
            </select>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-foreground-950/15 bg-background-50 px-4 py-2.5">
        <StatusPill status={activeVideo.status} />
        <span className="text-[12px] text-foreground-500">{tierMeta[activeVideo.tier].label}</span>
        <span className="text-foreground-300">|</span>
        <span className="text-[12px] text-foreground-500">
          {activeSeries?.name ?? "未归入系列"} · 第 {activeVideo.episode} 讲 · 主讲{" "}
          {activeVideo.lecturer}
        </span>
        <span className="text-foreground-300">|</span>
        <span className="font-label text-[12px] text-foreground-500">
          编目完整度 {activeVideo.catalogScore}%
        </span>
        <span className="text-foreground-300">|</span>
        <span
          className={`font-label text-[12px] ${summaryConfirmed[activeVideo.id] ? "text-primary-700" : "text-accent-800"}`}
        >
          摘要{summaryConfirmed[activeVideo.id] ? "已确认" : "待确认"}
        </span>
        {videoTopics.length > 0 ? (
          <div className="ml-auto flex flex-wrap gap-1.5">
            {videoTopics.map((topic) => (
              <Link
                key={topic.id}
                to="/workbench/knowledge"
                className="cursor-pointer whitespace-nowrap rounded border border-primary-200 bg-primary-50 px-1.5 py-0.5 text-[11px] text-primary-700 transition-colors hover:bg-primary-100"
              >
                {topic.name}
              </Link>
            ))}
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[0.92fr_1.08fr] xl:items-start">
        <div className="space-y-4 xl:sticky xl:top-4">
          <VideoPlayer
            video={activeVideo}
            currentSeconds={currentSeconds}
            playing={playing}
            onToggle={() => setPlaying((prev) => !prev)}
            onSeek={(seconds) => setCurrentSeconds(seconds)}
          />

          <section className="rounded-xl border border-foreground-950/15 bg-background-50 px-4 py-3.5 md:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-label text-[12px] uppercase tracking-[0.18em] text-foreground-400">
                AI 处理记录
              </p>
              <span className="font-label text-[11px] text-foreground-400">
                {activeVideo.updatedAt}
              </span>
            </div>
            <ul className="mt-2.5 space-y-2">
              <li className="flex items-center gap-2 text-[11.5px] text-foreground-700">
                <span className="flex h-5 w-5 items-center justify-center rounded bg-primary-50 text-primary-700">
                  <i aria-hidden="true" className="ri-check-line text-[11px] leading-none" />
                </span>
                语音转写完成 · {lines.length} 段
              </li>
              <li className="flex items-center gap-2 text-[11.5px] text-foreground-700">
                <span className="flex h-5 w-5 items-center justify-center rounded bg-primary-50 text-primary-700">
                  <i aria-hidden="true" className="ri-check-line text-[11px] leading-none" />
                </span>
                语义拆条完成 ·{" "}
                {activeVideo.segments > 0 ? `${activeVideo.segments} 个片段` : "待拆条"}
              </li>
              <li className="flex items-center gap-2 text-[11.5px] text-foreground-700">
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded ${
                    correctionCount > 0
                      ? "bg-accent-50 text-accent-800"
                      : "bg-primary-50 text-primary-700"
                  }`}
                >
                  <i
                    aria-hidden="true"
                    className={`${correctionCount > 0 ? "ri-error-warning-line" : "ri-check-line"} text-[11px] leading-none`}
                  />
                </span>
                热词库校验 ·{" "}
                {correctionCount > 0 ? `${correctionCount} 处生僻字待确认` : "无待确认项"}
              </li>
            </ul>
            <button
              type="button"
              aria-label="打开逐字稿"
              onClick={() => setDrawerOpen(true)}
              className="mt-3 flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-foreground-950/15 bg-background-100/70 px-3 py-2.5 text-left transition-colors hover:border-primary-300 hover:bg-primary-50/40"
            >
              <span className="flex min-w-0 items-center gap-2">
                <i
                  aria-hidden="true"
                  className="ri-file-text-line text-sm leading-none text-primary-700"
                />
                <span className="min-w-0">
                  <span className="block truncate text-[12.5px] text-foreground-900">逐字稿</span>
                  <span className="block text-[11px] text-foreground-500">
                    {lines.length} 段
                    {correctionCount > 0 ? ` · ${correctionCount} 处待确认` : " · 已校对"}
                  </span>
                </span>
              </span>
              <i
                aria-hidden="true"
                className="ri-arrow-right-s-line text-base leading-none text-foreground-400"
              />
            </button>
          </section>
        </div>

        <section className="rounded-xl border border-foreground-950/15 bg-background-50">
          <div className="border-b border-foreground-950/10 px-4 py-3.5 md:px-5">
            <div className="inline-flex flex-wrap gap-1 rounded bg-background-100 p-1">
              {steps.map((step) => {
                const active = activeStep === step.id;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => setActiveStep(step.id)}
                    className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-[13px] transition-colors ${
                      active
                        ? "bg-background-50 text-foreground-950 shadow-sm"
                        : "text-foreground-500 hover:text-foreground-800"
                    }`}
                  >
                    <i aria-hidden="true" className={`${step.icon} text-sm leading-none`} />
                    {step.label}
                    {step.id === "slices" && videoSlices.length > 0 ? (
                      <span className="ml-0.5 rounded bg-primary-100 px-1.5 py-0.5 font-label text-[11px] text-primary-700">
                        {videoSlices.length}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            <div className="mt-3">
              <h2 className="font-heading text-[0.95rem] text-foreground-950">
                {stepMeta[activeStep].title}
              </h2>
              <p className="mt-1 text-[11.5px] leading-relaxed text-foreground-500">
                {stepMeta[activeStep].subtitle}
              </p>
            </div>
          </div>

          <div className="px-4 py-4 md:px-5">
            {activeStep === "summary" ? (
              <SummaryPanel
                video={activeVideo}
                catalog={catalog}
                confirmed={Boolean(summaryConfirmed[activeVideo.id])}
                points={points}
                topics={topics}
                slices={videoSlices}
                onSeek={(seconds) => setCurrentSeconds(seconds)}
                onConfirm={() => confirmSummary(activeVideo.id)}
                onAttach={attachSuggestion}
              />
            ) : null}

            {activeStep === "tags" ? (
              <TagPanel
                video={activeVideo}
                dimensions={tagDimensions}
                recommended={catalog?.tags ?? {}}
                onChange={(tags) => setVideoTags(activeVideo.id, tags)}
              />
            ) : null}

            {activeStep === "slices" ? (
              <SlicePanel
                slices={videoSlices}
                points={points}
                topics={topics}
                onSeek={(seconds) => setCurrentSeconds(seconds)}
                onDelete={(id) => deleteSlice(id)}
                onOpenTranscript={() => setDrawerOpen(true)}
              />
            ) : null}
          </div>

          {activeStep === "slices" ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-foreground-950/10 px-4 py-3 md:px-5">
              <p className="text-[12px] text-foreground-500">
                共 {videoSlices.length} 条切片，已挂载到知识体系
              </p>
              <button
                type="button"
                aria-label="打开逐字稿"
                onClick={() => setDrawerOpen(true)}
                className={`${primaryButton} px-3 py-1.5 text-xs`}
              >
                <i aria-hidden="true" className="ri-add-line text-sm leading-none" />
                从逐字稿新建
              </button>
            </div>
          ) : null}
        </section>
      </div>

      <TranscriptDrawer
        open={drawerOpen}
        title={activeVideo.title}
        lines={lines}
        selectedIds={selectedIds}
        activeLineId={activeLineId}
        correctionCount={correctionCount}
        onClose={() => setDrawerOpen(false)}
        onToggle={toggleLine}
        onSeek={(time) => setCurrentSeconds(timeToSeconds(time))}
        onUpdateText={(id, text) => updateLineText(activeVideo.id, id, text)}
        onApplyCorrection={applyCorrection}
        onConfirmAll={() => confirmCorrections(activeVideo.id)}
        onClear={() => setSelectedIds([])}
        onOpenSlice={() => setSliceOpen(true)}
      />

      <SliceModal
        open={sliceOpen}
        defaultTitle={selectedLines[0] ? selectedLines[0].text.slice(0, 18) : ""}
        defaultPointId={defaultPointId}
        range={range}
        domains={domains}
        topics={topics}
        points={points}
        lineCount={selectedLines.length}
        onClose={() => setSliceOpen(false)}
        onSubmit={(values) => {
          addSlice({
            videoId: activeVideo.id,
            pointId: values.pointId,
            title: values.title,
            startTime: range.start,
            endTime: range.end,
          });
          setSelectedIds([]);
          setSliceOpen(false);
        }}
      />
    </div>
  );
}
export default function Review() {
  const [params] = useSearchParams();
  const { videos } = useWorkspace();
  // 审校会改变待处理状态，不能因此重新选择另一条素材。
  const [defaultId] = useState(
    () => videos.find((video) => video.status === "pending")?.id ?? videos[0]?.id ?? "",
  );
  const videoId = params.get("video") ?? defaultId;
  return <ReviewSession key={videoId} videoId={videoId} />;
}
