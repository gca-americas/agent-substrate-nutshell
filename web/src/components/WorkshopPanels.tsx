import React, { useState } from 'react';
import { Check, ChevronDown, ChevronRight, Copy, FileCode2, Loader2, Play, Terminal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CodeEditor } from './CodeEditor';
import type { LabState } from '../lib/labApi';

export function DocHeader({
  title,
  lead,
}: {
  title: string;
  lead: string;
}) {
  return (
    <header className="pb-6 mb-6 border-b border-hairline">
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-fg leading-snug">
        {title}
      </h1>
      <p className="mt-3 text-base text-fg-muted leading-relaxed">{lead}</p>
    </header>
  );
}

export function DocSection({
  heading,
  children,
}: {
  heading?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="py-5 border-b border-hairline last:border-b-0">
      {heading && (
        <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-fg mb-2">
          {heading}
        </h2>
      )}
      <div className="doc-body">{children}</div>
    </section>
  );
}

export function DocNote({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <aside
      className="my-5 rounded-xl border px-4 py-3.5 text-sm leading-relaxed text-fg-muted"
      style={{ borderColor: 'var(--hairline)', background: 'var(--overlay)' }}
    >
      {title && <p className="font-semibold text-fg mb-1 !mt-0">{title}</p>}
      <div>{children}</div>
    </aside>
  );
}

export function DocCodeBlock({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div
      className="relative my-3.5 rounded-xl border overflow-hidden group"
      style={{ borderColor: 'var(--hairline)', background: 'var(--overlay)' }}
    >
      <button
        type="button"
        onClick={handleCopy}
        aria-label="Copy command"
        className="absolute top-2.5 right-2.5 p-1.5 rounded-lg border text-fg-muted hover:text-fg bg-card/85 opacity-80 group-hover:opacity-100 transition-opacity cursor-pointer"
        style={{ borderColor: 'var(--hairline)' }}
      >
        {copied ? (
          <Check className="w-3.5 h-3.5" style={{ color: 'var(--green)' }} />
        ) : (
          <Copy className="w-3.5 h-3.5" />
        )}
      </button>
      <pre className="!m-0 p-4 pr-11 text-xs font-mono leading-relaxed text-fg overflow-x-auto">
        {code}
      </pre>
    </div>
  );
}

