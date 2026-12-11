import React from 'react';
import { RefreshCw, AlertTriangle, Database, FlaskConical } from 'lucide-react';
import type { ApiMeta } from '../../types/rivalzCore';
import { formatIsoDateTime } from '../../utils/security';
import {
  isDevFixturesAllowed,
  setDevFixturesPreference,
} from '../../services/rivalzContractConfig';

interface BackendStateNoticeProps {
  status: 'loading' | 'unavailable' | 'stale' | 'not_found' | 'ready';
  meta?: ApiMeta | null;
  errorMessage?: string | null;
  title?: string;
  onRetry?: () => void;
  onFixturesToggled?: () => void;
  compact?: boolean;
}

export const BackendStateNotice: React.FC<BackendStateNoticeProps> = ({
  status,
  meta,
  errorMessage,
  title,
  onRetry,
  onFixturesToggled,
  compact = false,
}) => {
  const isProd = Boolean(import.meta.env?.PROD);
  const devFixturesActive = !isProd && isDevFixturesAllowed();

  const toggleDevFixtures = () => {
    if (isProd) return;
    setDevFixturesPreference(!devFixturesActive);
    onFixturesToggled?.();
    onRetry?.();
  };

  if (status === 'ready') {
    if (devFixturesActive && !isProd) {
      return (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-amber-500/35 bg-[#120F18] px-4 py-2 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-3.5 w-3.5 text-amber-400" />
            <span className="font-mono uppercase tracking-[0.14em]">
              Isolated Development Fixtures Active
            </span>
            <span className="text-zinc-400">
              Non-production test data for UI verification only.
            </span>
          </div>
          <button
            type="button"
            onClick={toggleDevFixtures}
            className="border border-amber-400/40 bg-black/50 px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-amber-200 transition hover:bg-amber-500/20"
          >
            Disable Fixtures
          </button>
        </div>
      );
    }
    return null;
  }

  if (status === 'loading') {
    return (
      <div
        role="status"
        className={`flex items-center justify-between border border-white/10 bg-[#0D0B12] ${
          compact ? 'px-4 py-3 text-xs' : 'p-6 text-sm'
        } text-zinc-300`}
      >
        <div className="flex items-center gap-3">
          <RefreshCw className="h-4 w-4 animate-spin text-purple-400" />
          <span className="font-mono uppercase tracking-[0.14em]">
            {title || 'Synchronizing Rivalz Core Data...'}
          </span>
        </div>
      </div>
    );
  }

  if (status === 'stale') {
    return (
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-3 border border-amber-500/30 bg-[#120F17] px-4 py-2.5 text-xs text-amber-200"
      >
        <div className="flex items-center gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
          <span>
            <strong className="font-semibold uppercase tracking-wider">Stale Cache</strong>
            {' · '}
            Last verified sync {formatIsoDateTime(meta?.syncedAtIso)}
            {errorMessage ? ` (${errorMessage})` : ''}
          </span>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="flex items-center gap-1.5 border border-white/15 bg-black/50 px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-white transition hover:border-purple-400/60"
          >
            <RefreshCw className="h-3 w-3" />
            Retry Sync
          </button>
        )}
      </div>
    );
  }

  const isNotFound = status === 'not_found';

  return (
    <div
      role="region"
      aria-label={title || 'Backend Data Unavailable'}
      className={`border border-white/15 bg-[#0C0A11] ${compact ? 'p-4' : 'p-6 sm:p-8'}`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 text-purple-300">
            <Database className="h-4 w-4" />
            <span className="font-mono text-xs uppercase tracking-[0.2em]">
              {isNotFound ? 'Record Not Found' : 'Rivalz Core Unavailable'}
            </span>
          </div>
          <h3 className="font-tight text-lg font-bold tracking-tight text-white">
            {title ||
              (isNotFound
                ? 'Requested player or team record could not be located.'
                : 'Live Rivalz Core telemetry is currently unreachable.')}
          </h3>
          <p className="max-w-2xl text-sm leading-relaxed text-zinc-400">
            {errorMessage ||
              'No live backend payload was received. Production never substitutes fictional data when Rivalz Core is offline.'}
          </p>
          {meta?.contractPendingVerification && (
            <p className="font-mono text-[11px] text-zinc-500">
              Configured API: awaiting live Rivalz Core backend deployment or OpenAPI endpoint verification.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="flex items-center gap-2 border border-purple-500/45 bg-purple-950/30 px-4 py-2 font-mono text-xs uppercase tracking-[0.16em] text-purple-100 transition hover:bg-purple-900/40"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Connection
            </button>
          )}
          {!isProd && !devFixturesActive && (
            <button
              type="button"
              onClick={toggleDevFixtures}
              className="flex items-center gap-2 border border-amber-400/35 bg-amber-950/20 px-4 py-2 font-mono text-xs uppercase tracking-[0.16em] text-amber-200 transition hover:bg-amber-900/30"
            >
              <FlaskConical className="h-3.5 w-3.5" />
              Load Dev Test Fixtures
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
