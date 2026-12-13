import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  Check,
  Copy,
  Flame,
  Languages,
  Loader2,
  MessageSquare,
  Star,
  User,
  X,
} from 'lucide-react';
import type { HotItem } from '../types';
import {
  CATEGORY_META,
  extractDomain,
  formatCompactNumber,
  formatRelativeTime,
  getHeatStyle,
  SOURCE_META,
} from '../utils/format';

interface DetailDrawerProps {
  item: HotItem | null;
  isTranslating?: boolean;
  onClose: () => void;
  isBookmarked: boolean;
  onToggleBookmark: (id: string) => void;
  onSelectTag: (tag: string) => void;
}

export function DetailDrawer({
  item,
  isTranslating = false,
  onClose,
  isBookmarked,
  onToggleBookmark,
  onSelectTag,
}: DetailDrawerProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;

  const heat = getHeatStyle(item.heatScore);
  const srcMeta = SOURCE_META[item.source];
  const catMeta = CATEGORY_META[item.category];
  const isEnglishSource = item.lang === 'en';
  const hasZhTitle = Boolean(item.titleZh && item.titleZh !== item.title);
  const hasZhSummary = Boolean(item.summaryZh && item.summaryZh !== item.summary);

  const handleCopyMarkdown = async () => {
    const titleLine =
      isEnglishSource && hasZhTitle ? `${item.titleZh}（${item.title}）` : item.title;
    const summaryLine =
      isEnglishSource && hasZhSummary
        ? `中文摘要：${item.summaryZh}\n  原文摘要：${item.summary}`
        : item.summary;
    const md = `- **[${titleLine}](${item.url})**（${item.sourceLabel} · 🔥 ${item.heatScore}°）\n  ${summaryLine}`;
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="热点双语详情抽屉"
      onClick={onClose}
    >
      <div
        className="relative h-full w-full max-w-2xl overflow-y-auto bg-[#f7f5f0] dark:bg-[#0e1017] border-l border-black/10 dark:border-white/10 p-6 sm:p-8 shadow-2xl flex flex-col justify-between"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-black/8 dark:border-white/8">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${srcMeta.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${srcMeta.dotClass}`} />
                {item.sourceLabel}
              </span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                {catMeta.label}
              </span>
              {isEnglishSource ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/12 border border-indigo-500/25 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                  <Languages className="h-3 w-3" />
                  英文源 · 中英对照
                </span>
              ) : (
                <span className="rounded-full bg-cyan-500/12 border border-cyan-500/25 px-2 py-0.5 text-[11px] font-medium text-cyan-700 dark:text-cyan-300">
                  中文原源
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭详情"
              className="rounded-xl p-2 text-zinc-500 hover:bg-black/5 dark:hover:bg-white/10 hover:text-zinc-900 dark:hover:text-white transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Heat Banner */}
          <div className="mt-5 rounded-xl surface-elevated p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold tracking-wide text-zinc-500 dark:text-zinc-400">
                热点综合指数
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono-code text-xs font-bold ${heat.pillClass}`}
              >
                <Flame className="h-3.5 w-3.5" />
                {item.heatScore}° · {heat.label}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${heat.barClass}`}
                style={{ width: `${item.heatScore}%` }}
              />
            </div>
          </div>

          {/* Title (Bilingual) */}
          <div className="mt-5">
            <h2 className="font-display text-xl sm:text-2xl font-bold leading-snug text-zinc-900 dark:text-white">
              {hasZhTitle ? item.titleZh : item.title}
            </h2>
            {isEnglishSource && hasZhTitle && (
              <p className="mt-2 rounded-lg bg-black/[0.03] dark:bg-white/[0.04] border border-black/6 dark:border-white/8 px-3 py-2 text-sm font-medium text-zinc-600 dark:text-zinc-300 leading-snug">
                <span className="mr-2 inline-block rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono-code text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                  英文原标题
                </span>
                {item.title}
              </p>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono-code text-xs text-zinc-500 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <User className="h-3.5 w-3.5" />
              {item.author}
            </span>
            <span>·</span>
            <span>{extractDomain(item.url)}</span>
            <span>·</span>
            <span>{formatRelativeTime(item.publishedAt)}</span>
          </div>

          {/* Engagement Metrics Grid */}
          {(item.metrics.points !== undefined ||
            item.metrics.stars !== undefined ||
            item.metrics.comments !== undefined ||
            item.metrics.reactions !== undefined) && (
            <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {item.metrics.points !== undefined && (
                <div className="rounded-xl surface-card p-3">
                  <div className="text-[11px] text-zinc-400">社区热度分</div>
                  <div className="mt-1 font-display text-lg font-bold text-orange-500">
                    ▲ {formatCompactNumber(item.metrics.points)}
                  </div>
                </div>
              )}
              {item.metrics.stars !== undefined && (
                <div className="rounded-xl surface-card p-3">
                  <div className="text-[11px] text-zinc-400">GitHub 星标</div>
                  <div className="mt-1 flex items-center gap-1 font-display text-lg font-bold text-amber-500">
                    <Star className="h-4 w-4" />
                    {formatCompactNumber(item.metrics.stars)}
                  </div>
                </div>
              )}
              {item.metrics.comments !== undefined && (
                <div className="rounded-xl surface-card p-3">
                  <div className="text-[11px] text-zinc-400">讨论评论数</div>
                  <div className="mt-1 flex items-center gap-1 font-display text-lg font-bold text-zinc-800 dark:text-zinc-100">
                    <MessageSquare className="h-4 w-4 text-zinc-400" />
                    {formatCompactNumber(item.metrics.comments)}
                  </div>
                </div>
              )}
              {item.metrics.reactions !== undefined && (
                <div className="rounded-xl surface-card p-3">
                  <div className="text-[11px] text-zinc-400">社区点赞</div>
                  <div className="mt-1 font-display text-lg font-bold text-rose-500">
                    ♥ {formatCompactNumber(item.metrics.reactions)}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Bilingual Summary / Abstract */}
          <div className="mt-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold tracking-wide text-zinc-500 dark:text-zinc-400">
                {isEnglishSource ? '摘要中英对照阅读' : '内容摘要'}
              </h3>
              {isTranslating && (
                <span className="inline-flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  正在实时翻译为中文…
                </span>
              )}
            </div>

            {isEnglishSource ? (
              <div className="grid grid-cols-1 gap-3">
                {/* Chinese Translation Card */}
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] dark:bg-amber-500/[0.07] p-4">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                    <span>中文译文</span>
                  </div>
                  <p className="text-sm sm:text-[15px] leading-relaxed text-zinc-800 dark:text-zinc-100">
                    {hasZhSummary
                      ? item.summaryZh
                      : isTranslating
                        ? '正在生成流畅中文译文，请稍候…'
                        : '暂未获取到中文译文，可直接参考下方英文原文。'}
                  </p>
                </div>

                {/* English Original Card */}
                <div className="rounded-xl surface-card p-4">
                  <div className="mb-1.5 flex items-center gap-1.5 font-mono-code text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                    <span>ENGLISH ORIGINAL</span>
                  </div>
                  <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                    {item.summary}
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl surface-card p-4">
                <p className="text-sm sm:text-[15px] leading-relaxed text-zinc-700 dark:text-zinc-200">
                  {item.summary}
                </p>
              </div>
            )}
          </div>

          {/* Tags */}
          <div className="mt-6">
            <h3 className="text-xs font-semibold tracking-wide text-zinc-500 dark:text-zinc-400 mb-2">
              相关话题标签
            </h3>
            <div className="flex flex-wrap gap-2">
              {item.tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => {
                    onSelectTag(tag);
                    onClose();
                  }}
                  className="rounded-lg bg-black/[0.05] dark:bg-white/[0.07] px-3 py-1 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-amber-500 hover:text-zinc-950 transition cursor-pointer"
                >
                  #{tag}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Sticky Bottom Actions */}
        <div className="mt-8 pt-4 border-t border-black/8 dark:border-white/8 flex flex-wrap items-center gap-2.5">
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-amber-500 px-4 py-2.5 text-sm font-semibold text-white dark:text-zinc-950 hover:opacity-90 transition"
          >
            前往原文链接
            <ArrowUpRight className="h-4 w-4" />
          </a>

          {item.discussionUrl && item.discussionUrl !== item.url && (
            <a
              href={item.discussionUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-black/12 dark:border-white/12 px-3.5 py-2.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:border-amber-500/45 transition"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              社区讨论
            </a>
          )}

          <button
            type="button"
            onClick={() => onToggleBookmark(item.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition cursor-pointer ${
              isBookmarked
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'border-black/12 dark:border-white/12 text-zinc-700 dark:text-zinc-200 hover:border-amber-500/45'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
            {isBookmarked ? '已收藏' : '收藏'}
          </button>

          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="inline-flex items-center gap-1.5 rounded-xl border border-black/12 dark:border-white/12 px-3.5 py-2.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:border-amber-500/45 transition cursor-pointer"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? '已复制' : '复制引用'}
          </button>
        </div>
      </div>
    </div>
  );
}
