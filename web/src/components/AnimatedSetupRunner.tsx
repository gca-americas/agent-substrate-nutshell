import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Columns2,
  Copy,
  FileCode2,
  Loader2,
  Maximize2,
  Play,
  Rows2,
  Terminal,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DiagramLightbox } from '../illustrations/parts';
import type { SetupJobState } from '../lib/labApi';
import { PlayWhileWaitingButton, useArcadeWaiting } from './ArcadeContext';
import { TerminalBlock } from './WorkshopPanels';

export interface ScriptStageBlock {
  stage: number;
  code: string;
}

export interface AnimatedSetupRunnerProps {
  id: string;
  job?: SetupJobState;
  isDone?: boolean;
  autoCloseOnDone?: boolean;
  runLabel: string;
  runningLabel: string;
  doneBadgeLabel: string;
  scriptTitle?: string;
  scriptBlocks: ScriptStageBlock[];
  stages: string[];
  renderIllustration: (stage: number, done: boolean) => React.ReactNode;
  onStart: () => Promise<void>;
  onDrawerChange?: (open: boolean) => void;
  continueStep?: {
    label: string;
    hint?: string;
    onClick: () => void;
  };
  extraActions?: React.ReactNode;
}

function formatElapsed(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function AnimatedSetupRunner({
  id,
  job,
  isDone = false,
  autoCloseOnDone = false,
  runLabel,
  runningLabel,
  doneBadgeLabel,
  scriptTitle = 'bash',
  scriptBlocks,
  stages,
  renderIllustration,
  onStart,
  onDrawerChange,
  continueStep,
  extraActions,
}: AnimatedSetupRunnerProps) {
  const { t } = useTranslation();
  const isRunning = job?.status === 'running';
  const hasError = job?.status === 'error';
  useArcadeWaiting(isRunning);

  const [manuallyClosed, setManuallyClosed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(() => {
    if (job?.status === 'running') return true;
    if (!autoCloseOnDone && job?.status === 'done') return true;
    try {
      return new URLSearchParams(window.location.search).get('open') === '1';
    } catch {
      return false;
    }
  });
  const [wideLayout, setWideLayout] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [closingSoon, setClosingSoon] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [copied, setCopied] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [nowSec, setNowSec] = useState(() => Date.now() / 1000);

  const prevStatusRef = useRef<string | undefined>(job?.status);
  const logPreRef = useRef<HTMLPreElement | null>(null);

  useEffect(() => {
    onDrawerChange?.(drawerOpen);
  }, [drawerOpen, onDrawerChange]);

  useEffect(() => {
    if (isRunning) {
      setManuallyClosed(false);
      setDrawerOpen(true);
      setClosingSoon(false);
    } else if (!autoCloseOnDone && job?.status === 'done' && !manuallyClosed) {
      setDrawerOpen(true);
    }
  }, [isRunning, autoCloseOnDone, job?.status, manuallyClosed]);

  useEffect(() => {
    if (logPreRef.current) {
      logPreRef.current.scrollTop = logPreRef.current.scrollHeight;
    }
  }, [job?.log, drawerOpen]);

  useEffect(() => {
    if (!isRunning) return;
    setNowSec(Date.now() / 1000);
    const iv = setInterval(() => setNowSec(Date.now() / 1000), 1000);
    return () => clearInterval(iv);
  }, [isRunning]);

  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = job?.status;
    if (autoCloseOnDone && prev === 'running' && job?.status === 'done') {
      setClosingSoon(true);
      const timer = setTimeout(() => {
        setClosingSoon(false);
        setDrawerOpen(false);
      }, 1150);
      return () => clearTimeout(timer);
    }
  }, [autoCloseOnDone, job?.status]);

  const handleRunClick = async () => {
    setLocalError(null);
    setShowLog(false);
    setClosingSoon(false);
    setManuallyClosed(false);
    setDrawerOpen(true);
    try {
      await onStart();
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : String(e));
    }
  };

  const fullScript = scriptBlocks.map(b => b.code).join('\n');

  const handleCopy = () => {
    navigator.clipboard?.writeText(fullScript).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const activeStage = isRunning
    ? job?.stage ?? 0
    : isDone || job?.status === 'done'
      ? Math.max(0, stages.length - 1)
      : job?.stage ?? 0;

  const animDone = !isRunning && Boolean(isDone || job?.status === 'done');
  const elapsedSec =
    isRunning && job?.started_at ? Math.max(0, nowSec - job.started_at) : 0;

  const combinedError = localError || (hasError ? job?.error : null);

  return (
    <div className="my-4">
      {/* Action Row */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          id={id}
          type="button"
          disabled={isRunning}
          onClick={handleRunClick}
          className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold bg-vibe-cyan text-slate-950 hover:opacity-90 transition-all cursor-pointer disabled:opacity-70"
        >
          {isRunning ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Play className="w-3.5 h-3.5" />
          )}
          <span>
            {isRunning
              ? `${runningLabel} (${formatElapsed(elapsedSec)})`
              : runLabel}
          </span>
        </button>

        {isRunning && <PlayWhileWaitingButton />}

        <button
          id={`${id}-toggle-script`}
          type="button"
          onClick={() => {
            if (isRunning) return;
            setClosingSoon(false);
            setDrawerOpen(prev => {
              const next = !prev;
              setManuallyClosed(!next);
              return next;
            });
          }}
          disabled={isRunning}
          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-mono text-fg-muted hover:text-fg hover:bg-overlay transition-colors cursor-pointer disabled:opacity-50"
          style={{ borderColor: 'var(--hairline)' }}
        >
          {drawerOpen ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
          <FileCode2 className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
          <span>
            {drawerOpen ? t('workshop.runner.hideScript') : t('workshop.runner.showScript')}
          </span>
        </button>

        {extraActions}

        {job?.log && !drawerOpen && (
          <button
            id={`${id}-toggle-log`}
            type="button"
            onClick={() => setShowLog(v => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-mono text-fg-muted hover:text-fg hover:bg-overlay transition-colors cursor-pointer"
            style={{ borderColor: 'var(--hairline)' }}
          >
            <Terminal className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>{showLog ? t('workshop.runner.hideLog') : t('workshop.runner.showLog')}</span>
          </button>
        )}

        {animDone && (
          <span
            className="inline-flex items-center gap-1.5 text-xs font-mono"
            style={{ color: 'var(--green)' }}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{doneBadgeLabel}</span>
          </span>
        )}
      </div>

      {/* Immediate Eye-Level Callout While Provisioning in Background */}
      {isRunning && continueStep && (
        <div
          className="mt-3.5 rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 animate-rise"
          style={{
            borderColor: 'var(--accent)',
            background: 'color-mix(in srgb, var(--accent) 8%, var(--overlay))',
          }}
        >
          <p className="!m-0 text-xs sm:text-sm text-fg leading-relaxed flex-1 min-w-[220px]">
            {continueStep.hint || t('workshop.runner.backgroundHint')}
          </p>
          <button
            id={`${id}-continue-top`}
            type="button"
            onClick={continueStep.onClick}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold bg-vibe-cyan text-slate-950 hover:opacity-90 transition-all cursor-pointer shrink-0 group"
          >
            <span>{continueStep.label}</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>
      )}

      {/* Box: Split (2 Columns on Top + Output on Bottom) OR Wide Diagram Stacked */}
      {drawerOpen && (
        <div
          className="mt-4 lg:-mx-28 xl:-mx-44 rounded-2xl border p-4 sm:p-5 shadow-lg animate-rise"
          style={{
            borderColor: animDone ? 'var(--green)' : 'var(--hairline-strong)',
            background: 'var(--card)',
          }}
        >
          {/* Top Status Bar */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b"
            style={{ borderColor: 'var(--hairline)' }}
          >
            <div className="flex items-center gap-2 text-xs font-mono">
              {isRunning ? (
                <>
                  <Loader2
                    className="w-3.5 h-3.5 animate-spin"
                    style={{ color: 'var(--accent)' }}
                  />
                  <span className="font-semibold text-fg">
                    {runningLabel} · {formatElapsed(elapsedSec)}
                  </span>
                </>
              ) : animDone ? (
                <>
                  <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--green)' }} />
                  <span className="font-semibold" style={{ color: 'var(--green)' }}>
                    {closingSoon ? t('workshop.runner.doneClosing') : doneBadgeLabel}
                  </span>
                </>
              ) : (
                <>
                  <FileCode2 className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span className="text-fg-muted">{scriptTitle}</span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden xl:flex items-center gap-1.5">
                {stages.map((labelText, idx) => {
                  const stepDone = animDone || (isRunning && activeStage > idx);
                  const stepActive = isRunning && activeStage === idx;
                  return (
                    <span
                      key={labelText}
                      className="px-2 py-0.5 rounded-full text-[11px] font-mono border"
                      style={{
                        borderColor: stepDone
                          ? 'var(--green)'
                          : stepActive
                            ? 'var(--accent)'
                            : 'var(--hairline)',
                        color: stepDone
                          ? 'var(--green)'
                          : stepActive
                            ? 'var(--accent)'
                            : 'var(--fg-faint)',
                        background: 'var(--overlay)',
                      }}
                    >
                      {stepDone ? '✓ ' : `${idx + 1}. `}
                      {labelText}
                    </span>
                  );
                })}
              </div>

              {/* Layout Switcher: Split View <-> Wide Diagram */}
              <button
                type="button"
                onClick={() => setWideLayout(v => !v)}
                className="hidden lg:inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-mono text-fg-muted hover:text-fg hover:bg-overlay cursor-pointer"
                style={{ borderColor: 'var(--hairline)' }}
              >
                {wideLayout ? (
                  <Columns2 className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                ) : (
                  <Rows2 className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                )}
                <span>
                  {wideLayout ? t('workshop.runner.splitLayout') : t('workshop.runner.wideLayout')}
                </span>
              </button>

              {!isRunning && (
                <button
                  type="button"
                  onClick={() => {
                    setManuallyClosed(true);
                    setDrawerOpen(false);
                  }}
                  className="p-1 rounded-lg text-fg-muted hover:text-fg hover:bg-overlay cursor-pointer"
                  aria-label={t('workshop.runner.closePanel')}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Script + Architecture Illustration */}
          <div
            className={
              wideLayout
                ? 'grid grid-cols-1 gap-4'
                : 'grid grid-cols-1 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-4 items-stretch'
            }
          >
            {/* Synchronized Command Script (placed 2nd when wideLayout is active so huge diagram sits prominently on top) */}
            <div
              className={`rounded-xl border overflow-hidden flex flex-col ${
                wideLayout ? 'order-2' : 'order-1'
              }`}
              style={{ borderColor: 'var(--hairline)', background: 'var(--color-stage)' }}
            >
              <div
                className="flex items-center justify-between px-3.5 py-2 border-b text-[11px] font-mono"
                style={{ borderColor: 'var(--hairline)', background: 'var(--overlay)' }}
              >
                <span className="text-fg-muted">{scriptTitle}</span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 text-fg-muted hover:text-fg cursor-pointer"
                  aria-label="Copy commands"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5" style={{ color: 'var(--green)' }} />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              <div className="p-3 space-y-1.5 overflow-x-auto">
                {scriptBlocks.map(block => {
                  const bDone = animDone || (isRunning && activeStage > block.stage);
                  const bActive = isRunning && activeStage === block.stage;
                  return (
                    <div
                      key={block.stage}
                      className="rounded-lg border-l-2 px-3 py-2 transition-all"
                      style={{
                        borderLeftColor: bDone
                          ? 'var(--green)'
                          : bActive
                            ? 'var(--accent)'
                            : 'transparent',
                        background: bActive
                          ? 'color-mix(in srgb, var(--accent) 10%, transparent)'
                          : bDone
                            ? 'color-mix(in srgb, var(--green) 6%, transparent)'
                            : 'transparent',
                        opacity: isRunning && !bActive && !bDone ? 0.52 : 1,
                      }}
                    >
                      <div className="flex items-start gap-2">
                        <span className="mt-0.5 shrink-0 font-mono text-[11px]">
                          {bDone ? (
                            <span style={{ color: 'var(--green)' }}>✓</span>
                          ) : bActive ? (
                            <Loader2
                              className="w-3 h-3 animate-spin mt-0.5"
                              style={{ color: 'var(--accent)' }}
                            />
                          ) : (
                            <span className="text-fg-muted opacity-50">$</span>
                          )}
                        </span>
                        <pre className="!m-0 text-[11.5px] font-mono leading-relaxed text-fg whitespace-pre">
                          {block.code}
                        </pre>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Synchronized Architecture Animation with Matching Header Bar + Enlarge Button */}
            <div
              className={`rounded-xl border overflow-hidden flex flex-col ${
                wideLayout ? 'order-1' : 'order-2'
              }`}
              style={{ borderColor: 'var(--hairline)', background: 'var(--color-stage)' }}
            >
              <div
                className="flex items-center justify-end px-3.5 py-1.5 border-b text-[11px] font-mono"
                style={{ borderColor: 'var(--hairline)', background: 'var(--overlay)' }}
              >
                <button
                  type="button"
                  onClick={() => setZoomed(true)}
                  className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-mono text-fg-muted hover:text-fg bg-card/90 cursor-pointer"
                  style={{ borderColor: 'var(--hairline)' }}
                  aria-label={t('workshop.runner.enlarge')}
                >
                  <Maximize2 className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                  <span>{t('workshop.runner.enlarge')}</span>
                </button>
              </div>

              <div
                onClick={() => setZoomed(true)}
                className="flex-1 p-3.5 flex items-center justify-center overflow-x-auto cursor-zoom-in [&_svg]:w-full [&_svg]:h-auto"
              >
                <div className="w-full min-w-[480px]">
                  {renderIllustration(activeStage, animDone)}
                </div>
              </div>
            </div>
          </div>

          <DiagramLightbox
            open={zoomed}
            title={scriptTitle}
            onClose={() => setZoomed(false)}
          >
            {renderIllustration(activeStage, animDone)}
          </DiagramLightbox>

          {/* Bottom Row: Full-Width Terminal Output Spanning Both Columns */}
          <div
            className="mt-4 rounded-xl border overflow-hidden"
            style={{ borderColor: 'var(--hairline)', background: '#0b0d13' }}
          >
            <div
              className="flex items-center justify-between px-3.5 py-2 text-[11px] font-mono border-b"
              style={{ borderColor: 'rgba(255,255,255,0.08)', color: '#94a3b8' }}
            >
              <div className="flex items-center gap-2">
                <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                <span>Terminal output</span>
              </div>
              {isRunning && (
                <span className="text-cyan-400">{formatElapsed(elapsedSec)}</span>
              )}
            </div>

            {combinedError && (
              <div className="px-4 py-2.5 text-xs font-mono text-rose-300 bg-rose-950/40 border-b border-rose-500/20 whitespace-pre-wrap">
                {combinedError}
              </div>
            )}

            <pre
              ref={logPreRef}
              className="!m-0 p-3.5 text-xs font-mono leading-relaxed text-slate-200 overflow-x-auto whitespace-pre-wrap max-h-48 min-h-[76px]"
            >
              {job?.log || `$ # Click '${runLabel}' above to start...`}
            </pre>
          </div>

          {/* Optional CTA while running */}
          {isRunning && continueStep && (
            <div
              className="mt-4 pt-3 border-t flex flex-wrap items-center justify-between gap-3"
              style={{ borderColor: 'var(--hairline)' }}
            >
              <span className="text-xs text-fg-muted">
                {continueStep.hint || t('workshop.runner.backgroundHint')}
              </span>
              <button
                id={`${id}-continue-concepts`}
                type="button"
                onClick={continueStep.onClick}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold text-fg hover:bg-overlay transition-colors cursor-pointer group"
                style={{ borderColor: 'var(--accent)' }}
              >
                <span>{continueStep.label}</span>
                <ArrowRight
                  className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5"
                  style={{ color: 'var(--accent)' }}
                />
              </button>
            </div>
          )}
        </div>
      )}

      {!drawerOpen && (showLog || combinedError) && (
        <TerminalBlock output={job?.log || ''} error={combinedError} />
      )}
    </div>
  );
}
