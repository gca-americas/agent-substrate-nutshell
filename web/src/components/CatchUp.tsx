import { useCallback, useEffect, useState } from 'react';
import { Check, FastForward, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export interface HoleStatusItem {
  id: string;
  step_id: string;
  label: string;
  file: string;
  region?: string | null;
  state: 'open' | 'solved';
}

export interface CatchUpProps {
  /** Ordered list of step IDs in the workshop. */
  stepOrder: string[];
  /** Currently active step ID. */
  activeStepId: string;
  /** Base endpoint for workbench API (defaults to `/api/workbench`). */
  apiBase?: string;
  className?: string;
}

/**
 * Displays a banner when the user jumps ahead to a step while edits (holes)
 * from earlier steps are still unfinished on disk. One click writes the
 * earlier solutions to disk in sequence and notifies open editors.
 */
export function CatchUp({
  stepOrder,
  activeStepId,
  apiBase = '/api/workbench',
  className = '',
}: CatchUpProps) {
  const { t } = useTranslation();
  const [holes, setHoles] = useState<HoleStatusItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [filledCount, setFilledCount] = useState<number | null>(null);
  const [error, setError] = useState<string>('');

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch(`${apiBase}/status`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.holes)) {
        setHoles(data.holes);
        setError('');
      }
    } catch {
      // Ignore transient network errors when backend is starting
    }
  }, [apiBase]);

  useEffect(() => {
    setFilledCount(null);
    loadStatus();
  }, [loadStatus, activeStepId]);

  useEffect(() => {
    const onSync = () => loadStatus();
    window.addEventListener('workbench:sync', onSync);
    return () => window.removeEventListener('workbench:sync', onSync);
  }, [loadStatus]);

  const currentIdx = stepOrder.indexOf(activeStepId);
  if (currentIdx <= 0 || !holes) return null;

  const earlierHoles = holes.filter(h => {
    const idx = stepOrder.indexOf(h.step_id);
    return idx >= 0 && idx < currentIdx;
  });

  if (earlierHoles.length === 0) return null;

  const openEarlier = earlierHoles.filter(h => h.state === 'open');

  const handleFillEarlier = async () => {
    if (openEarlier.length === 0) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`${apiBase}/code/fill`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hole_ids: openEarlier.map(h => h.id) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || `Failed (${res.status})`);
      }
      setFilledCount(Array.isArray(data.filled) ? data.filled.length : openEarlier.length);
      await loadStatus();
      window.dispatchEvent(new CustomEvent('workbench:sync'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const hasOpen = openEarlier.length > 0;

  return (
    <section
      className={`mb-8 rounded-2xl border px-5 py-4 transition-colors ${
        hasOpen
          ? 'border-cyan-500/40 bg-cyan-500/5'
          : 'border-emerald-500/30 bg-emerald-500/5'
      } ${className}`}
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <p
            className={`font-mono text-[11px] uppercase tracking-[0.25em] font-semibold ${
              hasOpen
                ? 'text-cyan-700 dark:text-vibe-cyan'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {t('workbench.catchUp.kicker')}
          </p>

          {hasOpen ? (
            <>
              <p className="mt-1 text-sm text-fg">
                {openEarlier.length === 1
                  ? t('workbench.catchUp.openSingular', { total: earlierHoles.length })
                  : t('workbench.catchUp.openPlural', {
                      open: openEarlier.length,
                      total: earlierHoles.length,
                    })}
              </p>
              <ul className="mt-2 grid gap-x-6 gap-y-0.5 font-mono text-xs text-fg-muted md:grid-cols-2">
                {openEarlier.map(h => (
                  <li key={h.id}>
                    {h.step_id} · {h.label} ({h.file}
                    {h.region ? `#${h.region}` : ''})
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-1 text-sm text-fg-muted">
              {filledCount
                ? `${t('workbench.catchUp.filledBanner', { count: filledCount })} `
                : ''}
              {t('workbench.catchUp.allComplete', { total: earlierHoles.length })}
            </p>
          )}

          {error && (
            <p className="mt-1 font-mono text-xs text-red-600 dark:text-red-400">{error}</p>
          )}
        </div>

        {hasOpen ? (
          <button
            type="button"
            onClick={handleFillEarlier}
            disabled={busy}
            className="flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold bg-vibe-cyan hover:bg-vibe-cyan/90 text-slate-950 disabled:opacity-60 cursor-pointer shadow-sm transition-all"
          >
            {busy ? <RefreshCw size={15} className="animate-spin" /> : <FastForward size={15} />}
            <span>{t('workbench.catchUp.fillButton')}</span>
          </button>
        ) : (
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-400">
            <Check size={16} />
          </span>
        )}
      </div>
    </section>
  );
}

export default CatchUp;
