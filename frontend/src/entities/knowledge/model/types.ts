export type Slice = {
  id: string;
  videoId: string;
  pointId: string;
  title: string;
  startTime: string;
  endTime: string;
  createdBy: string;
  createdAt: string;
};
export type KnowledgeDomain = {
  id: string;
  name: string;
  en: string;
  desc: string;
  icon: string;
  tone: "primary" | "accent" | "secondary" | "foreground";
};

export type KnowledgeTopic = {
  id: string;
  domainId: string;
  code: string;
  name: string;
  desc: string;
  cover: string;
};

export type KnowledgeRef = {
  videoId: string;
  start: string;
  end: string;
  kind: "主讲" | "修复" | "对谈" | "演示";
};

export type PointStatus = "draft" | "reviewing" | "verified";

export type KnowledgePoint = {
  id: string;
  topicId: string;
  name: string;
  type: "概念" | "工艺" | "制度" | "方法" | "事件" | "人物";
  definition: string;
  tags: string[];
  status: PointStatus;
  confidence: number;
  refs: KnowledgeRef[];
  relatedIds: string[];
  source: string;
  updatedAt: string;
};
