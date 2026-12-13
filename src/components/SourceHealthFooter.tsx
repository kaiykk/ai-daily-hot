import { Activity, CheckCircle2, XCircle } from 'lucide-react';
import type { SourceStatus } from '../types';

interface SourceHealthFooterProps {
  sources: SourceStatus[];
  generatedAt?: string;
  cacheHit?: boolean;
  cacheAgeSeconds?: number;
}

export function SourceHealthFooter({
  sources,
  generatedAt,
  cacheHit,
  cacheAgeSeconds = 0,
}: SourceHealthFooterProps) {
  return (
    <footer className="mt-10 rounded-2xl surface-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-emerald-500" />
          <h2 className="font-display text-xs font-bold tracking-wide text-zinc-700 dark:text-zinc-200">
            实时数据源状态监控（英文源自动中英对照）
          </h2>
        </div>
        <div className="font-mono-code text-[11px] text-zinc-500 dark:text-zinc-400">
          {cacheHit ? `内存缓存命中（${cacheAgeSeconds}秒前更新）` : '刚刚实时拉取'}
          {generatedAt
            ? ` · ${new Date(generatedAt).toLocaleTimeString('zh-CN', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}`
            : ''}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
        {sources.map((src) => (
          <div
            key={src.id}
            className="rounded-xl border border-black/6 dark:border-white/7 bg-black/[0.02] dark:bg-white/[0.02] px-3 py-2.5"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-100 truncate">
                {src.label}
              </span>
              {src.ok ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              ) : (
                <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
              )}
            </div>
            <div className="mt-1 flex items-center justify-between font-mono-code text-[10px] text-zinc-500 dark:text-zinc-400">
              <span>{src.ok ? `${src.count} 条` : '超时/限流'}</span>
              <span>{src.latencyMs}ms</span>
            </div>
          </div>
        ))}
      </div>
    </footer>
  );
}
