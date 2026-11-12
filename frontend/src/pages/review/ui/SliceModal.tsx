import { useState } from "react";
import type { KnowledgeDomain, KnowledgePoint, KnowledgeTopic } from "@/entities/knowledge";
import {
  Field,
  Modal,
  ghostButton,
  inputClass,
  primaryButton,
  selectClass,
} from "@/shared/ui/primitives";

type SliceModalProps = {
  open: boolean;
  defaultTitle: string;
  defaultPointId: string;
  range: { start: string; end: string };
  domains: KnowledgeDomain[];
  topics: KnowledgeTopic[];
  points: KnowledgePoint[];
  lineCount: number;
  onClose: () => void;
  onSubmit: (values: { title: string; pointId: string }) => void;
};

function SliceModalForm({
  open,
  defaultTitle,
  defaultPointId,
  range,
  domains,
  topics,
  points,
  lineCount,
  onClose,
  onSubmit,
}: SliceModalProps) {
  const [title, setTitle] = useState(defaultTitle);
  const [topicId, setTopicId] = useState(
    points.find((point) => point.id === defaultPointId)?.topicId ?? topics[0]?.id ?? "",
  );
  const [pointId, setPointId] = useState(defaultPointId);
  const [error, setError] = useState("");

  const topicPoints = points.filter((point) => point.topicId === topicId);
  const activePoint = points.find((point) => point.id === pointId);

  const handleSubmit = () => {
    if (!title.trim()) {
      setError("请给这条切片起一个标题");
      return;
    }
    if (!pointId) {
      setError("请选择要挂载的知识点");
      return;
    }
    onSubmit({ title: title.trim(), pointId });
  };

  return (
    <Modal
      open={open}
      title="生成知识点切片"
      description={`已选择 ${lineCount} 段文本，系统会按首尾时间戳截取画面，并挂载到对应知识点。`}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={ghostButton}>
            取消
          </button>
          <button type="button" onClick={handleSubmit} className={primaryButton}>
            生成切片
          </button>
        </>
      }
    >
      <div className="space-y-3.5">
        <div className="grid grid-cols-2 gap-2 rounded-lg bg-background-100 px-3 py-2.5">
          <div>
            <p className="text-[11px] text-foreground-500">起始时间</p>
            <p className="mt-0.5 font-label text-sm text-foreground-900">{range.start || "—"}</p>
          </div>
          <div>
            <p className="text-[11px] text-foreground-500">结束时间</p>
            <p className="mt-0.5 font-label text-sm text-foreground-900">{range.end || "—"}</p>
          </div>
        </div>

        <Field label="切片标题">
          <input
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={40}
            placeholder="例如：爵和斝到底怎么区分"
            className={inputClass}
          />
        </Field>

        <Field label="挂载到知识单元">
          <select
            value={topicId}
            onChange={(event) => {
              const next = event.target.value;
              setTopicId(next);
              const first = points.find((point) => point.topicId === next);
              setPointId(first ? first.id : "");
            }}
            className={selectClass}
          >
            {domains.map((domain) => (
              <optgroup key={domain.id} label={domain.name}>
                {topics
                  .filter((topic) => topic.domainId === domain.id)
                  .map((topic) => (
                    <option key={topic.id} value={topic.id}>
                      {topic.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </Field>

        <Field
          label="具体知识点"
          hint={
            activePoint
              ? `当前状态：${activePoint.status === "verified" ? "已入库" : activePoint.status === "reviewing" ? "待校验" : "草稿"}`
              : undefined
          }
        >
          <select
            value={pointId}
            onChange={(event) => setPointId(event.target.value)}
            className={selectClass}
          >
            {topicPoints.length === 0 ? <option value="">该单元下暂无知识点</option> : null}
            {topicPoints.map((point) => (
              <option key={point.id} value={point.id}>
                {point.name}
              </option>
            ))}
          </select>
        </Field>

        {activePoint ? (
          <div className="rounded-lg border border-foreground-950/10 bg-background-100/70 px-3 py-2.5">
            <p className="text-[11px] text-foreground-500">
              该知识点当前已有 {activePoint.refs.length} 段影像证据，新切片会作为补充加入。
            </p>
            <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-foreground-700">
              {activePoint.definition}
            </p>
          </div>
        ) : null}

        {error ? (
          <p className="rounded-lg border border-secondary-300 bg-secondary-50 px-3 py-2 text-xs text-secondary-700">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
export default function SliceModal(props: SliceModalProps) {
  return props.open ? (
    <SliceModalForm
      key={props.defaultPointId + props.defaultTitle + props.range.start}
      {...props}
    />
  ) : null;
}