export function ReadOnlyFileDrawer({
  file,
  label,
}: {
  file: string;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="my-2.5">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-mono text-fg-muted hover:text-fg hover:bg-overlay transition-colors cursor-pointer"
        style={{ borderColor: 'var(--hairline)' }}
      >
        {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        <FileCode2 className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
        <span>{label}</span>
        <span className="opacity-60">({file})</span>
      </button>
      {open && (
        <div className="mt-2.5">
          <CodeEditor file={file} editable={false} />
        </div>
      )}
    </div>
  );
}

export function TerminalBlock({
  output,
  error,
  emptyHint,
}: {
  output?: string;
  error?: string | null;
  emptyHint?: string;
}) {
  if (!output && !error && !emptyHint) return null;
  return (
    <div
      className="my-4 rounded-xl border overflow-hidden"
      style={{ borderColor: 'var(--hairline)', background: '#0b0d13' }}
    >
      <div
        className="flex items-center gap-2 px-3.5 py-2 text-[11px] font-mono border-b"
        style={{ borderColor: 'rgba(255,255,255,0.08)', color: '#94a3b8' }}
      >
        <Terminal className="w-3.5 h-3.5 text-cyan-400" />
        <span>Terminal output</span>
      </div>
      {error && (
        <div className="px-4 py-3 text-xs font-mono text-rose-300 bg-rose-950/40 border-b border-rose-500/20 whitespace-pre-wrap">
          {error}
        </div>
      )}
      <pre className="p-4 text-xs font-mono leading-relaxed text-slate-200 overflow-x-auto whitespace-pre-wrap max-h-96">
        {output || emptyHint}
      </pre>
    </div>
  );
}

export function RunButton({
  id,
  onClick,
  busy,
  label,
  busyLabel,
  variant = 'primary',
}: {
  id: string;
  onClick: () => void;
  busy?: boolean;
  label: string;
  busyLabel?: string;
  variant?: 'primary' | 'secondary';
}) {
  const isPrimary = variant === 'primary';
  return (
    <button
      id={id}
      type="button"
      disabled={busy}
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-all cursor-pointer disabled:opacity-55 ${
        isPrimary
          ? 'bg-vibe-cyan text-slate-950 font-semibold hover:opacity-90'
          : 'border border-hairline bg-overlay text-fg hover:bg-card-hover'
      }`}
    >
      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
      <span>{busy ? busyLabel || label : label}</span>
    </button>
  );
}

export function ModeStatusBar({
  labState,
  onToggleMode,
  onSelectStep,
}: {
  labState: LabState | null;
  onToggleMode: (mode: 'live' | 'simulated') => void;
  onSelectStep?: (stepId: string) => void;
}) {
  const { t } = useTranslation();
  if (!labState) return null;
  const isLive = labState.mode === 'live';
  const gkeJob = labState.jobs?.gke;
  const subJob = labState.jobs?.substrate;
  const mbJob = labState.jobs?.mb;

  return (
    <div
      className="border-b px-4 md:px-8 py-1.5 text-xs font-mono flex flex-wrap items-center justify-between gap-2"
      style={{ borderColor: 'var(--hairline)', background: 'var(--overlay)' }}
    >
      <div className="flex items-center gap-2.5 text-fg-muted">
        <span
          className="inline-block w-2 h-2 rounded-full"
          style={{ background: isLive ? 'var(--green)' : 'var(--accent)' }}
        />
        <span className="font-medium text-fg">
          {isLive ? t('workshop.modeBar.liveLabel') : t('workshop.modeBar.simLabel')}
        </span>
        <span className="hidden sm:inline">
          · {labState.project_id} / {labState.cluster_name} ({labState.cluster_location})
        </span>

        {gkeJob?.status === 'running' && (
          <button
            type="button"
            onClick={() => onSelectStep?.('step-1')}
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer hover:bg-card"
            style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
          >
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>
              {t('workshop.modeBar.gkeRunningChip')} ({Math.min(4, (gkeJob.stage ?? 0) + 1)}/4)
            </span>
          </button>
        )}

        {gkeJob?.status === 'done' && !labState.substrate_ready && (
          <button
            type="button"
            onClick={() => onSelectStep?.('step-1')}
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer hover:bg-card"
            style={{ borderColor: 'var(--green)', color: 'var(--green)' }}
          >
            <Check className="w-3 h-3" />
            <span>{t('workshop.modeBar.gkeReadyChip')}</span>
          </button>
        )}

        {subJob?.status === 'running' && (
          <button
            type="button"
            onClick={() => onSelectStep?.('step-3')}
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer hover:bg-card"
            style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
          >
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>
              ate-system ({Math.min(4, (subJob.stage ?? 0) + 1)}/4)
            </span>
          </button>
        )}

        {mbJob?.status === 'running' && (
          <button
            type="button"
            onClick={() => onSelectStep?.('step-4')}
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer hover:bg-card"
            style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
          >
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>
              Memory Bank ({Math.min(4, (mbJob.stage ?? 0) + 1)}/4)
            </span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <span className="text-fg-muted hidden md:inline">{t('workshop.modeBar.switchLabel')}:</span>
        <button
          id="mode-toggle-sim"
          type="button"
          onClick={() => onToggleMode('simulated')}
          className={`px-2.5 py-0.5 rounded-md border text-[11px] cursor-pointer transition-colors ${
            !isLive
              ? 'border-current text-fg font-semibold bg-card'
              : 'border-transparent text-fg-muted hover:text-fg'
          }`}
        >
          {t('workshop.modeBar.simShort')}
        </button>
        <button
          id="mode-toggle-live"
          type="button"
          onClick={() => onToggleMode('live')}
          className={`px-2.5 py-0.5 rounded-md border text-[11px] cursor-pointer transition-colors ${
            isLive
              ? 'border-current text-fg font-semibold bg-card'
              : 'border-transparent text-fg-muted hover:text-fg'
          }`}
        >
          {t('workshop.modeBar.liveShort')}
        </button>
      </div>
    </div>
  );
}
