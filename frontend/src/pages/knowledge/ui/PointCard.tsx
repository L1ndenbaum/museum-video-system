import type { KnowledgePoint, KnowledgeTopic } from "@/entities/knowledge";
import { pointStatusMeta } from "@/entities/knowledge";

type PointCardProps = {
  point: KnowledgePoint;
  topic?: KnowledgeTopic;
  active: boolean;
  onSelect: () => void;
};

export default function PointCard({ point, topic, active, onSelect }: PointCardProps) {
  const status = pointStatusMeta[point.status];
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full cursor-pointer rounded-lg border px-3.5 py-3 text-left transition-all ${
        active
          ? "border-primary-300 bg-primary-50/50 shadow-sm"
          : "border-foreground-950/15 bg-background-50 hover:border-primary-200 hover:bg-background-100/60"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 text-[11px] ${status.className}`}
            >
              <span className={`h-1 w-1 rounded ${status.dot}`} />
              {status.label}
            </span>
            <span className="rounded bg-background-100 px-1.5 py-0.5 text-[11px] text-foreground-600">
              {point.type}
            </span>
            {topic ? (
              <span className="font-label text-[11px] text-foreground-400">{topic.name}</span>
            ) : null}
          </div>
          <p className="mt-2 text-[0.84rem] font-medium leading-snug text-foreground-950">
            {point.name}
          </p>
        </div>
        <span
          className={`shrink-0 font-label text-[12px] ${point.confidence >= 85 ? "text-primary-700" : "text-foreground-500"}`}
        >
          {point.confidence}%
        </span>
      </div>

      <p className="mt-1.5 line-clamp-2 text-[12px] leading-relaxed text-foreground-500">
        {point.definition}
      </p>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {point.tags.slice(0, 3).map((tag) => (
          <span
            key={tag}
            className="rounded bg-background-100 px-1.5 py-0.5 text-[11px] text-foreground-600"
          >
            #{tag}
          </span>
        ))}
        {point.tags.length > 3 ? (
          <span className="text-[11px] text-foreground-400">+{point.tags.length - 3}</span>
        ) : null}
        <span className="ml-auto flex items-center gap-1 whitespace-nowrap font-label text-[11px] text-foreground-400">
          <i aria-hidden="true" className="ri-play-list-2-line text-[12px] leading-none" />
          {point.refs.length} 段影像
        </span>
      </div>
    </button>
  );
}
