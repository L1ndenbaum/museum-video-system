import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { KnowledgePoint, PointStatus } from "@/entities/knowledge";
import { useWorkspace } from "@/features/catalog-workspace";
import {
  EmptyState,
  Field,
  Modal,
  PageHeader,
  ghostButton,
  inputClass,
  primaryButton,
  selectClass,
} from "@/shared/ui/primitives";
import DomainTree from "./DomainTree";
import PointCard from "./PointCard";
import PointDetail from "./PointDetail";
import PointFormModal from "./PointFormModal";
import DatasetPanel from "./DatasetPanel";
import { timePattern, timeToSeconds } from "@/shared/lib/time";

const statusOptions: { value: PointStatus | "all"; label: string }[] = [
  { value: "all", label: "全部状态" },
  { value: "verified", label: "已入库" },
  { value: "reviewing", label: "待校验" },
  { value: "draft", label: "草稿" },
];

export default function Knowledge() {
  const {
    videos,
    series,
    slices,
    domains,
    topics,
    points,
    tagDimensions,
    addPoint,
    setPointStatus,
    linkRef,
    removeRef,
    notify,
  } = useWorkspace();

  const [activeDomainId, setActiveDomainId] = useState(domains[0]?.id ?? "");
  const [activeTopicId, setActiveTopicId] = useState<string | null>(null);
  const [keyword, setKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState<PointStatus | "all">("all");
  const [selectedId, setSelectedId] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [bindPoint, setBindPoint] = useState<KnowledgePoint | null>(null);
  const [bindVideoId, setBindVideoId] = useState("");
  const [bindStart, setBindStart] = useState("00:00:00");
  const [bindEnd, setBindEnd] = useState("00:03:00");
  const [bindError, setBindError] = useState("");

  const filtered = useMemo(() => {
    const key = keyword.trim().toLowerCase();
    return points.filter((point) => {
      const topic = topics.find((item) => item.id === point.topicId);
      if (!topic) return false;
      if (activeDomainId && topic.domainId !== activeDomainId) return false;
      if (activeTopicId && point.topicId !== activeTopicId) return false;
      if (statusFilter !== "all" && point.status !== statusFilter) return false;
      if (!key) return true;
      return [point.name, point.definition, point.id, ...point.tags]
        .join(" ")
        .toLowerCase()
        .includes(key);
    });
  }, [points, topics, activeDomainId, activeTopicId, statusFilter, keyword]);

  const activePoint = filtered.find((point) => point.id === selectedId) || filtered[0] || null;
  const activeTopic = activePoint
    ? topics.find((item) => item.id === activePoint.topicId)
    : undefined;
  const activeDomain = activeTopic
    ? domains.find((item) => item.id === activeTopic.domainId)
    : undefined;

  const relatedPoints = activePoint
    ? activePoint.relatedIds
        .map((id) => points.find((point) => point.id === id))
        .filter((item): item is KnowledgePoint => Boolean(item))
    : [];

  const verifiedCount = points.filter((point) => point.status === "verified").length;
  const refsTotal = points.reduce((sum, point) => sum + point.refs.length, 0);

  const openBind = (point: KnowledgePoint) => {
    setBindPoint(point);
    setBindVideoId(videos[0]?.id ?? "");
    setBindStart("00:00:00");
    setBindEnd("00:03:00");
    setBindError("");
  };

  const submitBind = () => {
    if (!bindPoint) return;
    if (!bindVideoId) {
      setBindError("请选择要绑定的讲座");
      return;
    }
    if (!timePattern.test(bindStart) || !timePattern.test(bindEnd)) {
      setBindError("时间格式应为 00:00 或 00:00:00");
      return;
    }
    if (timeToSeconds(bindEnd) <= timeToSeconds(bindStart)) {
      setBindError("结束时间需要晚于起始时间");
      return;
    }
    linkRef(bindVideoId, bindPoint.id, bindStart, bindEnd);
    setBindPoint(null);
  };

  const handleExport = (label: string) => {
    notify(`「${label}」为演示导出入口，当前不生成下载文件`, "info");
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Knowledge System"
        title="知识体系"
        description="讲座不围绕单件器物展开，而是围绕问题展开。这里用「知识域 → 知识单元 → 知识点」把一小时讲座拆成可复用、可回溯的结构化数据。"
        actions={
          <>
            <Link to="/workbench/graph" className={ghostButton}>
              <i aria-hidden="true" className="ri-mind-map text-base leading-none" />
              在图谱中查看
            </Link>
            <button
              type="button"
              onClick={() => handleExport("全量知识点")}
              className={ghostButton}
            >
              <i aria-hidden="true" className="ri-download-2-line text-base leading-none" />
              导出数据集
            </button>
            <button type="button" onClick={() => setFormOpen(true)} className={primaryButton}>
              <i aria-hidden="true" className="ri-add-line text-base leading-none" />
              新建知识点
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: "知识点",
            value: `${points.length}`,
            hint: `${topics.length} 个知识单元`,
            icon: "ri-node-tree",
          },
          {
            label: "已校验入库",
            value: `${verifiedCount}`,
            hint: `占比 ${points.length ? Math.round((verifiedCount / points.length) * 100) : 0}%`,
            icon: "ri-checkbox-circle-line",
          },
          {
            label: "影像证据",
            value: `${refsTotal}`,
            hint: `来自 ${videos.filter((video) => video.topics.length > 0).length} 场讲座`,
            icon: "ri-play-list-2-line",
          },
          {
            label: "已生成切片",
            value: `${slices.length}`,
            hint: "可被应用直接调用",
            icon: "ri-scissors-cut-line",
          },
        ].map((item) => (
          <div
            key={item.label}
            className="flex items-center gap-3 rounded-xl border border-background-300 bg-background-50 px-4 py-3"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-background-100 text-foreground-600">
              <i aria-hidden="true" className={`${item.icon} text-sm leading-none`} />
            </span>
            <div className="min-w-0">
              <p className="text-[12px] text-foreground-500">{item.label}</p>
              <p className="mt-0.5 font-label text-sm text-foreground-950">
                {item.value}
                <span className="ml-1.5 text-[11px] font-normal text-foreground-400">
                  {item.hint}
                </span>
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[236px_minmax(0,1fr)]">
        <DomainTree
          domains={domains}
          topics={topics}
          points={points}
          activeDomainId={activeDomainId}
          activeTopicId={activeTopicId}
          onSelectDomain={(id) => {
            setActiveDomainId(id);
            setActiveTopicId(null);
            setSelectedId("");
          }}
          onSelectTopic={(topicId, domainId) => {
            setActiveDomainId(domainId);
            setActiveTopicId(topicId);
            setSelectedId("");
          }}
        />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_344px]">
          <div className="min-w-0 space-y-3">
            <div className="rounded-xl border border-background-300 bg-background-50">
              <div className="flex flex-col gap-2.5 border-b border-background-200 px-4 py-3 sm:flex-row sm:items-center">
                <div className="relative min-w-0 flex-1">
                  <i
                    aria-hidden="true"
                    className="ri-search-line pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base leading-none text-foreground-400"
                  />
                  <input
                    type="search"
                    value={keyword}
                    onChange={(event) => setKeyword(event.target.value)}
                    placeholder="搜索知识点、定义或标签"
                    aria-label="搜索知识点"
                    className={`${inputClass} pl-9`}
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value as PointStatus | "all")}
                  aria-label="按状态筛选"
                  className={`${selectClass} sm:w-[124px]`}
                >
                  {statusOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-[12px] text-foreground-500">
                <span className="whitespace-nowrap text-foreground-400">
                  {activeDomain ? activeDomain.name : "全部知识域"}
                  {activeTopic ? ` / ${activeTopic.name}` : ""}
                </span>
                <span className="text-foreground-300">·</span>
                <span className="whitespace-nowrap">共 {filtered.length} 个知识点</span>
                {activeTopicId ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTopicId(null);
                      setSelectedId("");
                    }}
                    className="ml-auto flex cursor-pointer items-center gap-0.5 whitespace-nowrap text-primary-700 hover:text-primary-800"
                  >
                    <i aria-hidden="true" className="ri-close-line text-xs leading-none" />
                    取消单元筛选
                  </button>
                ) : null}
              </div>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                icon="ri-node-tree"
                title="这个范围内还没有知识点"
                description="换一个知识单元，或直接新建知识点。新建后可以绑定讲座里的具体片段。"
                action={
                  <button type="button" onClick={() => setFormOpen(true)} className={primaryButton}>
                    <i aria-hidden="true" className="ri-add-line text-base leading-none" />
                    新建知识点
                  </button>
                }
              />
            ) : (
              <ul className="space-y-2">
                {filtered.map((point) => (
                  <li key={point.id}>
                    <PointCard
                      point={point}
                      topic={topics.find((topic) => topic.id === point.topicId)}
                      active={activePoint?.id === point.id}
                      onSelect={() => setSelectedId(point.id)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="min-w-0">
            {activePoint ? (
              <PointDetail
                point={activePoint}
                topic={activeTopic}
                domain={activeDomain}
                videos={videos}
                seriesList={series}
                relatedPoints={relatedPoints}
                onSelectPoint={(id) => setSelectedId(id)}
                onStatus={(status) => setPointStatus(activePoint.id, status)}
                onUnlink={(videoId, start) => removeRef(activePoint.id, videoId, start)}
                onOpenBind={() => openBind(activePoint)}
              />
            ) : (
              <div className="rounded-xl border border-dashed border-background-300 bg-background-50 px-4 py-10 text-center">
                <p className="text-xs text-foreground-500">
                  选择左侧任意知识点查看定义、标签与影像证据。
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      <DatasetPanel
        points={points}
        topics={topics}
        domains={domains}
        videos={videos}
        onExport={handleExport}
      />

      <PointFormModal
        open={formOpen}
        domains={domains}
        topics={topics}
        tagDimensions={tagDimensions}
        defaultTopicId={
          activeTopicId || topics.find((topic) => topic.domainId === activeDomainId)?.id || ""
        }
        onClose={() => setFormOpen(false)}
        onCreate={(values) => {
          addPoint(values);
          const topic = topics.find((item) => item.id === values.topicId);
          if (topic) {
            setActiveDomainId(topic.domainId);
            setActiveTopicId(values.topicId);
          }
          setStatusFilter("all");
          setKeyword("");
          setSelectedId("");
        }}
      />

      <Modal
        open={Boolean(bindPoint)}
        title="绑定影像片段"
        description="把讲座里的一段画面挂到知识点上，系统会同时保留时间轴、关键帧与来源讲座。"
        onClose={() => setBindPoint(null)}
        footer={
          <>
            <button type="button" onClick={() => setBindPoint(null)} className={ghostButton}>
              取消
            </button>
            <button type="button" onClick={submitBind} className={primaryButton}>
              确认绑定
            </button>
          </>
        }
      >
        <div className="space-y-3.5">
          {bindPoint ? (
            <div className="rounded-lg border border-background-300 bg-background-100 px-3.5 py-2.5">
              <p className="text-sm text-foreground-900">{bindPoint.name}</p>
              <p className="mt-1 font-label text-[11px] text-foreground-500">
                已有 {bindPoint.refs.length} 段影像 ·{" "}
                {bindPoint.status === "verified" ? "已入库" : "待校验"}
              </p>
            </div>
          ) : null}

          <Field label="选择讲座">
            <select
              value={bindVideoId}
              onChange={(event) => setBindVideoId(event.target.value)}
              className={selectClass}
            >
              {series.map((item) => (
                <optgroup key={item.id} label={item.name}>
                  {videos
                    .filter((video) => video.seriesId === item.id)
                    .map((video) => (
                      <option key={video.id} value={video.id}>
                        第 {video.episode} 讲 · {video.title}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="起始时间" hint="格式 00:00:00">
              <input
                type="text"
                value={bindStart}
                onChange={(event) => setBindStart(event.target.value)}
                placeholder="00:00:00"
                className={inputClass}
              />
            </Field>
            <Field label="结束时间" hint="建议 90 秒 – 4 分钟">
              <input
                type="text"
                value={bindEnd}
                onChange={(event) => setBindEnd(event.target.value)}
                placeholder="00:03:00"
                className={inputClass}
              />
            </Field>
          </div>

          {bindError ? (
            <p className="rounded-lg border border-secondary-300 bg-secondary-50 px-3 py-2 text-xs text-secondary-700">
              {bindError}
            </p>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
