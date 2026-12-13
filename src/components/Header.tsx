import { useRef, useEffect } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Flame,
  Languages,
  Moon,
  RefreshCw,
  Search,
  Sun,
  X,
} from 'lucide-react';
import type { DisplayLangMode } from '../types';

interface HeaderProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  isRefreshing: boolean;
  onRefresh: () => void;
  showSavedOnly: boolean;
  onToggleSavedOnly: () => void;
  savedCount: number;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  displayLang: DisplayLangMode;
  onDisplayLangChange: (mode: DisplayLangMode) => void;
  onCopyDigest: () => void;
  digestCopied: boolean;
  lastUpdated?: string;
  liveMode?: 'live' | 'offline-fallback';
}

export function Header({
  searchQuery,
  onSearchChange,
  isRefreshing,
  onRefresh,
  showSavedOnly,
  onToggleSavedOnly,
  savedCount,
  theme,
  onToggleTheme,
  displayLang,
  onDisplayLangChange,
  onCopyDigest,
  digestCopied,
  lastUpdated,
  liveMode = 'live',
}: HeaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const todayFormatted = new Date().toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  });

  return (
    <header className="sticky top-0 z-30 border-b border-black/8 dark:border-white/8 bg-[#f7f5f0]/88 dark:bg-[#090a0f]/88 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 via-orange-500 to-rose-600 text-white shadow-lg shadow-orange-500/25">
              <Flame className="h-5 w-5" strokeWidth={2.3} />
              <span
                className={`absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full ring-2 ring-[#f7f5f0] dark:ring-[#090a0f] ${
                  liveMode === 'live' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
                aria-hidden="true"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-white leading-none">
                  AI 每日热点
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-500/12 border border-emerald-500/25 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-emerald-700 dark:text-emerald-300">
                  {liveMode === 'live' ? '实时雷达' : '离线缓存'}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                {todayFormatted}
                {lastUpdated ? ` · 同步于 ${lastUpdated}` : ''}
              </p>
            </div>
          </div>

          {/* Search */}
          <div className="order-3 w-full md:order-2 md:w-auto md:flex-1 md:max-w-sm lg:max-w-md">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="搜索 AI 模型、论文、开源项目、公司（支持中英文）…"
                aria-label="搜索 AI 每日热点"
                className="w-full rounded-xl border border-black/10 dark:border-white/10 bg-white/80 dark:bg-white/[0.04] pl-10 pr-14 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none focus:ring-2 focus:ring-amber-500/20 transition"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="清空搜索"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-zinc-700 dark:hover:text-zinc-200 transition cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <kbd className="pointer-events-none hidden sm:inline-flex absolute right-3 top-1/2 -translate-y-1/2 items-center rounded border border-black/10 dark:border-white/12 px-1.5 py-0.5 font-mono-code text-[10px] text-zinc-400">
                  /
                </kbd>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="order-2 md:order-3 flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Bilingual Mode Switch */}
            <div
              className="inline-flex items-center rounded-xl border border-black/10 dark:border-white/10 bg-white/75 dark:bg-white/[0.04] p-0.5"
              role="group"
              aria-label="阅读语言模式"
              title="切换英文信息源阅读模式：中英对照 / 仅中文 / 仅原文"
            >
              <Languages className="hidden xl:block h-3.5 w-3.5 ml-2 mr-1 text-amber-500" />
              {(
                [
                  { id: 'bilingual', label: '中英对照' },
                  { id: 'zh', label: '仅中文' },
                  { id: 'original', label: '原文' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onDisplayLangChange(opt.id)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-medium transition cursor-pointer ${
                    displayLang === opt.id
                      ? 'bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 font-semibold shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onCopyDigest}
              title="复制今日 Top 10 AI 热点 Markdown 日报"
              className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 dark:border-white/10 bg-white/75 dark:bg-white/[0.04] px-2.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-amber-500/40 hover:text-amber-700 dark:hover:text-amber-300 transition cursor-pointer"
            >
              {digestCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  <span className="hidden lg:inline">已复制日报</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">复制日报</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleSavedOnly}
              aria-pressed={showSavedOnly}
              title="查看我的收藏"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition cursor-pointer ${
                showSavedOnly
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'border-black/10 dark:border-white/10 bg-white/75 dark:bg-white/[0.04] text-zinc-700 dark:text-zinc-200 hover:border-amber-500/40'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${showSavedOnly ? 'fill-current' : ''}`} />
              <span className="hidden lg:inline">收藏</span>
              {savedCount > 0 && (
                <span className="rounded-full bg-amber-500/20 px-1.5 py-0.2 font-mono-code text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                  {savedCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              title="立即从全部实时信息源刷新"
              className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-amber-500 px-3 py-2 text-xs font-semibold text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-amber-400 disabled:opacity-60 transition shadow-sm cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{isRefreshing ? '同步中…' : '同步'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`切换到${theme === 'dark' ? '浅色' : '深色'}主题`}
              title={`切换到${theme === 'dark' ? '浅色' : '深色'}模式`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-black/10 dark:border-white/10 bg-white/75 dark:bg-white/[0.04] text-zinc-600 dark:text-zinc-300 hover:text-amber-600 dark:hover:text-amber-300 transition cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
