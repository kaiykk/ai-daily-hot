import type { CategoryId, SourceId } from '../types';

export function formatRelativeTime(isoDate: string): string {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return '刚刚';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return '刚刚';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}分钟前`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}小时前`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}天前`;
  return new Date(isoDate).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
}

export function formatCompactNumber(n?: number): string {
  if (n === undefined || n === null) return '';
  if (n >= 10000) return `${(n / 10000).toFixed(1)}万`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export const CATEGORY_META: Record<
  CategoryId,
  { label: string; shortLabel: string; accent: string }
> = {
  models: {
    label: '模型与实验室',
    shortLabel: '模型',
    accent: 'text-amber-400',
  },
  agents: {
    label: '智能体与工具',
    shortLabel: '智能体',
    accent: 'text-cyan-400',
  },
  opensource: {
    label: '开源项目',
    shortLabel: '开源',
    accent: 'text-emerald-400',
  },
  research: {
    label: '前沿论文',
    shortLabel: '论文',
    accent: 'text-rose-400',
  },
  industry: {
    label: '行业与融资',
    shortLabel: '行业',
    accent: 'text-violet-400',
  },
};

export const SOURCE_META: Record<
  SourceId,
  { label: string; short: string; badgeClass: string; dotClass: string }
> = {
  qbitai: {
    label: '量子位',
    short: '量子位',
    badgeClass:
      'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border-cyan-500/25',
    dotClass: 'bg-cyan-500',
  },
  hackernews: {
    label: 'Hacker News',
    short: 'HN',
    badgeClass:
      'bg-orange-500/12 text-orange-600 dark:text-orange-300 border-orange-500/25',
    dotClass: 'bg-orange-500',
  },
  github: {
    label: 'GitHub 开源',
    short: 'GitHub',
    badgeClass:
      'bg-slate-500/12 text-slate-700 dark:text-slate-200 border-slate-500/25',
    dotClass: 'bg-slate-400',
  },
  arxiv: {
    label: 'arXiv 论文',
    short: 'arXiv',
    badgeClass:
      'bg-rose-500/12 text-rose-600 dark:text-rose-300 border-rose-500/25',
    dotClass: 'bg-rose-500',
  },
  techcrunch: {
    label: 'TechCrunch AI',
    short: 'TechCrunch',
    badgeClass:
      'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    dotClass: 'bg-emerald-500',
  },
  verge: {
    label: 'The Verge AI',
    short: 'The Verge',
    badgeClass:
      'bg-fuchsia-500/12 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/25',
    dotClass: 'bg-fuchsia-500',
  },
  devto: {
    label: 'DEV.to 社区',
    short: 'DEV.to',
    badgeClass:
      'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
    dotClass: 'bg-sky-500',
  },
};

export function getHeatStyle(score: number): {
  label: string;
  pillClass: string;
  barClass: string;
} {
  if (score >= 90) {
    return {
      label: '爆热',
      pillClass:
        'bg-gradient-to-r from-orange-500/20 to-rose-500/20 text-orange-600 dark:text-orange-300 border-orange-500/35',
      barClass: 'from-amber-400 via-orange-500 to-rose-500',
    };
  }
  if (score >= 80) {
    return {
      label: '高热',
      pillClass:
        'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
      barClass: 'from-amber-400 to-orange-500',
    };
  }
  if (score >= 70) {
    return {
      label: '热门',
      pillClass:
        'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
      barClass: 'from-teal-400 to-emerald-500',
    };
  }
  return {
    label: '上升',
    pillClass:
      'bg-zinc-500/10 text-zinc-600 dark:text-zinc-300 border-zinc-500/20',
    barClass: 'from-zinc-400 to-zinc-500',
  };
}
