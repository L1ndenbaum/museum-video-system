import { useState, useCallback, type Dispatch, type SetStateAction } from "react";
import type { Video } from "@/entities/video";
import type { Slice, KnowledgePoint, PointStatus } from "@/entities/knowledge";
import type { DemoSeed, Notify, PushActivity, NewSliceInput, NewPointInput } from "./contracts";
import { nowLabel } from "@/shared/lib/format";

export function useDemoKnowledge(
  seed: DemoSeed,
  setVideos: Dispatch<SetStateAction<Video[]>>,
  notify: Notify,
  pushActivity: PushActivity,
) {
  const [points, setPoints] = useState<KnowledgePoint[]>(seed.points);
  const [slices, setSlices] = useState<Slice[]>(seed.slices);
  const addSlice = useCallback(
    (input: NewSliceInput) => {
      const slice: Slice = {
        id: crypto.randomUUID(),
        videoId: input.videoId,
        pointId: input.pointId,
        title: input.title,
        startTime: input.startTime,
        endTime: input.endTime,
        createdBy: "陆知微",
        createdAt: nowLabel(),
      };
      setSlices((prev) => [slice, ...prev]);
      setVideos((prev) =>
        prev.map((item) =>
          item.id === input.videoId
            ? {
                ...item,
                segments: Math.max(item.segments, 1),
                status: item.status === "pending" ? "reviewing" : item.status,
                catalogScore: Math.min(100, item.catalogScore + 6),
                updatedAt: nowLabel(),
              }
            : item,
        ),
      );
      const targetPoint = points.find((point) => point.id === input.pointId);
      if (targetPoint) {
        const topicOfPoint = targetPoint.topicId;
        setPoints((prev) =>
          prev.map((point) =>
            point.id === input.pointId
              ? {
                  ...point,
                  refs: [
                    ...point.refs,
                    {
                      videoId: input.videoId,
                      start: input.startTime,
                      end: input.endTime,
                      kind: "主讲" as const,
                    },
                  ],
                  updatedAt: nowLabel(),
                }
              : point,
          ),
        );
        setVideos((prev) =>
          prev.map((item) =>
            item.id === input.videoId && !item.topics.includes(topicOfPoint)
              ? { ...item, topics: [...item.topics, topicOfPoint] }
              : item,
          ),
        );
      }
      pushActivity("生成了知识点切片", input.title, "ri-scissors-cut-line");
      notify(targetPoint ? `切片已挂载到「${targetPoint.name}」` : "知识切片已生成");
    },
    [notify, points, pushActivity, setVideos],
  );

  const deleteSlice = useCallback(
    (id: string) => {
      const target = slices.find((item) => item.id === id);
      setSlices((prev) => prev.filter((item) => item.id !== id));
      if (target) {
        setPoints((prev) =>
          prev.map((point) =>
            point.id === target.pointId
              ? {
                  ...point,
                  refs: point.refs.filter(
                    (ref) => !(ref.videoId === target.videoId && ref.start === target.startTime),
                  ),
                }
              : point,
          ),
        );
      }
      notify("切片已移除", "info");
    },
    [notify, slices],
  );

  const addPoint = useCallback(
    (input: NewPointInput) => {
      const point: KnowledgePoint = {
        id: crypto.randomUUID(),
        topicId: input.topicId,
        name: input.name,
        type: input.type,
        definition: input.definition,
        tags: input.tags,
        status: "draft",
        confidence: 0,
        refs: [],
        relatedIds: [],
        source: "手工创建",
        updatedAt: nowLabel(),
      };
      setPoints((prev) => [point, ...prev]);
      pushActivity("新建了知识点", input.name, "ri-node-tree");
      notify("知识点已创建，等待挂载视频片段");
    },
    [notify, pushActivity],
  );

  const updatePoint = useCallback(
    (id: string, patch: Partial<KnowledgePoint>) => {
      setPoints((prev) =>
        prev.map((point) =>
          point.id === id ? { ...point, ...patch, updatedAt: nowLabel() } : point,
        ),
      );
      notify("知识点已更新");
    },
    [notify],
  );

  const setPointStatus = useCallback(
    (id: string, status: PointStatus) => {
      setPoints((prev) =>
        prev.map((point) =>
          point.id === id
            ? {
                ...point,
                status,
                confidence:
                  status === "verified" ? Math.max(point.confidence, 88) : point.confidence,
                updatedAt: nowLabel(),
              }
            : point,
        ),
      );
      notify(
        status === "verified" ? "知识点已校验入库，可进入数据集" : "知识点已退回待审校",
        status === "verified" ? "success" : "info",
      );
    },
    [notify],
  );

  const linkRef = useCallback(
    (videoId: string, pointId: string, start: string, end: string) => {
      const target = points.find((point) => point.id === pointId);
      const pointName = target?.name ?? "";
      const topicId = target?.topicId ?? "";
      setPoints((prev) =>
        prev.map((point) => {
          if (point.id !== pointId) return point;
          if (point.refs.some((ref) => ref.videoId === videoId && ref.start === start))
            return point;
          return {
            ...point,
            refs: [...point.refs, { videoId, start, end, kind: "主讲" as const }],
            updatedAt: nowLabel(),
          };
        }),
      );
      setVideos((prev) =>
        prev.map((item) =>
          item.id === videoId
            ? {
                ...item,
                topics:
                  topicId && !item.topics.includes(topicId)
                    ? [...item.topics, topicId]
                    : item.topics,
                catalogScore: Math.min(100, item.catalogScore + 5),
                updatedAt: nowLabel(),
              }
            : item,
        ),
      );
      notify(pointName ? `已绑定到「${pointName}」` : "视频片段已绑定");
    },
    [notify, points, setVideos],
  );

  const removeRef = useCallback(
    (pointId: string, videoId: string, start: string) => {
      setPoints((prev) =>
        prev.map((point) =>
          point.id === pointId
            ? {
                ...point,
                refs: point.refs.filter((ref) => !(ref.videoId === videoId && ref.start === start)),
              }
            : point,
        ),
      );
      notify("视频片段已解绑", "info");
    },
    [notify],
  );

  const removeVideoReferences = useCallback((id: string) => {
    setSlices((prev) => prev.filter((item) => item.videoId !== id));
    setPoints((prev) =>
      prev.map((point) => ({ ...point, refs: point.refs.filter((ref) => ref.videoId !== id) })),
    );
  }, []);
  return {
    points,
    slices,
    addSlice,
    deleteSlice,
    addPoint,
    updatePoint,
    setPointStatus,
    linkRef,
    removeRef,
    removeVideoReferences,
  };
}
