import {
  ArrowUpRight,
  Bookmark,
  CheckCircle2,
  Flame,
  GitFork,
  Heart,
  Languages,
  MessageSquare,
  Star,
} from 'lucide-react';
import type { DisplayLangMode, HotItem, ViewMode } from '../types';
import {
  CATEGORY_META,
  extractDomain,
  formatCompactNumber,
  formatRelativeTime,
  getHeatStyle,
  SOURCE_META,
} from '../utils/format';

interface HotFeedCardProps {
  item: HotItem;
  rank: number;
  viewMode: ViewMode;
  displayLang: DisplayLangMode;
  isBookmarked: boolean;
  isRead: boolean;
  activeTag: string | null;
  onToggleBookmark: (id: string) => void;
  onSelectTag: (tag: string | null) => void;
  onOpenDetail: (item: HotItem) => void;
}

export function HotFeedCard({
  item,
  rank,
  viewMode,
  displayLang,
  isBookmarked,
  isRead,
  activeTag,
  onToggleBookmark,
  onSelectTag,
  onOpenDetail,
}: HotFeedCardProps) {
  const heat = getHeatStyle(item.heatScore);
  const srcMeta = SOURCE_META[item.source];
  const catMeta = CATEGORY_META[item.category];
  const domain = extractDomain(item.url);

  const isEnglishSource = item.lang === 'en';
  const hasZhTitle = Boolean(item.titleZh && item.titleZh !== item.title);
  const hasZhSummary = Boolean(item.summaryZh && item.summaryZh !== item.summary);

  const showBilingual = isEnglishSource && displayLang === 'bilingual';
  const primaryTitle =
    displayLang === 'original' ? item.title : item.titleZh || item.title;
  const primarySummary =
    displayLang === 'original' ? item.summary : item.summaryZh || item.summary;

  const rankBadgeClass =
    rank === 1
      ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-zinc-950 shadow-sm shadow-amber-500/30'
      : rank === 2
        ? 'bg-gradient-to-br from-orange-400 to-rose-500 text-white'
        : rank === 3
          ? 'bg-gradient-to-br from-amber-600 to-amber-700 text-white'
          : 'bg-black/[0.05] dark:bg-white/[0.06] text-zinc-500 dark:text-zinc-400';

  if (viewMode === 'compact') {
    return (
      <article
        className={`group flex flex-wrap sm:flex-nowrap items-center gap-3 rounded-xl surface-card px-3.5 py-2.5 hover:border-amber-500/40 transition ${
          isRead ? 'opacity-75' : ''
        }`}
      >
        <div
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono-code text-xs font-bold ${rankBadgeClass}`}
        >
          {String(rank).padStart(2, '0')}
        </div>

        <div
          className={`shrink-0 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono-code text-[11px] font-semibold ${heat.pillClass}`}
        >
          <Flame className="h-3 w-3" />
          {item.heatScore}°
        </div>

        <span
          className={`shrink-0 hidden md:inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${srcMeta.badgeClass}`}
        >
          {srcMeta.short}
        </span>

        <button
          type="button"
          onClick={() => onOpenDetail(item)}
          className="min-w-0 flex-1 text-left cursor-pointer"
        >
          <h3 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-amber-600 dark:group-hover:text-amber-300 transition">
            {primaryTitle}
          </h3>
          {showBilingual && hasZhTitle && (
            <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
              <span className="font-mono-code text-[10px] mr-1 opacity-75">EN</span>
              {item.title}
            </p>
          )}
        </button>

        <div className="flex items-center gap-2.5 shrink-0 ml-auto font-mono-code text-[11px] text-zinc-500 dark:text-zinc-400">
          {item.metrics.points !== undefined && (
            <span>▲ {formatCompactNumber(item.metrics.points)}</span>
          )}
          {item.metrics.stars !== undefined && (
            <span>★ {formatCompactNumber(item.metrics.stars)}</span>
          )}
          {item.metrics.reactions !== undefined && (
            <span>♥ {formatCompactNumber(item.metrics.reactions)}</span>
          )}
          <span className="hidden sm:inline">{formatRelativeTime(item.publishedAt)}</span>

          <button
            type="button"
            onClick={() => onToggleBookmark(item.id)}
            aria-label={isBookmarked ? '取消收藏' : '收藏条目'}
            className={`rounded-md p-1 transition cursor-pointer ${
              isBookmarked ? 'text-amber-500' : 'text-zinc-400 hover:text-amber-500'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
          </button>

          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`打开原文 ${primaryTitle}`}
            className="rounded-md p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </article>
    );
  }

  return (
    <article
      className={`group relative flex flex-col justify-between rounded-2xl surface-card p-5 hover:border-amber-500/45 hover:shadow-md hover:shadow-amber-500/[0.04] transition ${
        isRead ? 'opacity-80' : ''
      }`}
    >
      <div>
        {/* Top Row: Rank, Source, Category, Heat */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex h-6 min-w-6 items-center justify-center rounded-lg px-1.5 font-mono-code text-[11px] font-bold ${rankBadgeClass}`}
            >
              #{rank}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${srcMeta.badgeClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${srcMeta.dotClass}`} />
              {srcMeta.short}
            </span>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {catMeta.shortLabel}
            </span>
            {isEnglishSource ? (
              <span
                className="inline-flex items-center gap-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 px-1.5 py-0.5 font-mono-code text-[10px] text-indigo-600 dark:text-indigo-300"
                title="英文信息源 · 已提供中英对照"
              >
                <Languages className="h-2.5 w-2.5" />
                EN
              </span>
            ) : (
              <span className="rounded-full bg-cyan-500/10 border border-cyan-500/20 px-1.5 py-0.5 text-[10px] text-cyan-700 dark:text-cyan-300">
                中文
              </span>
            )}
            {item.isBreaking && (
              <span className="rounded-full bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-300">
                突发
              </span>
            )}
          </div>

          <div
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono-code text-[11px] font-bold ${heat.pillClass}`}
            title={`综合热度指数：${item.heatScore}/100（${heat.label}）`}
          >
            <Flame className="h-3 w-3" />
            {item.heatScore}°
          </div>
        </div>

        {/* Heat Meter Micro-Bar */}
        <div className="h-1 w-full rounded-full bg-black/[0.05] dark:bg-white/[0.06] overflow-hidden mb-3.5">
          <div
            className={`h-full rounded-full bg-gradient-to-r ${heat.barClass}`}
            style={{ width: `${Math.max(12, item.heatScore)}%` }}
          />
        </div>

        {/* Title (Bilingual for EN sources) */}
        <button
          type="button"
          onClick={() => onOpenDetail(item)}
          className="text-left block w-full cursor-pointer"
        >
          <h3 className="font-display text-[16px] font-bold leading-snug text-zinc-900 dark:text-zinc-50 group-hover:text-amber-600 dark:group-hover:text-amber-300 transition line-clamp-2">
            {primaryTitle}
          </h3>
          {showBilingual && hasZhTitle && (
            <p className="mt-1 text-xs font-medium leading-snug text-zinc-500 dark:text-zinc-400 line-clamp-2">
              {item.title}
            </p>
          )}
        </button>

        {/* Summary (Bilingual paired for EN sources) */}
        <div className="mt-2.5 space-y-1.5">
          <p className="text-xs sm:text-[13px] leading-relaxed text-zinc-700 dark:text-zinc-300 line-clamp-3">
            {primarySummary}
          </p>
          {showBilingual && hasZhSummary && (
            <p className="border-l-2 border-black/10 dark:border-white/12 pl-2.5 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400 line-clamp-2">
              {item.summary}
            </p>
          )}
        </div>

        {/* Tags */}
        <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
          {item.tags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onSelectTag(activeTag === tag ? null : tag)}
              className={`rounded-md px-2 py-0.5 text-[10px] font-medium transition cursor-pointer ${
                activeTag === tag
                  ? 'bg-amber-500 text-zinc-950 font-semibold'
                  : 'bg-black/[0.04] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-300 hover:bg-amber-500/15 hover:text-amber-700 dark:hover:text-amber-300'
              }`}
            >
              #{tag}
            </button>
          ))}
          {item.metrics.language && (
            <span className="rounded-md bg-sky-500/10 border border-sky-500/20 px-2 py-0.5 font-mono-code text-[10px] text-sky-700 dark:text-sky-300">
              {item.metrics.language}
            </span>
          )}
        </div>
      </div>

      {/* Footer Metrics + Actions */}
      <div className="mt-4 pt-3 border-t border-black/6 dark:border-white/7 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono-code text-[11px] text-zinc-500 dark:text-zinc-400 min-w-0">
          {item.metrics.points !== undefined && (
            <span className="inline-flex items-center gap-0.5 text-orange-600 dark:text-orange-300">
              ▲ {formatCompactNumber(item.metrics.points)}
            </span>
          )}
          {item.metrics.stars !== undefined && (
            <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-300">
              <Star className="h-3 w-3" />
              {formatCompactNumber(item.metrics.stars)}
            </span>
          )}
          {item.metrics.forks !== undefined && item.metrics.forks > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <GitFork className="h-3 w-3" />
              {formatCompactNumber(item.metrics.forks)}
            </span>
          )}
          {item.metrics.reactions !== undefined && (
            <span className="inline-flex items-center gap-0.5 text-rose-500 dark:text-rose-300">
              <Heart className="h-3 w-3" />
              {formatCompactNumber(item.metrics.reactions)}
            </span>
          )}
          {item.metrics.comments !== undefined && (
            <span className="inline-flex items-center gap-0.5">
              <MessageSquare className="h-3 w-3" />
              {formatCompactNumber(item.metrics.comments)}
            </span>
          )}
          <span className="truncate max-w-[115px]">{domain}</span>
          <span>· {formatRelativeTime(item.publishedAt)}</span>
          {isRead && (
            <span
              className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400"
              title="已查看"
            >
              <CheckCircle2 className="h-3 w-3" />
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onToggleBookmark(item.id)}
            aria-label={isBookmarked ? '取消收藏' : '收藏'}
            className={`rounded-lg p-1.5 transition cursor-pointer ${
              isBookmarked
                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                : 'text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-amber-500'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
          </button>

          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`打开原文 ${primaryTitle}`}
            className="inline-flex items-center gap-1 rounded-lg bg-black/[0.045] dark:bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-amber-500 hover:text-zinc-950 transition"
          >
            原文
            <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>
      </div>
    </article>
  );
}
