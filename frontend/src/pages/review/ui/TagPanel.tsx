import type { TagDimension, Video } from "@/features/catalog-workspace";
import { ghostButton } from "@/shared/ui/primitives";
import { cn } from "@/shared/lib/cn";

type TagPanelProps = {
  video: Video;
  dimensions: TagDimension[];
  recommended: Record<string, string[]>;
  onChange: (tags: string[]) => void;
  onNextStep: () => void;
};

export default function TagPanel({
  video,
  dimensions,
  recommended,
  onChange,
  onNextStep,
}: TagPanelProps) {
  const selected = new Set(video.tags);
  const recommendedValues = dimensions.flatMap((dimension) => recommended[dimension.id] ?? []);
  const adoptedCount = recommendedValues.filter((value) => selected.has(value)).length;
  const allAdopted = recommendedValues.length > 0 && adoptedCount === recommendedValues.length;
  const coverage =
    recommendedValues.length === 0
      ? 0
      : Math.round((adoptedCount / recommendedValues.length) * 100);

  const toggle = (value: string) => {
    if (selected.has(value)) {
      onChange(video.tags.filter((tag) => tag !== value));
      return;
    }
    onChange([...video.tags, value]);
  };

  const adoptAll = () => {
    const merged = [...video.tags];
    recommendedValues.forEach((value) => {
      if (!merged.includes(value)) merged.push(value);
    });
    onChange(merged);
  };

  return (
    <div className="space-y-4">
      <div className="rounded border border-border bg-muted/60 px-3.5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-notice text-background">
              <i aria-hidden="true" className="ri-price-tag-3-line text-xs leading-none" />
            </span>
            <p className="text-[0.82rem] text-foreground">
              {recommendedValues.length > 0 ? (
                <>
                  AI 候选{" "}
                  <span className="font-label font-medium text-foreground">
                    {recommendedValues.length}
                  </span>{" "}
                  个，已采纳{" "}
                  <span className="font-label font-medium text-foreground">{adoptedCount}</span> 个
                  <span className="ml-1.5 text-muted-foreground">
                    · 本讲共选 {video.tags.length} 项
                  </span>
                </>
              ) : (
                <>
                  本讲已选{" "}
                  <span className="font-label font-medium text-foreground">
                    {video.tags.length}
                  </span>{" "}
                  个标准标签
                </>
              )}
            </p>
          </div>
          {recommendedValues.length > 0 ? (
            <button
              type="button"
              onClick={adoptAll}
              disabled={allAdopted}
              className={cn(
                `${ghostButton} px-2.5 py-1 text-[12px]`,
                allAdopted
                  ? "border-primary/30 bg-primary/10 text-primary opacity-100 disabled:cursor-default"
                  : "",
              )}
            >
              <i
                aria-hidden="true"
                className={`${allAdopted ? "ri-check-line" : "ri-magic-line"} text-xs leading-none`}
              />
              {allAdopted ? "已全部采纳" : "采纳全部推荐"}
            </button>
          ) : null}
        </div>
        {recommendedValues.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex min-w-[140px] flex-1 items-center gap-2">
              <span className="h-1 flex-1 overflow-hidden rounded bg-border">
                <span
                  className="block h-full rounded bg-notice transition-all"
                  style={{ width: `${coverage}%` }}
                />
              </span>
              <span className="whitespace-nowrap font-label text-[11px] text-muted-foreground">
                推荐采纳 {coverage}%
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <span aria-hidden="true" className="h-2 w-2 rounded-sm bg-primary" />
                已选
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-sm border border-notice/60 bg-notice/15"
                />
                AI 推荐
              </span>
            </div>
          </div>
        ) : null}
      </div>

      <div className="space-y-3">
        {dimensions.map((dimension) => {
          const picks = recommended[dimension.id] ?? [];
          const pickedCount = dimension.values.filter((value) => selected.has(value)).length;
          return (
            <section key={dimension.id} className="rounded border border-border p-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <h3 className="font-heading text-[0.86rem] text-foreground">{dimension.name}</h3>
                  <span className="font-label text-[11px] uppercase tracking-wider text-muted-foreground">
                    {dimension.code}
                  </span>
                  {picks.length > 0 ? (
                    <span className="whitespace-nowrap rounded border border-notice/40 bg-notice/10 px-1.5 py-0.5 text-[11px] text-notice">
                      推荐 {picks.length}
                    </span>
                  ) : null}
                </div>
                <span
                  className={cn(
                    "font-label text-[11px]",
                    pickedCount > 0 ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  {pickedCount} 已选
                </span>
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                {dimension.hint}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {dimension.values.map((value) => {
                  const active = selected.has(value);
                  const isPicked = picks.includes(value);
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggle(value)}
                      className={cn(
                        "flex cursor-pointer items-center gap-1 whitespace-nowrap rounded border px-2.5 py-1 text-[12px] transition-colors",
                        active
                          ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
                          : isPicked
                            ? "border-notice/45 bg-notice/10 text-notice hover:border-notice hover:bg-notice/20"
                            : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-primary",
                      )}
                    >
                      {isPicked && !active ? (
                        <i
                          aria-hidden="true"
                          className="ri-sparkling-line text-[11px] leading-none"
                        />
                      ) : null}
                      {value}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded bg-muted px-3.5 py-2.5">
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          标签仅取自标准词表，保障跨系列聚合、知识点检索与数据集导出的一致性。
        </p>
        <button
          type="button"
          onClick={onNextStep}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-xs font-medium text-primary transition-colors hover:text-primary/80"
        >
          下一步：知识切片
          <i aria-hidden="true" className="ri-arrow-right-line text-sm leading-none" />
        </button>
      </div>
    </div>
  );
}
