import type {
  Video,
  Series,
  TagDimension,
  TranscriptLine,
  VideoCatalog,
  AssetTier,
} from "@/entities/video";
import type {
  Slice,
  KnowledgeDomain,
  KnowledgeTopic,
  KnowledgePoint,
  PointStatus,
} from "@/entities/knowledge";
import type { AppItem, ApiKey } from "@/entities/application";
import type { ActivityItem } from "@/entities/activity";
export type NewVideoInput = {
  title: string;
  duration: number;
  tier: AssetTier;
  seriesId: string;
  episode: number;
  lecturer: string;
  owner: string;
  tags: string[];
};

export type NewSliceInput = {
  videoId: string;
  pointId: string;
  title: string;
  startTime: string;
  endTime: string;
};

export type NewPointInput = {
  name: string;
  topicId: string;
  type: KnowledgePoint["type"];
  definition: string;
  tags: string[];
};

export type ToastTone = "success" | "info" | "error";

export type ToastState = { id: number; message: string; tone: ToastTone };

export type WorkspaceValue = {
  videos: Video[];
  slices: Slice[];
  series: Series[];
  tagDimensions: TagDimension[];
  domains: KnowledgeDomain[];
  topics: KnowledgeTopic[];
  points: KnowledgePoint[];
  apps: AppItem[];
  apiKeys: ApiKey[];
  activity: ActivityItem[];
  transcripts: Record<string, TranscriptLine[]>;
  catalogs: Record<string, VideoCatalog>;
  summaryConfirmed: Record<string, boolean>;
  storage: {
    usedGb: number;
    totalGb: number;
    transcribeMinutes: number;
    transcribeQuota: number;
    monthlyTransfer: string;
  };
  mode: "live" | "demo";
  toast: ToastState | null;
  notify: (message: string, tone?: ToastTone) => void;
  dismissToast: () => void;
  confirmSummary: (videoId: string) => void;
  setVideoTags: (videoId: string, tags: string[]) => void;
  addVideo: (input: NewVideoInput) => void;
  updateVideo: (id: string, patch: Partial<Video>) => void;
  deleteVideo: (id: string) => void;
  addSlice: (input: NewSliceInput) => void;
  deleteSlice: (id: string) => void;
  addPoint: (input: NewPointInput) => void;
  updatePoint: (id: string, patch: Partial<KnowledgePoint>) => void;
  setPointStatus: (id: string, status: PointStatus) => void;
  linkRef: (videoId: string, pointId: string, start: string, end: string) => void;
  removeRef: (pointId: string, videoId: string, start: string) => void;
  updateLineText: (videoId: string, lineId: string, text: string) => void;
  confirmCorrections: (videoId: string) => void;
  toggleApp: (id: string) => void;
  regenerateKey: (id: string) => void;
};

export type DemoSeed = Pick<
  WorkspaceValue,
  | "videos"
  | "slices"
  | "series"
  | "tagDimensions"
  | "domains"
  | "topics"
  | "points"
  | "apps"
  | "apiKeys"
  | "activity"
  | "transcripts"
  | "catalogs"
  | "storage"
>;
export type Notify = WorkspaceValue["notify"];
export type PushActivity = (action: string, target: string, icon: string) => void;
