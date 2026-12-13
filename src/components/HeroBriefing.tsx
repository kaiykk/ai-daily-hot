import {
  ArrowUpRight,
  Bookmark,
  Flame,
  Languages,
  Radio,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { DailyDigest, DisplayLangMode, HotItem, SourceStatus } from '../types';
import {
  extractDomain,
  formatCompactNumber,
  formatRelativeTime,
  getHeatStyle,
  SOURCE_META,
} from '../utils/format';

interface HeroBriefingProps {
  topStory: HotItem | null;
  digest: DailyDigest;
  sources: SourceStatus[];
  totalItems: number;
  activeTag: string | null;
  displayLang: DisplayLangMode;
  onSelectTag: (tag: string | null) => void;
  onSearchEntity: (entity: string) => void;
  onOpenDetail: (item: HotItem) => void;
  isBookmarked: boolean;
  onToggleBookmark: (id: string) => void;
}

export function HeroBriefing({
  topStory,
  digest,
  sources,
  totalItems,
  activeTag,
  displayLang,
  onSelectTag,
  onSearchEntity,
  onOpenDetail,
  isBookmarked,
  onToggleBookmark,
}: HeroBriefingProps) {
  const activeSourceCount = sources.filter((s) => s.ok && s.count > 0).length;

  const isEnglishSource = topStory?.lang === 'en';
  const showBilingual = isEnglishSource && displayLang === 'bilingual';
  const primaryTitle = topStory
    ? displayLang === 'original'
      ? topStory.title
      : topStory.titleZh || topStory.title
    : '';
  const primarySummary = topStory
    ? displayLang === 'original'
      ? topStory.summary
      : topStory.summaryZh || topStory.summary
    : '';

  return (
    <section
      aria-label="今日头条热点与每日 AI 脉搏简报"
      className="grid grid-cols-1 lg:grid-cols-12 gap-5"
    >
      {/* Left: #1 Hottest AI Story Spotlight */}
      {topStory && (
        <article className="lg:col-span-7 relative overflow-hidden rounded-2xl surface-card p-6 sm:p-7 flex flex-col justify-between shadow-sm">
          <div
            className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-gradient-to-br from-amber-500/20 via-orange-500/12 to-rose-500/5 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-500 to-rose-500 px-2.5 py-1 text-[11px] font-bold tracking-wide text-white shadow-sm">
                  <Flame className="h-3.5 w-3.5" />
                  #1 今日最热
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                    SOURCE_META[topStory.source].badgeClass
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${SOURCE_META[topStory.source].dotClass}`}
                  />
                  {topStory.sourceLabel}
                </span>
                {isEnglishSource ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/12 border border-indigo-500/25 px-2 py-0.5 text-[10px] font-medium text-indigo-700 dark:text-indigo-300">
                    <Languages className="h-3 w-3" />
                    英文源·中英对照
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full bg-cyan-500/12 border border-cyan-500/25 px-2 py-0.5 text-[10px] font-medium text-cyan-700 dark:text-cyan-300">
                    中文原源
                  </span>
                )}
              </div>

              <div
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono-code text-xs font-bold ${
                  getHeatStyle(topStory.heatScore).pillClass
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
                {topStory.heatScore}° 热度
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenDetail(topStory)}
              className="group text-left block w-full cursor-pointer"
            >
              <h2 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-zinc-900 dark:text-white leading-snug group-hover:text-amber-600 dark:group-hover:text-amber-300 transition">
                {primaryTitle}
              </h2>
              {showBilingual && topStory.titleZh && topStory.titleZh !== topStory.title && (
                <p className="mt-1.5 text-sm font-medium text-zinc-500 dark:text-zinc-400 leading-snug">
                  <span className="mr-1.5 inline-block rounded bg-black/[0.06] dark:bg-white/[0.08] px-1.5 py-0.2 font-mono-code text-[10px] font-semibold uppercase text-zinc-500 dark:text-zinc-400">
                    EN
                  </span>
                  {topStory.title}
                </p>
              )}
            </button>

            <div className="mt-3.5 space-y-2">
              <p className="text-sm sm:text-[15px] leading-relaxed text-zinc-700 dark:text-zinc-200 line-clamp-3">
                {primarySummary}
              </p>
              {showBilingual && topStory.summaryZh && topStory.summaryZh !== topStory.summary && (
                <p className="border-l-2 border-amber-500/35 pl-3 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400 line-clamp-2">
                  {topStory.summary}
                </p>
              )}
            </div>

            {/* Tags */}
            <div className="mt-4 flex flex-wrap items-center gap-1.5">
              {topStory.tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onSelectTag(activeTag === tag ? null : tag)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                    activeTag === tag
                      ? 'bg-amber-500 text-zinc-950 font-semibold'
                      : 'bg-black/[0.04] dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-300 hover:bg-amber-500/15 hover:text-amber-700 dark:hover:text-amber-300'
                  }`}
                >
                  #{tag}
                </button>
              ))}
            </div>
          </div>

          <div className="relative mt-6 pt-4 border-t border-black/6 dark:border-white/8 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-code text-xs text-zinc-500 dark:text-zinc-400">
              <span>{extractDomain(topStory.url)}</span>
              <span>·</span>
              <span>{formatRelativeTime(topStory.publishedAt)}</span>
              {topStory.metrics.points !== undefined && (
                <>
                  <span>·</span>
                  <span>{formatCompactNumber(topStory.metrics.points)} 赞</span>
                </>
              )}
              {topStory.metrics.stars !== undefined && (
                <>
                  <span>·</span>
                  <span>★ {formatCompactNumber(topStory.metrics.stars)}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleBookmark(topStory.id)}
                aria-label={isBookmarked ? '取消收藏' : '收藏头条'}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                  isBookmarked
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'border-black/10 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:border-amber-500/40'
                }`}
              >
                <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
                {isBookmarked ? '已收藏' : '收藏'}
              </button>

              <button
                type="button"
                onClick={() => onOpenDetail(topStory)}
                className="inline-flex items-center gap-1 rounded-xl border border-black/10 dark:border-white/10 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-amber-500/40 transition cursor-pointer"
              >
                双语详情
              </button>

              <a
                href={topStory.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 dark:bg-white px-3.5 py-1.5 text-xs font-semibold text-white dark:text-zinc-950 hover:opacity-90 transition"
              >
                阅读原文
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </article>
      )}

      {/* Right: Daily Pulse Briefing & Hot Clusters */}
      <aside className="lg:col-span-5 rounded-2xl surface-card p-6 flex flex-col justify-between shadow-sm">
        <div>
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-500" />
              <h2 className="font-display text-sm font-bold tracking-wide text-zinc-800 dark:text-zinc-100">
                每日 AI 脉搏简报
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 font-mono-code text-[11px] text-zinc-500 dark:text-zinc-400">
              <Radio className="h-3 w-3 text-emerald-500" />
              {activeSourceCount}/{sources.length} 信息源 · {totalItems} 条信号
            </span>
          </div>

          <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-200 bg-amber-500/[0.07] dark:bg-amber-500/[0.08] border border-amber-500/20 rounded-xl px-3.5 py-3">
            {digest.headlineInsight}
          </p>

          {/* Trending Topics */}
          <div className="mt-4">
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-zinc-500 dark:text-zinc-400">
                <TrendingUp className="h-3 w-3 text-amber-500" />
                热门话题（点击筛选）
              </span>
              {activeTag && (
                <button
                  type="button"
                  onClick={() => onSelectTag(null)}
                  className="text-[11px] text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  清除 #{activeTag}
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {digest.trendingTags.slice(0, 8).map((t) => {
                const selected = activeTag === t.tag;
                return (
                  <button
                    key={t.tag}
                    type="button"
                    onClick={() => onSelectTag(selected ? null : t.tag)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                      selected
                        ? 'border-amber-500 bg-amber-500 text-zinc-950 font-semibold'
                        : 'border-black/8 dark:border-white/10 bg-black/[0.025] dark:bg-white/[0.035] text-zinc-700 dark:text-zinc-200 hover:border-amber-500/45'
                    }`}
                  >
                    <span>{t.tag}</span>
                    <span
                      className={`font-mono-code text-[10px] ${
                        selected ? 'text-zinc-900/80' : 'text-zinc-400 dark:text-zinc-500'
                      }`}
                    >
                      {t.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Mentioned AI Labs / Entities */}
        {digest.trendingEntities.length > 0 && (
          <div className="mt-5 pt-4 border-t border-black/6 dark:border-white/8">
            <span className="block text-[11px] font-semibold tracking-wide text-zinc-500 dark:text-zinc-400 mb-2">
              高频提及机构与模型
            </span>
            <div className="flex flex-wrap gap-1.5">
              {digest.trendingEntities.slice(0, 7).map((entity) => (
                <button
                  key={entity.name}
                  type="button"
                  onClick={() => onSearchEntity(entity.name)}
                  className="inline-flex items-center gap-1 rounded-md bg-black/[0.04] dark:bg-white/[0.05] px-2 py-1 text-xs text-zinc-700 dark:text-zinc-300 hover:bg-amber-500/15 hover:text-amber-700 dark:hover:text-amber-300 transition cursor-pointer"
                >
                  <span className="font-medium">{entity.name}</span>
                  <span className="font-mono-code text-[10px] text-zinc-400">
                    ×{entity.mentions}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>
    </section>
  );
}
