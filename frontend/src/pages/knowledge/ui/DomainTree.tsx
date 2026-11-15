import type { KnowledgeDomain, KnowledgePoint, KnowledgeTopic } from "@/entities/knowledge";
import { domainTone } from "@/entities/knowledge";

type DomainTreeProps = {
  domains: KnowledgeDomain[];
  topics: KnowledgeTopic[];
  points: KnowledgePoint[];
  activeDomainId: string;
  activeTopicId: string | null;
  onSelectDomain: (id: string) => void;
  onSelectTopic: (topicId: string | null, domainId: string) => void;
};

export default function DomainTree({
  domains,
  topics,
  points,
  activeDomainId,
  activeTopicId,
  onSelectDomain,
  onSelectTopic,
}: DomainTreeProps) {
  const countOfTopic = (topicId: string) =>
    points.filter((point) => point.topicId === topicId).length;
  const countOfDomain = (domainId: string) =>
    points.filter((point) =>
      topics.some((topic) => topic.id === point.topicId && topic.domainId === domainId),
    ).length;

  const totalPoints = points.length;

  return (
    <aside className="rounded-xl border border-border bg-background">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div>
          <h2 className="font-heading text-sm text-foreground">知识域</h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {domains.length} 个域 · {topics.length} 个单元
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSelectTopic(null, "")}
          className={`cursor-pointer whitespace-nowrap rounded-md border px-2 py-1 text-[11px] transition-colors ${
            activeTopicId === null && activeDomainId === ""
              ? "border-primary/35 bg-primary/10 text-primary"
              : "border-border text-muted-foreground hover:bg-muted"
          }`}
        >
          全部 {totalPoints}
        </button>
      </div>

      <ul className="px-2 py-2">
        {domains.map((domain) => {
          const tone = domainTone[domain.tone];
          const domainTopics = topics.filter((topic) => topic.domainId === domain.id);
          const isActiveDomain = domain.id === activeDomainId;
          return (
            <li key={domain.id} className="mb-1">
              <button
                type="button"
                onClick={() => onSelectDomain(domain.id)}
                aria-expanded={isActiveDomain}
                className={`flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-2 py-2 text-left transition-colors ${
                  isActiveDomain ? "bg-muted" : "hover:bg-muted/70"
                }`}
              >
                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded ${tone.icon}`}
                >
                  <i aria-hidden="true" className={`${domain.icon} text-xs leading-none`} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.82rem] text-foreground">
                    {domain.name}
                  </span>
                  <span className="mt-0.5 block font-label text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
                    {domain.en}
                  </span>
                </span>
                <span className="mt-0.5 shrink-0 font-label text-[11px] text-muted-foreground">
                  {countOfDomain(domain.id)}
                </span>
              </button>

              {isActiveDomain ? (
                <ul className="mb-1 ml-[18px] mt-1 space-y-0.5 border-l border-border pl-2">
                  {domainTopics.map((topic) => {
                    const isActive = activeTopicId === topic.id;
                    return (
                      <li key={topic.id}>
                        <button
                          type="button"
                          onClick={() => onSelectTopic(topic.id, domain.id)}
                          className={`flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors ${
                            isActive
                              ? "bg-primary/10 text-primary"
                              : "text-muted-foreground hover:bg-muted"
                          }`}
                        >
                          <span className="min-w-0 flex-1 truncate text-[0.76rem]">
                            {topic.name}
                          </span>
                          <span
                            className={`shrink-0 font-label text-[11px] ${isActive ? "text-primary" : "text-muted-foreground"}`}
                          >
                            {countOfTopic(topic.id)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>

      <div className="border-t border-border px-4 py-3">
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          知识域用于组织讲座主题，知识单元对应一节课里的一组问题，知识点是可以被单独引用的最小单元。
        </p>
      </div>
    </aside>
  );
}
