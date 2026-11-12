import { useMemo, useState } from "react";
import type { KnowledgePoint } from "@/entities/knowledge";
import { useWorkspace } from "@/features/catalog-workspace";
import { PageHeader, ghostButton, inputClass } from "@/shared/ui/primitives";
import GraphCanvas from "./GraphCanvas";
import GraphInspector from "./GraphInspector";
import { buildGraph, neighboursOf } from "../model/layout";

export default function KnowledgeGraph() {
  const { videos, series, domains, topics, points, setPointStatus, notify } = useWorkspace();

  const [selectedId, setSelectedId] = useState("");
  const [domainFilter, setDomainFilter] = useState("");
  const [onlyVerified, setOnlyVerified] = useState(false);
  const [showRelated, setShowRelated] = useState(true);
  const [keyword, setKeyword] = useState("");

  const graph = useMemo(() => buildGraph(domains, topics, points), [domains, topics, points]);

  const selectedNode = graph.nodes.find((node) => node.id === selectedId);
  const activePoint = selectedNode?.kind === "point" ? selectedNode.point : undefined;
  const activeTopic = activePoint
    ? topics.find((topic) => topic.id === activePoint.topicId)
    : undefined;
  const activeDomain = activeTopic
    ? domains.find((domain) => domain.id === activeTopic.domainId)
    : undefined;
  const relatedPoints = activePoint
    ? activePoint.relatedIds
        .map((id) => points.find((point) => point.id === id))
        .filter((item): item is KnowledgePoint => Boolean(item))
    : [];

  const relatedCount = graph.edges.filter((edge) => edge.kind === "related").length;
  const refsTotal = points.reduce((sum, point) => sum + point.refs.length, 0);
  const noRefCount = points.filter((point) => point.refs.length === 0).length;

  const dimmed = useMemo(() => {
    const dim = new Set<string>();
    const key = keyword.trim().toLowerCase();

    if (domainFilter) {
      graph.nodes.forEach((node) => {
        if (node.domainId !== domainFilter) dim.add(node.id);
      });
    }

    if (onlyVerified) {
      graph.nodes.forEach((node) => {
        if (node.kind === "point" && node.point?.status !== "verified") dim.add(node.id);
      });
    }

    if (key) {
      const matched = new Set<string>();
      graph.nodes.forEach((node) => {
        const haystack =
          node.kind === "point"
            ? [node.point?.name, node.point?.definition, ...(node.point?.tags ?? [])].join(" ")
            : node.label;
        if (haystack.toLowerCase().includes(key)) matched.add(node.id);
      });
      graph.nodes.forEach((node) => {
        if (matched.has(node.id)) {
          matched.add(node.domainId);
          if (node.topicId) matched.add(node.topicId);
        }
      });
      graph.nodes.forEach((node) => {
        if (!matched.has(node.id)) dim.add(node.id);
      });
    }

    if (selectedNode) {
      const keep = new Set<string>();
      if (selectedNode.kind === "point") {
        neighboursOf(selectedNode.id, graph.edges).forEach((id) => keep.add(id));
        keep.add(selectedNode.domainId);
        if (selectedNode.topicId) keep.add(selectedNode.topicId);
      } else if (selectedNode.kind === "topic") {
        keep.add(selectedNode.id);
        keep.add(selectedNode.domainId);
        graph.nodes.forEach((node) => {
          if (node.topicId === selectedNode.id) keep.add(node.id);
        });
      } else {
        keep.add(selectedNode.id);
        graph.nodes.forEach((node) => {
          if (node.domainId === selectedNode.id) keep.add(node.id);
        });
      }
      dim.clear();
      graph.nodes.forEach((node) => {
        if (!keep.has(node.id)) dim.add(node.id);
      });
    }

    return dim;
  }, [graph, domainFilter, onlyVerified, keyword, selectedNode]);

  const filteredCount = graph.nodes.filter((node) => !dimmed.has(node.id)).length;
  const filterActive =
    Boolean(domainFilter) || onlyVerified || Boolean(keyword.trim()) || Boolean(selectedId);

  const resetFilters = () => {
    setDomainFilter("");
    setOnlyVerified(false);
    setKeyword("");
    setSelectedId("");
  };

  const inspector = activePoint ? (
    <GraphInspector
      point={activePoint}
      topic={activeTopic}
      domain={activeDomain}
      videos={videos}
      seriesList={series}
      relatedPoints={relatedPoints}
      onSelectPoint={(id) => setSelectedId(id)}
      onStatus={(status) => setPointStatus(activePoint.id, status)}
      onClose={() => setSelectedId("")}
    />
  ) : null;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Knowledge Graph"
        title="知识图谱"
        description="把四条讲座系列的知识点铺在同一张图上：上下是「域—单元—知识点」的归属，朱红虚线是知识点之间由共同标签与讲解顺序推出来的关联。用来判断哪些问题已经连成网，哪些还是孤岛。"
        actions={
          <>
            <button type="button" onClick={resetFilters} className={ghostButton}>
              <i aria-hidden="true" className="ri-focus-3-line text-base leading-none" />
              复位视图
            </button>
            <button
              type="button"
              onClick={() =>
                notify(
                  `当前演示图谱包含 ${graph.nodes.length} 个节点、${graph.edges.length} 条边；导出服务尚未接入`,
                  "info",
                )
              }
              className={ghostButton}
            >
              <i aria-hidden="true" className="ri-download-2-line text-base leading-none" />
              导出图谱
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {[
          {
            label: "知识节点",
            value: `${points.length}`,
            hint: `${domains.length} 域 · ${topics.length} 单元`,
            icon: "ri-node-tree",
          },
          {
            label: "关联关系",
            value: `${relatedCount}`,
            hint: "知识点之间的交叉引用",
            icon: "ri-links-line",
          },
          {
            label: "影像证据",
            value: `${refsTotal}`,
            hint: "挂载到节点的讲座片段",
            icon: "ri-play-list-2-line",
          },
          {
            label: "待补影像",
            value: `${noRefCount}`,
            hint: "只有文字、不能直接调用",
            icon: "ri-error-warning-line",
          },
        ].map((item) => (
          <div
            key={item.label}
            className="flex items-center gap-2.5 rounded-sm border border-foreground-950/15 bg-background-50 px-3 py-2.5"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-sm bg-background-100 text-foreground-600">
              <i aria-hidden="true" className={`${item.icon} text-sm leading-none`} />
            </span>
            <div className="min-w-0">
              <p className="text-[11.5px] text-foreground-500">{item.label}</p>
              <p className="mt-0.5 font-label text-[13px] text-foreground-950">
                {item.value}
                <span className="ml-1.5 text-[10.5px] font-normal text-foreground-400">
                  {item.hint}
                </span>
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 2xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0 overflow-hidden rounded-sm border border-foreground-950/15 bg-background-50">
          <div className="space-y-2 border-b border-foreground-950/12 px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDomainFilter("")}
                className={`cursor-pointer whitespace-nowrap rounded-sm border px-2.5 py-1 text-[11.5px] transition-colors ${
                  domainFilter === ""
                    ? "border-foreground-950 bg-foreground-950 text-background-50"
                    : "border-foreground-950/20 text-foreground-600 hover:bg-background-100"
                }`}
              >
                全部知识域
              </button>
              {domains.map((domain) => (
                <button
                  key={domain.id}
                  type="button"
                  onClick={() => setDomainFilter(domain.id === domainFilter ? "" : domain.id)}
                  className={`cursor-pointer whitespace-nowrap rounded-sm border px-2.5 py-1 text-[11.5px] transition-colors ${
                    domainFilter === domain.id
                      ? "border-primary-600 bg-primary-50 text-primary-800"
                      : "border-foreground-950/20 text-foreground-600 hover:bg-background-100"
                  }`}
                >
                  {domain.name}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="relative w-[184px] min-w-0">
                <i
                  aria-hidden="true"
                  className="ri-search-line pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm leading-none text-foreground-400"
                />
                <input
                  type="search"
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                  placeholder="搜知识点或标签"
                  aria-label="在图中搜索知识点"
                  className={`${inputClass} h-8 py-0 pl-8 text-[12px]`}
                />
              </div>

              <button
                type="button"
                onClick={() => setOnlyVerified((prev) => !prev)}
                aria-pressed={onlyVerified}
                className={`flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-sm border px-2.5 py-1.5 text-[11.5px] transition-colors ${
                  onlyVerified
                    ? "border-primary-500 bg-primary-50 text-primary-800"
                    : "border-foreground-950/20 text-foreground-600 hover:bg-background-100"
                }`}
              >
                <i
                  aria-hidden="true"
                  className={`${onlyVerified ? "ri-checkbox-line" : "ri-checkbox-blank-line"} text-xs leading-none`}
                />
                只看已入库
              </button>

              <button
                type="button"
                onClick={() => setShowRelated((prev) => !prev)}
                aria-pressed={showRelated}
                className={`flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-sm border px-2.5 py-1.5 text-[11.5px] transition-colors ${
                  showRelated
                    ? "border-primary-500 bg-primary-50 text-primary-800"
                    : "border-foreground-950/20 text-foreground-600 hover:bg-background-100"
                }`}
              >
                <i aria-hidden="true" className="ri-links-line text-xs leading-none" />
                关联连线
              </button>

              {filterActive ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="flex cursor-pointer items-center gap-1 whitespace-nowrap px-1 text-[11.5px] text-primary-700 transition-colors hover:text-primary-800"
                >
                  <i aria-hidden="true" className="ri-close-circle-line text-xs leading-none" />
                  清除筛选
                </button>
              ) : null}

              <span className="ml-auto whitespace-nowrap font-label text-[11px] text-foreground-400">
                当前可见 {filteredCount} / {graph.nodes.length}
              </span>
            </div>
          </div>

          <p className="px-3 pt-2 text-[11px] text-foreground-500">
            画布支持左右滚动，点击节点可查看关联与详情。
          </p>
          <div className="overflow-x-auto px-3 py-2">
            <div style={{ minWidth: graph.width }}>
              <GraphCanvas
                width={graph.width}
                height={graph.height}
                nodes={graph.nodes}
                edges={graph.edges}
                dimmed={dimmed}
                selectedId={selectedId}
                showRelated={showRelated}
                onSelect={(id) => setSelectedId((prev) => (prev === id ? "" : id))}
                onClear={() => setSelectedId("")}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-foreground-950/10 px-3 py-2 text-[11px] text-foreground-500">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-4 bg-foreground-950" />
              知识域
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-4 border border-foreground-950/40 bg-background-50" />
              知识单元
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-[2px] bg-primary-600" />
              已入库知识点
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-[2px] bg-accent-500" />
              待校验
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-[2px] bg-foreground-300" />
              草稿
            </span>
            <span className="flex items-center gap-1.5">
              <i
                aria-hidden="true"
                className="ri-links-line text-[11px] leading-none text-primary-600"
              />
              朱红虚线为知识点关联
            </span>
          </div>
        </section>

        <aside className="hidden min-w-0 xl:block">
          <div className="sticky top-20 max-h-[calc(100vh-6rem)]">
            {inspector ?? (
              <div className="rounded-sm border border-foreground-950/15 bg-background-50 px-3.5 py-3.5">
                <h2 className="font-heading text-sm text-foreground-950">怎么读这张图</h2>
                <ul className="mt-2 space-y-2 text-[11.5px] leading-relaxed text-foreground-600">
                  <li>
                    <span className="text-foreground-900">自上而下</span>是归属：域 → 单元 →
                    知识点。点的位置不代表重要程度，只代表它归在哪个问题下。
                  </li>
                  <li>
                    <span className="text-foreground-900">朱红虚线</span>
                    是知识点之间的关联，来自共同标签与讲解顺序。连线越密的地方，越适合做成专题。
                  </li>
                  <li>
                    <span className="text-foreground-900">没有连线的节点</span>
                    是孤岛。这些知识点可以单独成篇，但还不能支撑一条叙事线。
                  </li>
                  <li>
                    点任一知识点，这里会显示它的定义、标准标签、影像证据与相邻节点，也可以直接校验入库。
                  </li>
                </ul>
                <div className="mt-3 border-t border-foreground-950/10 pt-2.5">
                  <p className="text-[11px] leading-relaxed text-foreground-500">
                    当前 {points.length} 个知识点、{relatedCount}{" "}
                    条关联。如果把「只看已入库」打开，草稿与待校验会先淡出，方便看已交付的部分是否连得起来。
                  </p>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {inspector ? (
        <div className="xl:hidden">
          <GraphInspector
            point={activePoint!}
            topic={activeTopic}
            domain={activeDomain}
            videos={videos}
            seriesList={series}
            relatedPoints={relatedPoints}
            onSelectPoint={(id) => setSelectedId(id)}
            onStatus={(status) => setPointStatus(activePoint!.id, status)}
            onClose={() => setSelectedId("")}
          />
        </div>
      ) : null}
    </div>
  );
}
