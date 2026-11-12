import type { KnowledgeDomain, KnowledgePoint, KnowledgeTopic } from "@/entities/knowledge";

const COLUMN_WIDTH = 300;
const DOMAIN_Y = 58;
const POINT_OFFSET = 78;
const POINT_ROW_GAP = 36;

export type GraphNodeKind = "domain" | "topic" | "point";

export type GraphNode = {
  id: string;
  kind: GraphNodeKind;
  label: string;
  x: number;
  y: number;
  domainId: string;
  topicId?: string;
  point?: KnowledgePoint;
  domain?: KnowledgeDomain;
  topic?: KnowledgeTopic;
};

export type GraphEdge = {
  id: string;
  from: string;
  to: string;
  kind: "tree" | "related";
  path: string;
};

type Coordinate = { x: number; y: number };

const curvePath = (a: Coordinate, b: Coordinate) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distance = Math.hypot(dx, dy) || 1;
  const bow = Math.min(74, distance * 0.16);
  const nx = -dy / distance;
  const ny = dx / distance;
  return `M ${a.x} ${a.y} Q ${(a.x + b.x) / 2 + nx * bow} ${(a.y + b.y) / 2 + ny * bow} ${b.x} ${b.y}`;
};

const linePath = (a: Coordinate, b: Coordinate) => `M ${a.x} ${a.y} L ${b.x} ${b.y}`;

export function buildGraph(
  domains: KnowledgeDomain[],
  topics: KnowledgeTopic[],
  points: KnowledgePoint[],
): { nodes: GraphNode[]; edges: GraphEdge[]; width: number; height: number } {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const coordinate = new Map<string, Coordinate>();

  domains.forEach((domain, index) => {
    const centerX = 150 + index * COLUMN_WIDTH;

    coordinate.set(domain.id, { x: centerX, y: DOMAIN_Y });
    nodes.push({
      id: domain.id,
      kind: "domain",
      label: domain.name,
      x: centerX,
      y: DOMAIN_Y,
      domainId: domain.id,
      domain,
    });

    const domainTopics = topics.filter((topic) => topic.domainId === domain.id);
    let nextTopicY = 155;

    domainTopics.forEach((topic) => {
      const topicY = nextTopicY;
      coordinate.set(topic.id, { x: centerX, y: topicY });
      nodes.push({
        id: topic.id,
        kind: "topic",
        label: topic.name,
        x: centerX,
        y: topicY,
        domainId: domain.id,
        topic,
      });
      edges.push({
        id: `tree-${domain.id}-${topic.id}`,
        from: domain.id,
        to: topic.id,
        kind: "tree",
        path: linePath({ x: centerX, y: DOMAIN_Y }, { x: centerX, y: topicY }),
      });

      const topicPoints = points.filter((point) => point.topicId === topic.id);
      // 节点保留固定可读尺寸；依据子节点行数分配高度，避免新增知识点后重叠。
      nextTopicY += 120 + Math.ceil(topicPoints.length / 2) * POINT_ROW_GAP;
      topicPoints.forEach((point, pointIndex) => {
        const side = pointIndex % 2 === 0 ? -1 : 1;
        const row = Math.floor(pointIndex / 2);
        const pointX = centerX + side * POINT_OFFSET;
        const pointY = topicY + 54 + row * POINT_ROW_GAP;

        coordinate.set(point.id, { x: pointX, y: pointY });
        nodes.push({
          id: point.id,
          kind: "point",
          label: point.name,
          x: pointX,
          y: pointY,
          domainId: domain.id,
          topicId: topic.id,
          point,
          topic,
        });
        edges.push({
          id: `tree-${topic.id}-${point.id}`,
          from: topic.id,
          to: point.id,
          kind: "tree",
          path: linePath({ x: centerX, y: topicY }, { x: pointX, y: pointY }),
        });
      });
    });
  });

  const seen = new Set<string>();
  points.forEach((point) => {
    point.relatedIds.forEach((targetId) => {
      const from = coordinate.get(point.id);
      const to = coordinate.get(targetId);
      if (!from || !to) return;
      const key = [point.id, targetId].sort().join("|");
      if (seen.has(key)) return;
      seen.add(key);
      edges.push({
        id: `rel-${key}`,
        from: point.id,
        to: targetId,
        kind: "related",
        path: curvePath(from, to),
      });
    });
  });

  return {
    nodes,
    edges,
    width: Math.max(1, domains.length) * COLUMN_WIDTH,
    height: Math.max(680, ...nodes.map((node) => node.y + 70)),
  };
}

export function neighboursOf(pointId: string, edges: GraphEdge[]) {
  const keep = new Set<string>([pointId]);
  edges.forEach((edge) => {
    if (edge.from === pointId) keep.add(edge.to);
    if (edge.to === pointId) keep.add(edge.from);
  });
  return keep;
}
