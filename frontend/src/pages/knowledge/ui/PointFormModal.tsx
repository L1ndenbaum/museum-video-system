import { useState } from "react";
import type { KnowledgeDomain, KnowledgePoint, KnowledgeTopic } from "@/entities/knowledge";
import type { TagDimension } from "@/features/catalog-workspace";
import type { NewPointInput } from "@/features/catalog-workspace";
import {
  Field,
  Modal,
  ghostButton,
  inputClass,
  primaryButton,
  selectClass,
} from "@/shared/ui/primitives";
import { pointTypeList } from "@/entities/knowledge";

type PointFormModalProps = {
  open: boolean;
  domains: KnowledgeDomain[];
  topics: KnowledgeTopic[];
  tagDimensions: TagDimension[];
  defaultTopicId: string;
  onClose: () => void;
  onCreate: (values: NewPointInput) => void;
};

function PointFormModalForm({
  open,
  domains,
  topics,
  tagDimensions,
  defaultTopicId,
  onClose,
  onCreate,
}: PointFormModalProps) {
  const [name, setName] = useState("");
  const [topicId, setTopicId] = useState(defaultTopicId || topics[0]?.id || "");
  const [type, setType] = useState<KnowledgePoint["type"]>("概念");
  const [definition, setDefinition] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [customTag, setCustomTag] = useState("");
  const [dimensionId, setDimensionId] = useState(tagDimensions[0]?.id ?? "");
  const [error, setError] = useState("");

  const activeTopic = topics.find((topic) => topic.id === topicId);
  const activeDomain = domains.find((domain) => domain.id === activeTopic?.domainId);
  const activeDimension = tagDimensions.find((dimension) => dimension.id === dimensionId);

  const toggleTag = (value: string) => {
    setTags((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value],
    );
  };

  const addCustomTag = () => {
    const value = customTag.trim();
    if (!value) return;
    setTags((prev) => (prev.includes(value) ? prev : [...prev, value]));
    setCustomTag("");
  };

  const handleSubmit = () => {
    if (!name.trim()) {
      setError("请填写知识点名称");
      return;
    }
    if (!topicId) {
      setError("请选择所属知识单元");
      return;
    }
    if (!definition.trim()) {
      setError("请填写知识点定义，后续应用会直接引用这段文字");
      return;
    }
    onCreate({ name: name.trim(), topicId, type, definition: definition.trim(), tags });
    onClose();
  };

  return (
    <Modal
      open={open}
      title="新建知识点"
      description="知识点是知识体系里可以被单独引用的最小单元，创建后可挂载多段影像。"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={ghostButton}>
            取消
          </button>
          <button type="button" onClick={handleSubmit} className={primaryButton}>
            创建知识点
          </button>
        </>
      }
    >
      <div className="space-y-3.5">
        <Field label="知识点名称">
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={40}
            placeholder="例如：范线为什么是工序的指纹"
            className={inputClass}
          />
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field
            label="所属知识单元"
            hint={activeDomain ? `知识域：${activeDomain.name}` : undefined}
          >
            <select
              value={topicId}
              onChange={(event) => setTopicId(event.target.value)}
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
          <Field label="知识点类型">
            <select
              value={type}
              onChange={(event) => setType(event.target.value as KnowledgePoint["type"])}
              className={selectClass}
            >
              {pointTypeList.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="定义" hint="写成可以独立成段、被应用直接引用的解释，不超过 500 字">
          <textarea
            value={definition}
            onChange={(event) => setDefinition(event.target.value)}
            rows={4}
            maxLength={500}
            placeholder="例如：范线是外范接缝在器物表面留下的凸起，不是瑕疵，而是判断铸造工序的依据。"
            className={`${inputClass} resize-none leading-relaxed`}
          />
          <span className="mt-1 block text-right font-label text-[11px] text-foreground-400">
            {definition.length} / 500
          </span>
        </Field>

        <div>
          <p className="mb-1.5 text-xs font-medium text-foreground-700">标准标签</p>
          <div className="flex flex-wrap gap-1">
            {tagDimensions.map((dimension) => (
              <button
                key={dimension.id}
                type="button"
                onClick={() => setDimensionId(dimension.id)}
                className={`cursor-pointer whitespace-nowrap rounded-md border px-2 py-1 text-[11px] transition-colors ${
                  dimension.id === dimensionId
                    ? "border-primary-300 bg-primary-50 text-primary-700"
                    : "border-foreground-950/15 text-foreground-600 hover:bg-background-100"
                }`}
              >
                {dimension.name}
              </button>
            ))}
          </div>
          {activeDimension ? (
            <>
              <p className="mt-1.5 text-[11px] leading-relaxed text-foreground-400">
                {activeDimension.hint}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {activeDimension.values.map((value) => {
                  const picked = tags.includes(value);
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => toggleTag(value)}
                      className={`cursor-pointer whitespace-nowrap rounded border px-2 py-0.5 text-[11px] transition-colors ${
                        picked
                          ? "border-primary-400 bg-primary-100 text-primary-800"
                          : "border-foreground-950/15 bg-background-50 text-foreground-600 hover:bg-background-100"
                      }`}
                    >
                      {value}
                    </button>
                  );
                })}
              </div>
            </>
          ) : null}

          <div className="mt-2 flex items-center gap-2">
            <input
              type="text"
              value={customTag}
              onChange={(event) => setCustomTag(event.target.value)}
              placeholder="补充自定义标签"
              className={`${inputClass} h-8 text-xs`}
            />
            <button
              type="button"
              onClick={addCustomTag}
              className={`${ghostButton} h-8 shrink-0 px-2.5 py-1 text-xs`}
            >
              添加
            </button>
          </div>

          {tags.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className="flex cursor-pointer items-center gap-1 rounded bg-background-100 px-1.5 py-0.5 text-[11px] text-foreground-700 transition-colors hover:bg-secondary-50 hover:text-secondary-700"
                >
                  {tag}
                  <i aria-hidden="true" className="ri-close-line text-[11px] leading-none" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {error ? (
          <p className="rounded-lg border border-secondary-300 bg-secondary-50 px-3 py-2 text-xs text-secondary-700">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
export default function PointFormModal(props: PointFormModalProps) {
  return props.open ? <PointFormModalForm key={props.defaultTopicId} {...props} /> : null;
}
