import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Bookmark, RefreshCw, Sparkles } from 'lucide-react';
import type {
  CategoryId,
  DisplayLangMode,
  HotFeedResponse,
  HotItem,
  SortMode,
  SourceId,
  TimeWindow,
  ViewMode,
} from './types';
import { Header } from './components/Header';
import { HeroBriefing } from './components/HeroBriefing';
import { FilterBar } from './components/FilterBar';
import { HotFeedCard } from './components/HotFeedCard';
import { DetailDrawer } from './components/DetailDrawer';
import { SourceHealthFooter } from './components/SourceHealthFooter';

const STORAGE_BOOKMARKS = 'ai-daily-hot:bookmarks';
const STORAGE_READ = 'ai-daily-hot:read';
const STORAGE_THEME = 'ai-daily-hot:theme';
const STORAGE_VIEW = 'ai-daily-hot:view';
const STORAGE_LANG_MODE = 'ai-daily-hot:display-lang';

function loadStringSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed) : new Set();
  } catch {
    return new Set();
  }
}

export function App() {
  const [feed, setFeed] = useState<HotFeedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all'>('all');
  const [selectedSource, setSelectedSource] = useState<SourceId | 'all'>('all');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>('heat');
  const [timeWindow, setTimeWindow] = useState<TimeWindow>('all');
  const [showSavedOnly, setShowSavedOnly] = useState(false);

  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const saved = localStorage.getItem(STORAGE_VIEW);
    return saved === 'compact' ? 'compact' : 'cards';
  });

  const [displayLang, setDisplayLang] = useState<DisplayLangMode>(() => {
    const saved = localStorage.getItem(STORAGE_LANG_MODE);
    if (saved === 'zh' || saved === 'original') return saved;
    return 'bilingual';
  });

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem(STORAGE_THEME);
    return saved === 'light' ? 'light' : 'dark';
  });

  const [bookmarks, setBookmarks] = useState<Set<string>>(() => loadStringSet(STORAGE_BOOKMARKS));
  const [readIds, setReadIds] = useState<Set<string>>(() => loadStringSet(STORAGE_READ));
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [translatingIds, setTranslatingIds] = useState<Set<string>>(new Set());
  const [digestCopied, setDigestCopied] = useState(false);

  const requestedTranslationIds = useRef<Set<string>>(new Set());

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(STORAGE_THEME, theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(STORAGE_VIEW, viewMode);
  }, [viewMode]);

  useEffect(() => {
    localStorage.setItem(STORAGE_LANG_MODE, displayLang);
  }, [displayLang]);

  const fetchFeed = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) {
      setIsRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    requestedTranslationIds.current.clear();

    try {
      const res = await fetch(`/api/hot${forceRefresh ? '?refresh=1' : ''}`);
      if (!res.ok) throw new Error(`接口返回状态码 ${res.status}`);
      const data: HotFeedResponse = await res.json();
      setFeed(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : '无法连接到 AI 每日热点服务');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchFeed(false);
  }, [fetchFeed]);

  const requestOnDemandTranslations = useCallback(async (targets: HotItem[]) => {
    const pending = targets.filter(
      (item) =>
        item.lang === 'en' &&
        (!item.titleZh || !item.summaryZh) &&
        !requestedTranslationIds.current.has(item.id)
    );
    if (pending.length === 0) return;

    const batch = pending.slice(0, 10);
    for (const item of batch) requestedTranslationIds.current.add(item.id);
    setTranslatingIds((prev) => {
      const next = new Set(prev);
      batch.forEach((b) => next.add(b.id));
      return next;
    });

    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: batch.map((b) => ({
            id: b.id,
            source: b.source,
            title: b.title,
            summary: b.summary,
          })),
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      const map = data?.translations || {};
      setFeed((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((item) => {
            const tr = map[item.id];
            if (!tr) return item;
            return {
              ...item,
              titleZh: tr.titleZh || item.titleZh,
              summaryZh: tr.summaryZh || item.summaryZh,
            };
          }),
        };
      });
    } catch {
      // ignore transient translation error
    } finally {
      setTranslatingIds((prev) => {
        const next = new Set(prev);
        batch.forEach((b) => next.delete(b.id));
        return next;
      });
    }
  }, []);

  const toggleBookmark = useCallback((id: string) => {
    setBookmarks((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      localStorage.setItem(STORAGE_BOOKMARKS, JSON.stringify([...next]));
      return next;
    });
  }, []);

  const handleOpenDetail = useCallback(
    (item: HotItem) => {
      setInspectedId(item.id);
      setReadIds((prev) => {
        if (prev.has(item.id)) return prev;
        const next = new Set(prev);
        next.add(item.id);
        localStorage.setItem(STORAGE_READ, JSON.stringify([...next].slice(-200)));
        return next;
      });
      if (item.lang === 'en' && (!item.titleZh || !item.summaryZh)) {
        void requestOnDemandTranslations([item]);
      }
    },
    [requestOnDemandTranslations]
  );

  const handleCopyDigest = useCallback(async () => {
    if (!feed?.digest?.markdownDigest) return;
    try {
      await navigator.clipboard.writeText(feed.digest.markdownDigest);
      setDigestCopied(true);
      setTimeout(() => setDigestCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }, [feed]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedCategory !== 'all' ||
    selectedSource !== 'all' ||
    Boolean(activeTag) ||
    showSavedOnly ||
    timeWindow !== 'all';

  const resetFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedSource('all');
    setActiveTag(null);
    setShowSavedOnly(false);
    setTimeWindow('all');
  }, []);

  const filteredItems = useMemo(() => {
    if (!feed) return [];
    const q = searchQuery.trim().toLowerCase();
    const nowMs = Date.now();
    const windowMs =
      timeWindow === '24h'
        ? 24 * 3600 * 1000
        : timeWindow === '7d'
          ? 7 * 24 * 3600 * 1000
          : Infinity;

    const list = feed.items.filter((item) => {
      if (showSavedOnly && !bookmarks.has(item.id)) return false;
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (selectedSource !== 'all' && item.source !== selectedSource) return false;
      if (activeTag && !item.tags.includes(activeTag)) return false;

      if (windowMs !== Infinity) {
        const ageMs = nowMs - new Date(item.publishedAt).getTime();
        if (ageMs > windowMs) return false;
      }

      if (q) {
        const hay = `${item.title} ${item.titleZh || ''} ${item.summary} ${
          item.summaryZh || ''
        } ${item.author} ${item.sourceLabel} ${item.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortMode === 'latest') {
        return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
      }
      if (sortMode === 'discussed') {
        return (b.metrics.comments || 0) - (a.metrics.comments || 0) || b.heatScore - a.heatScore;
      }
      if (sortMode === 'popular') {
        const scoreA =
          (a.metrics.stars || 0) + (a.metrics.points || 0) * 5 + (a.metrics.reactions || 0) * 8;
        const scoreB =
          (b.metrics.stars || 0) + (b.metrics.points || 0) * 5 + (b.metrics.reactions || 0) * 8;
        return scoreB - scoreA || b.heatScore - a.heatScore;
      }
      return b.heatScore - a.heatScore;
    });
  }, [
    feed,
    searchQuery,
    selectedCategory,
    selectedSource,
    activeTag,
    showSavedOnly,
    bookmarks,
    timeWindow,
    sortMode,
  ]);

  // Automatically hydrate translations for the top 12 visible filtered English items
  useEffect(() => {
    if (displayLang === 'original' || filteredItems.length === 0) return;
    const topVisibleUntranslated = filteredItems
      .slice(0, 12)
      .filter((i) => i.lang === 'en' && (!i.titleZh || !i.summaryZh));
    if (topVisibleUntranslated.length > 0) {
      void requestOnDemandTranslations(topVisibleUntranslated);
    }
  }, [filteredItems, displayLang, requestOnDemandTranslations]);

  const inspectedItem = useMemo(
    () => (inspectedId && feed ? feed.items.find((i) => i.id === inspectedId) || null : null),
    [inspectedId, feed]
  );

  const topStory = feed?.items[0] || null;
  const lastUpdatedLabel = feed?.generatedAt
    ? new Date(feed.generatedAt).toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : undefined;

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        isRefreshing={isRefreshing}
        onRefresh={() => fetchFeed(true)}
        showSavedOnly={showSavedOnly}
        onToggleSavedOnly={() => setShowSavedOnly((v) => !v)}
        savedCount={bookmarks.size}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        displayLang={displayLang}
        onDisplayLangChange={setDisplayLang}
        onCopyDigest={handleCopyDigest}
        digestCopied={digestCopied}
        lastUpdated={lastUpdatedLabel}
        liveMode={feed?.mode}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Error Banner */}
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-200"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>实时同步失败：{error}</span>
            </div>
            <button
              type="button"
              onClick={() => fetchFeed(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-600 transition cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              重试
            </button>
          </div>
        )}

        {/* Loading Skeleton */}
        {loading && !feed && (
          <div className="space-y-6 animate-pulse" aria-label="正在加载 AI 每日热点">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 h-72 rounded-2xl surface-card" />
              <div className="lg:col-span-5 h-72 rounded-2xl surface-card" />
            </div>
            <div className="h-24 rounded-2xl surface-card" />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-60 rounded-2xl surface-card" />
              ))}
            </div>
          </div>
        )}

        {/* Live Content */}
        {feed && (
          <>
            {!showSavedOnly && (
              <HeroBriefing
                topStory={topStory}
                digest={feed.digest}
                sources={feed.sources}
                totalItems={feed.totalItems}
                activeTag={activeTag}
                displayLang={displayLang}
                onSelectTag={setActiveTag}
                onSearchEntity={(entity) => setSearchQuery(entity)}
                onOpenDetail={handleOpenDetail}
                isBookmarked={topStory ? bookmarks.has(topStory.id) : false}
                onToggleBookmark={toggleBookmark}
              />
            )}

            {showSavedOnly && (
              <div className="flex items-center justify-between rounded-2xl surface-card px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <Bookmark className="h-5 w-5 text-amber-500 fill-current" />
                  <div>
                    <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
                      我的 AI 收藏清单
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      本地持久化保存 · 当前已收藏 {bookmarks.size} 条热点
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSavedOnly(false)}
                  className="rounded-xl border border-black/10 dark:border-white/10 px-3 py-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:border-amber-500/45 transition cursor-pointer"
                >
                  返回实时热点
                </button>
              </div>
            )}

            <FilterBar
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              categoryCounts={feed.digest.categoryCounts}
              totalCount={feed.totalItems}
              selectedSource={selectedSource}
              onSelectSource={setSelectedSource}
              sortMode={sortMode}
              onSortChange={setSortMode}
              timeWindow={timeWindow}
              onTimeWindowChange={setTimeWindow}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              filteredCount={filteredItems.length}
              hasActiveFilters={hasActiveFilters}
              onResetFilters={resetFilters}
            />

            {/* Active Tag Pill Notice */}
            {activeTag && (
              <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                <span>
                  当前按话题筛选：
                  <strong className="text-amber-600 dark:text-amber-300">#{activeTag}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTag(null)}
                  className="underline hover:text-amber-500 cursor-pointer"
                >
                  清除话题
                </button>
              </div>
            )}

            {/* Feed Grid / List */}
            {filteredItems.length === 0 ? (
              <div className="rounded-2xl surface-card p-12 text-center">
                <p className="font-display text-lg font-bold text-zinc-800 dark:text-zinc-100">
                  暂无匹配的 AI 热点信号
                </p>
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                  {showSavedOnly
                    ? '点击任意卡片上的书签图标，即可将热点加入你的个人收藏清单。'
                    : '尝试切换时间范围为“全部”，或清空当前筛选条件查看所有热点。'}
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition cursor-pointer"
                >
                  显示全部热点
                </button>
              </div>
            ) : viewMode === 'cards' ? (
              <section
                aria-label="AI 每日热点卡片列表"
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
              >
                {filteredItems.map((item, index) => (
                  <HotFeedCard
                    key={item.id}
                    item={item}
                    rank={index + 1}
                    viewMode="cards"
                    displayLang={displayLang}
                    isBookmarked={bookmarks.has(item.id)}
                    isRead={readIds.has(item.id)}
                    activeTag={activeTag}
                    onToggleBookmark={toggleBookmark}
                    onSelectTag={setActiveTag}
                    onOpenDetail={handleOpenDetail}
                  />
                ))}
              </section>
            ) : (
              <section aria-label="AI 每日热点紧凑列表" className="space-y-2">
                {filteredItems.map((item, index) => (
                  <HotFeedCard
                    key={item.id}
                    item={item}
                    rank={index + 1}
                    viewMode="compact"
                    displayLang={displayLang}
                    isBookmarked={bookmarks.has(item.id)}
                    isRead={readIds.has(item.id)}
                    activeTag={activeTag}
                    onToggleBookmark={toggleBookmark}
                    onSelectTag={setActiveTag}
                    onOpenDetail={handleOpenDetail}
                  />
                ))}
              </section>
            )}

            <SourceHealthFooter
              sources={feed.sources}
              generatedAt={feed.generatedAt}
              cacheHit={feed.cache?.hit}
              cacheAgeSeconds={feed.cache?.ageSeconds}
            />
          </>
        )}
      </main>

      <DetailDrawer
        item={inspectedItem}
        isTranslating={inspectedItem ? translatingIds.has(inspectedItem.id) : false}
        onClose={() => setInspectedId(null)}
        isBookmarked={inspectedItem ? bookmarks.has(inspectedItem.id) : false}
        onToggleBookmark={toggleBookmark}
        onSelectTag={(tag) => setActiveTag(tag)}
      />
    </div>
  );
}

export default App;
