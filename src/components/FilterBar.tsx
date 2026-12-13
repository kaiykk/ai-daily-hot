import {
  Clock,
  Flame,
  LayoutGrid,
  List,
  MessageSquare,
  RotateCcw,
  Star,
} from 'lucide-react';
import type { CategoryId, SortMode, SourceId, TimeWindow, ViewMode } from '../types';
import { CATEGORY_META, SOURCE_META } from '../utils/format';

interface FilterBarProps {
  selectedCategory: CategoryId | 'all';
  onSelectCategory: (cat: CategoryId | 'all') => void;
  categoryCounts: Record<CategoryId, number>;
  totalCount: number;
  selectedSource: SourceId | 'all';
  onSelectSource: (src: SourceId | 'all') => void;
  sortMode: SortMode;
  onSortChange: (sort: SortMode) => void;
  timeWindow: TimeWindow;
  onTimeWindowChange: (win: TimeWindow) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  filteredCount: number;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
}

const CATEGORIES: Array<CategoryId | 'all'> = [
  'all',
  'models',
  'agents',
  'opensource',
  'research',
  'industry',
];

const SOURCES: Array<SourceId | 'all'> = [
  'all',
  'qbitai',
  'hackernews',
  'github',
  'arxiv',
  'techcrunch',
  'verge',
  'devto',
];

export function FilterBar({
  selectedCategory,
  onSelectCategory,
  categoryCounts,
  totalCount,
  selectedSource,
  onSelectSource,
  sortMode,
  onSortChange,
  timeWindow,
  onTimeWindowChange,
  viewMode,
  onViewModeChange,
  filteredCount,
  hasActiveFilters,
  onResetFilters,
}: FilterBarProps) {
  return (
    <section
      aria-label="热点筛选与视图控制"
      className="rounded-2xl surface-card p-3.5 sm:p-4 space-y-3.5 shadow-sm"
    >
      {/* Row 1: Categories + Sort/View Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="AI 热点分类"
          className="flex flex-wrap items-center gap-1.5"
        >
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            const count = cat === 'all' ? totalCount : categoryCounts[cat] || 0;
            const label = cat === 'all' ? '全部热点' : CATEGORY_META[cat].label;
            return (
              <button
                key={cat}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onSelectCategory(cat)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 shadow-sm'
                    : 'bg-black/[0.035] dark:bg-white/[0.045] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.07] dark:hover:bg-white/[0.08]'
                }`}
              >
                <span>{label}</span>
                <span
                  className={`font-mono-code text-[10px] ${
                    active
                      ? 'text-white/75 dark:text-zinc-900/75'
                      : 'text-zinc-400 dark:text-zinc-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right Controls: Time, Sort, View */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Time Window */}
          <div className="inline-flex rounded-xl border border-black/8 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.025] p-0.5">
            {(
              [
                { id: '24h', label: '24小时' },
                { id: '7d', label: '7天' },
                { id: 'all', label: '全部' },
              ] as const
            ).map((win) => (
              <button
                key={win.id}
                type="button"
                onClick={() => onTimeWindowChange(win.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                  timeWindow === win.id
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                {win.label}
              </button>
            ))}
          </div>

          {/* Sort Mode */}
          <div className="inline-flex rounded-xl border border-black/8 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.025] p-0.5">
            {(
              [
                { id: 'heat', label: '最热', icon: Flame },
                { id: 'latest', label: '最新', icon: Clock },
                { id: 'discussed', label: '热议', icon: MessageSquare },
                { id: 'popular', label: '高赞', icon: Star },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => onSortChange(id)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                  sortMode === id
                    ? 'bg-white dark:bg-zinc-800 text-amber-600 dark:text-amber-300 shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                <Icon className="h-3 w-3" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>

          {/* View Mode */}
          <div className="inline-flex rounded-xl border border-black/8 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.025] p-0.5">
            <button
              type="button"
              onClick={() => onViewModeChange('cards')}
              aria-label="卡片视图"
              title="双语卡片视图"
              className={`rounded-lg p-1.5 transition cursor-pointer ${
                viewMode === 'cards'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('compact')}
              aria-label="紧凑雷达列表视图"
              title="紧凑雷达列表"
              className={`rounded-lg p-1.5 transition cursor-pointer ${
                viewMode === 'compact'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800'
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Source Pills + Count & Reset */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-black/6 dark:border-white/6">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-zinc-400 mr-1">信息源：</span>
          {SOURCES.map((src) => {
            const active = selectedSource === src;
            return (
              <button
                key={src}
                type="button"
                onClick={() => onSelectSource(src)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                  active
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'border-black/8 dark:border-white/8 text-zinc-600 dark:text-zinc-400 hover:border-black/20 dark:hover:border-white/20 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {src !== 'all' && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${SOURCE_META[src].dotClass}`}
                  />
                )}
                {src === 'all' ? '全部来源' : SOURCE_META[src].short}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
            共显示 <strong className="font-mono-code text-zinc-800 dark:text-zinc-200">{filteredCount}</strong> 条热点
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 transition cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              重置筛选
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
