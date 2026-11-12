export type VideoStatus = "transcribing" | "pending" | "reviewing" | "published";

export type AssetTier = "research" | "public" | "commercial";

export type Video = {
  id: string;
  title: string;
  cover: string;
  duration: number;
  status: VideoStatus;
  tier: AssetTier;
  seriesId: string;
  episode: number;
  lecturer: string;
  topics: string[];
  segments: number;
  catalogScore: number;
  owner: string;
  updatedAt: string;
  tags: string[];
  sizeMb: number;
};

export type Series = {
  id: string;
  code: string;
  name: string;
  subtitle: string;
  lecturer: string;
  dept: string;
  year: string;
  episodes: number;
  domainId: string;
  desc: string;
  cover: string;
};

export type TagDimension = {
  id: string;
  name: string;
  code: string;
  hint: string;
  values: string[];
};

export type TranscriptLine = {
  id: string;
  time: string;
  speaker: string;
  text: string;
  tag: string;
  correction?: { from: string; to: string };
};
export type CatalogOutlineItem = {
  id: string;
  time: string;
  title: string;
  summary: string;
};

export type CatalogKeyPoint = {
  id: string;
  time: string;
  quote: string;
  note: string;
};

export type CatalogSuggestion = {
  pointId: string;
  start: string;
  end: string;
  title: string;
  reason: string;
  confidence: number;
};

export type VideoCatalog = {
  videoId: string;
  overview: string;
  thesis: string;
  outline: CatalogOutlineItem[];
  keyPoints: CatalogKeyPoint[];
  suggestions: CatalogSuggestion[];
  tags: Record<string, string[]>;
};
