import type { GraphEdge, GraphNode } from "../model/layout";

type GraphCanvasProps = {
  width: number;
  height: number;
  nodes: GraphNode[];
  edges: GraphEdge[];
  dimmed: Set<string>;
  selectedId: string;
  showRelated: boolean;
  onSelect: (id: string) => void;
  onClear: () => void;
};

const pointTone: Record<string, string> = {
  verified: "bg-primary-600",
  reviewing: "bg-accent-500",
  draft: "bg-foreground-300",
};

export default function GraphCanvas({
  width,
  height,
  nodes,
  edges,
  dimmed,
  selectedId,
  showRelated,
  onSelect,
  onClear,
}: GraphCanvasProps) {
  const treeEdges = edges.filter((edge) => edge.kind === "tree");
  const relatedEdges = edges.filter((edge) => edge.kind === "related");

  return (
    <div className="relative" style={{ width, height }} onClick={onClear} role="presentation">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        {treeEdges.map((edge) => {
          const faded = dimmed.has(edge.from) || dimmed.has(edge.to);
          const active = edge.from === selectedId || edge.to === selectedId;
          return (
            <path
              key={edge.id}
              d={edge.path}
              fill="none"
              strokeWidth={active ? 1.6 : 1}
              strokeDasharray={active ? undefined : "3 3"}
              className={`${faded ? "opacity-20" : active ? "opacity-100" : "opacity-70"} stroke-foreground-950/35 transition-opacity`}
            />
          );
        })}

        {showRelated
          ? relatedEdges.map((edge) => {
              const faded = dimmed.has(edge.from) || dimmed.has(edge.to);
              const active = edge.from === selectedId || edge.to === selectedId;
              return (
                <path
                  key={edge.id}
                  d={edge.path}
                  fill="none"
                  strokeWidth={active ? 1.8 : 1.2}
                  strokeDasharray="5 4"
                  className={`${faded ? "opacity-10" : active ? "opacity-90" : "opacity-45"} stroke-primary-600 transition-opacity`}
                />
              );
            })
          : null}
      </svg>

      {nodes.map((node) => {
        const faded = dimmed.has(node.id);
        const active = node.id === selectedId;
        const base = "absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-all";
        const style = {
          left: node.x,
          top: node.y,
        };

        if (node.kind === "domain") {
          return (
            <button
              key={node.id}
              type="button"
              style={style}
              title={node.label}
              onClick={(event) => {
                event.stopPropagation();
                onSelect(node.id);
              }}
              className={`${base} flex h-9 w-[150px] items-center gap-2 rounded-sm border border-foreground-950 bg-foreground-950 px-2.5 text-left ${
                faded ? "opacity-25" : "opacity-100"
              } ${active ? "ring-2 ring-primary-500/40" : ""} hover:bg-foreground-900`}
            >
              <span className="h-3.5 w-[3px] shrink-0 bg-primary-500" />
              <span className="min-w-0 flex-1 truncate font-heading text-[12.5px] text-background-50">
                {node.label}
              </span>
            </button>
          );
        }

        if (node.kind === "topic") {
          return (
            <button
              key={node.id}
              type="button"
              style={style}
              title={`${node.label} · ${node.topic?.desc ?? ""}`}
              onClick={(event) => {
                event.stopPropagation();
                onSelect(node.id);
              }}
              className={`${base} flex h-8 w-[128px] items-center gap-1.5 rounded-sm border bg-background-50 px-2 text-left ${
                active
                  ? "border-primary-600 bg-primary-50 ring-2 ring-primary-500/25"
                  : "border-foreground-950/30 hover:border-foreground-950/60"
              } ${faded ? "opacity-25" : "opacity-100"}`}
            >
              <span
                className={`h-1.5 w-1.5 shrink-0 ${active ? "bg-primary-600" : "bg-foreground-400"}`}
              />
              <span className="min-w-0 flex-1 truncate text-[11px] text-foreground-800">
                {node.label}
              </span>
            </button>
          );
        }

        const status = node.point?.status ?? "draft";
        return (
          <button
            key={node.id}
            type="button"
            style={style}
            title={`${node.label}（${node.topic?.name ?? ""}）`}
            onClick={(event) => {
              event.stopPropagation();
              onSelect(node.id);
            }}
            className={`${base} flex h-[26px] w-[104px] items-center gap-1.5 rounded-sm border bg-background-50 px-1.5 text-left ${
              active
                ? "border-primary-600 bg-primary-50 ring-2 ring-primary-500/25"
                : "border-foreground-950/20 hover:border-foreground-950/45"
            } ${faded ? "opacity-25" : "opacity-100"}`}
          >
            <span className={`h-2.5 w-[2px] shrink-0 ${pointTone[status]}`} />
            <span className="min-w-0 flex-1 truncate text-[10.5px] leading-none text-foreground-800">
              {node.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
