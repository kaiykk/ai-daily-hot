export type SourceId =
  | 'qbitai'
  | 'hackernews'
  | 'github'
  | 'arxiv'
  | 'techcrunch'
  | 'verge'
  | 'devto';

export type CategoryId =
  | 'models'
  | 'agents'
  | 'opensource'
  | 'research'
  | 'industry';

export type DisplayLangMode = 'bilingual' | 'zh' | 'original';

export interface HotItemMetrics {
  points?: number;
  comments?: number;
  stars?: number;
  forks?: number;
  reactions?: number;
  readingTime?: number;
  language?: string;
}

export interface HotItem {
  id: string;
  title: string;
  titleZh?: string;
  lang: 'zh' | 'en';
  url: string;
  discussionUrl?: string;
  source: SourceId;
  sourceLabel: string;
  category: CategoryId;
  summary: string;
  summaryZh?: string;
  author: string;
  publishedAt: string;
  heatScore: number;
  metrics: HotItemMetrics;
  tags: string[];
  isBreaking?: boolean;
}

export interface SourceStatus {
  id: SourceId;
  label: string;
  ok: boolean;
  count: number;
  latencyMs: number;
  error?: string;
}

export interface TrendingTag {
  tag: string;
  count: number;
  avgHeat: number;
}

export interface TrendingEntity {
  name: string;
  mentions: number;
}

export interface DailyDigest {
  headlineInsight: string;
  trendingTags: TrendingTag[];
  trendingEntities: TrendingEntity[];
  categoryCounts: Record<CategoryId, number>;
  topStoryId: string | null;
  markdownDigest: string;
}

export interface HotFeedResponse {
  generatedAt: string;
  mode: 'live' | 'offline-fallback';
  totalItems: number;
  sources: SourceStatus[];
  digest: DailyDigest;
  items: HotItem[];
  cache: {
    hit: boolean;
    ageSeconds: number;
    ttlSeconds: number;
  };
}

export type SortMode = 'heat' | 'latest' | 'discussed' | 'popular';
export type TimeWindow = '24h' | '7d' | 'all';
export type ViewMode = 'cards' | 'compact';
