import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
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
  iconButton,
  primaryButton,
  selectClass,
} from "@/shared/ui/primitives";
import { StatusPill, TierPill } from "@/entities/video";
import { cn } from "@/shared/lib/cn";
import { timeToSeconds } from "@/shared/lib/format";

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
  const activeIndex = videos.findIndex((item) => item.id === videoId);
  const activeVideo = activeIndex >= 0 ? videos[activeIndex] : null;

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

  const activeLine = useMemo(() => {
    let found: TranscriptLine | null = null;
    lines.forEach((line) => {
      if (timeToSeconds(line.time) <= currentSeconds) found = line;
    });
    return found as TranscriptLine | null;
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
  const isSummaryConfirmed = activeVideo ? Boolean(summaryConfirmed[activeVideo.id]) : false;
  const range = {
    start: selectedLines[0]?.time ?? "",
    end: selectedLines[selectedLines.length - 1]?.time ?? "",
  };
  const defaultPointId = useMemo(() => {
    if (!activeVideo) return "";
    const candidate = points.find((point) => activeVideo.topics.includes(point.topicId));
    return candidate?.id || points[0]?.id || "";
  }, [activeVideo, points]);

  const activeOutlineTitle = useMemo(() => {
    if (!catalog) return undefined;
    let found: string | undefined;
    for (const item of catalog.outline) {
      if (timeToSeconds(item.time) <= currentSeconds) found = item.title;
    }
    return found;
  }, [catalog, currentSeconds]);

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

  const prevVideo = activeIndex > 0 ? videos[activeIndex - 1] : null;
  const nextVideo =
    activeIndex >= 0 && activeIndex < videos.length - 1 ? videos[activeIndex + 1] : null;
  const scoreTone =
    activeVideo.catalogScore >= 80
      ? "bg-primary"
      : activeVideo.catalogScore >= 60
        ? "bg-notice"
        : "bg-muted-foreground";

  const stepMeta: Record<StepId, { title: string; subtitle: string }> = {
    summary: {
      title: "步骤一 · 审校 AI 摘要",
      subtitle: "核对 AI 生成的概述、论证脉络与关键论点，确认后可进入检索与聚合。",
    },
    tags: {
      title: "步骤二 · 确认标准标签",
      subtitle: "标签只能取自标准词表，决定这条素材能否被跨系列聚合。",
    },
    slices: {
      title: "步骤三 · 挂载知识切片",
      subtitle: "把画面对齐到知识点，形成应用可以直接调用的一段影像证据。",
    },
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Catalog Studio"
        title="AI 编目工作台"
        description="一场讲座要交出三样东西：能读懂的摘要、能被检索的标签、能被应用调用的切片。逐字稿作为原料随开随用。"
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-nowrap sm:items-center">
            <Link to="/workbench/knowledge" className={`${ghostButton} self-start sm:self-auto`}>
              <i aria-hidden="true" className="ri-node-tree text-base leading-none" />
              知识体系
            </Link>
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                disabled={!prevVideo}
                onClick={() => prevVideo && setSearchParams({ video: prevVideo.id })}
                aria-label="上一讲"
                title={prevVideo ? `上一讲：${prevVideo.title}` : "已是第一讲"}
                className={`${iconButton} h-9 w-9 shrink-0 disabled:cursor-not-allowed disabled:opacity-40`}
              >
                <ChevronLeft aria-hidden="true" className="size-4" />
              </button>
              <div className="relative min-w-0 flex-1 sm:w-[250px] sm:flex-initial xl:w-[280px]">
                <select
                  value={activeVideo.id}
                  onChange={(event) => setSearchParams({ video: event.target.value })}
                  aria-label="切换讲座"
                  className={cn(selectClass, "h-9 appearance-none py-0 pr-9")}
                >
                  {videos.map((video) => (
                    <option key={video.id} value={video.id}>
                      {video.title}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                />
              </div>
              <button
                type="button"
                disabled={!nextVideo}
                onClick={() => nextVideo && setSearchParams({ video: nextVideo.id })}
                aria-label="下一讲"
                title={nextVideo ? `下一讲：${nextVideo.title}` : "已是最后一讲"}
                className={`${iconButton} h-9 w-9 shrink-0 disabled:cursor-not-allowed disabled:opacity-40`}
              >
                <ChevronRight aria-hidden="true" className="size-4" />
              </button>
            </div>
          </div>
        }
      />

      <div className="flex flex-col gap-2.5 rounded border border-border bg-background px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex items-center gap-1.5">
            <StatusPill status={activeVideo.status} />
            <TierPill tier={activeVideo.tier} />
          </div>
          <p className="text-[12.5px] text-muted-foreground">
            <span className="text-foreground">{activeSeries?.name ?? "未归入系列"}</span>
            {" · "}第 {activeVideo.episode} 讲{" · "}主讲 {activeVideo.lecturer}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/70 pt-2.5 lg:border-t-0 lg:pt-0">
          <div className="flex items-center gap-2">
            <span className="text-[12px] text-muted-foreground">编目完整度</span>
            <span aria-hidden="true" className="h-1.5 w-16 overflow-hidden rounded bg-muted">
              <span
                className={`block h-full rounded transition-all ${scoreTone}`}
                style={{ width: `${activeVideo.catalogScore}%` }}
              />
            </span>
            <span className="font-label text-[12px] font-medium text-foreground">
              {activeVideo.catalogScore}%
            </span>
          </div>
          <span
            className={cn(
              "inline-flex items-center gap-1 font-label text-[12px]",
              isSummaryConfirmed ? "text-primary" : "text-notice",
            )}
          >
            <i
              aria-hidden="true"
              className={`${isSummaryConfirmed ? "ri-checkbox-circle-line" : "ri-time-line"} text-xs leading-none`}
            />
            摘要{isSummaryConfirmed ? "已确认" : "待确认"}
          </span>
          {videoTopics.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {videoTopics.map((topic) => (
                <Link
                  key={topic.id}
                  to="/workbench/knowledge"
                  className="cursor-pointer whitespace-nowrap rounded border border-primary/35 bg-primary/10 px-2 py-0.5 text-[11px] text-primary transition-colors hover:bg-primary/15"
                >
                  {topic.name}
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[0.92fr_1.08fr] xl:items-start">
        {/* 顶栏高 64px 加演示吸顶条约 37px，吸顶起点留出余量避免播放器滑入顶栏下方。 */}
        <div className="space-y-4 xl:sticky xl:top-[7.25rem]">
          <VideoPlayer
            video={activeVideo}
            currentSeconds={currentSeconds}
            playing={playing}
            activeCaption={activeLine?.text ?? activeOutlineTitle}
            onToggle={() => setPlaying((prev) => !prev)}
            onSeek={(seconds) => setCurrentSeconds(seconds)}
          />

          <section className="rounded border border-border bg-background px-4 py-3.5 md:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-label text-[12px] uppercase tracking-[0.18em] text-muted-foreground">
                AI 处理记录
              </p>
              <span className="font-label text-[11px] text-muted-foreground">
                {activeVideo.updatedAt}
              </span>
            </div>
            <ul className="mt-3 space-y-2">
              <li className="flex items-center gap-2 text-[12px] text-foreground">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-primary/10 text-primary">
                  <i aria-hidden="true" className="ri-check-line text-[11px] leading-none" />
                </span>
                语音转写完成 · {lines.length} 段
              </li>
              <li className="flex items-center gap-2 text-[12px] text-foreground">
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded",
                    activeVideo.segments > 0
                      ? "bg-primary/10 text-primary"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  <i
                    aria-hidden="true"
                    className={`${activeVideo.segments > 0 ? "ri-check-line" : "ri-time-line"} text-[11px] leading-none`}
                  />
                </span>
                语义拆条 ·{" "}
                {activeVideo.segments > 0
                  ? `已拆出 ${activeVideo.segments} 个片段`
                  : "等待转写完成"}
              </li>
              <li className="flex items-center gap-2 text-[12px] text-foreground">
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded",
                    correctionCount > 0 ? "bg-notice/15 text-notice" : "bg-primary/10 text-primary",
                  )}
                >
                  <i
                    aria-hidden="true"
                    className={`${correctionCount > 0 ? "ri-error-warning-line" : "ri-check-line"} text-[11px] leading-none`}
                  />
                </span>
                <span className={correctionCount > 0 ? "text-notice" : undefined}>
                  热词库校验 ·{" "}
                  {correctionCount > 0 ? `${correctionCount} 处生僻字待确认` : "无待确认项"}
                </span>
              </li>
            </ul>
            <button
              type="button"
              aria-label="打开逐字稿"
              onClick={() => setDrawerOpen(true)}
              className="mt-3.5 flex w-full cursor-pointer items-center justify-between gap-2 rounded border border-border bg-muted/60 px-3 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/5"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-border bg-background text-primary">
                  <i aria-hidden="true" className="ri-file-text-line text-sm leading-none" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium text-foreground">
                    查看与校对逐字稿
                  </span>
                  <span className="block text-[11.5px] text-muted-foreground">
                    共 {lines.length} 段 · 支持改字与勾选切片
                  </span>
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1.5">
                {correctionCount > 0 ? (
                  <span className="whitespace-nowrap rounded border border-notice/40 bg-notice/10 px-1.5 py-0.5 text-[11px] text-notice">
                    {correctionCount} 处待确认
                  </span>
                ) : (
                  <span className="whitespace-nowrap rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[11px] text-primary">
                    已校对
                  </span>
                )}
                <i
                  aria-hidden="true"
                  className="ri-arrow-right-s-line text-base leading-none text-muted-foreground"
                />
              </span>
            </button>
          </section>
        </div>

        <section className="rounded border border-border bg-background">
          <div className="border-b border-border px-4 py-3.5 md:px-5">
            <div className="inline-flex flex-wrap gap-1 rounded bg-muted p-1">
              {steps.map((step) => {
                const active = activeStep === step.id;
                return (
                  <button
                    key={step.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setActiveStep(step.id)}
                    className={cn(
                      "flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-[13px] transition-colors",
                      active
                        ? "bg-background font-medium text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <i aria-hidden="true" className={`${step.icon} text-sm leading-none`} />
                    {step.label}
                    {step.id === "summary" && catalog ? (
                      isSummaryConfirmed ? (
                        <i
                          aria-hidden="true"
                          className="ri-checkbox-circle-fill text-xs leading-none text-primary"
                        />
                      ) : (
                        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-notice" />
                      )
                    ) : null}
                    {step.id === "tags" && activeVideo.tags.length > 0 ? (
                      <span className="ml-0.5 rounded bg-background/80 px-1.5 py-0.5 font-label text-[11px] text-muted-foreground">
                        {activeVideo.tags.length}
                      </span>
                    ) : null}
                    {step.id === "slices" && videoSlices.length > 0 ? (
                      <span className="ml-0.5 rounded bg-primary/10 px-1.5 py-0.5 font-label text-[11px] text-primary">
                        {videoSlices.length}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            <div className="mt-3">
              <h2 className="font-heading text-[0.98rem] text-foreground">
                {stepMeta[activeStep].title}
              </h2>
              <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                {stepMeta[activeStep].subtitle}
              </p>
            </div>
          </div>

          <div className="px-4 py-4 md:px-5">
            {activeStep === "summary" ? (
              <SummaryPanel
                video={activeVideo}
                catalog={catalog}
                confirmed={isSummaryConfirmed}
                currentSeconds={currentSeconds}
                points={points}
                topics={topics}
                slices={videoSlices}
                onSeek={(seconds) => setCurrentSeconds(seconds)}
                onConfirm={() => confirmSummary(activeVideo.id)}
                onAttach={attachSuggestion}
                onNextStep={() => setActiveStep("tags")}
              />
            ) : null}

            {activeStep === "tags" ? (
              <TagPanel
                video={activeVideo}
                dimensions={tagDimensions}
                recommended={catalog?.tags ?? {}}
                onChange={(tags) => setVideoTags(activeVideo.id, tags)}
                onNextStep={() => setActiveStep("slices")}
              />
            ) : null}

            {activeStep === "slices" ? (
              <SlicePanel
                slices={videoSlices}
                points={points}
                topics={topics}
                currentSeconds={currentSeconds}
                onSeek={(seconds) => setCurrentSeconds(seconds)}
                onDelete={(id) => deleteSlice(id)}
                onOpenTranscript={() => setDrawerOpen(true)}
              />
            ) : null}
          </div>

          {activeStep === "slices" ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 md:px-5">
              <p className="text-[12px] text-muted-foreground">
                共 {videoSlices.length} 条切片，已挂载到知识体系
              </p>
              <button
                type="button"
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
        activeLineId={activeLine?.id ?? null}
        correctionCount={correctionCount}
        selectedRange={range}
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
