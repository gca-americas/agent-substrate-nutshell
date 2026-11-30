/* Shared inline-SVG building blocks, following the discriminative-models-workshop
   house style: every figure uses the page's own CSS variables (--card, --overlay,
   --hairline, --hairline-strong, --accent, --fg, --fg-muted, --fg-faint), so
   diagrams adapt cleanly to both Dark and Light themes without baked backgrounds. */

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const label: React.CSSProperties = {
  fontSize: 11,
  fill: 'var(--fg-muted)',
  fontFamily: 'inherit',
};

export const faint: React.CSSProperties = {
  fontSize: 10.5,
  fill: 'var(--fg-faint)',
  fontFamily: 'inherit',
};

export const strong: React.CSSProperties = {
  fontSize: 12,
  fill: 'var(--fg)',
  fontWeight: 600,
  fontFamily: 'inherit',
};

export const mono: React.CSSProperties = {
  fontSize: 10.5,
  fill: 'var(--fg-muted)',
  fontFamily: 'var(--font-mono), ui-monospace, monospace',
};

export const accentFaint: React.CSSProperties = {
  ...faint,
  fill: 'var(--accent)',
};

export const accentMono: React.CSSProperties = {
  ...mono,
  fill: 'var(--accent)',
};

export function Arrow({ id, color }: { id: string; color: string }) {
  return (
    <marker id={id} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <path d="M0 0 L7 3.5 L0 7 z" fill={color} />
    </marker>
  );
}

export type BoxTone = 'default' | 'accent' | 'amber' | 'green' | 'red';

const TONE_COLOR: Record<Exclude<BoxTone, 'default'>, string> = {
  accent: 'var(--accent)',
  amber: 'var(--amber)',
  green: 'var(--green)',
  red: 'var(--red)',
};

export function Box({
  x,
  y,
  w = 110,
  h = 46,
  title,
  note,
  accent = false,
  tone,
  dashed = false,
}: {
  x: number;
  y: number;
  w?: number;
  h?: number;
  title: string;
  note?: string;
  accent?: boolean;
  tone?: BoxTone;
  dashed?: boolean;
}) {
  const activeTone: BoxTone = tone ?? (accent ? 'accent' : 'default');
  const stroke = activeTone === 'default' ? 'var(--hairline-strong)' : TONE_COLOR[activeTone];
  const fill =
    activeTone === 'default'
      ? 'var(--card)'
      : `color-mix(in srgb, ${TONE_COLOR[activeTone]} 13%, var(--card))`;

  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx="8"
        fill={fill}
        stroke={stroke}
        strokeDasharray={dashed ? '4 3' : undefined}
      />
      <text
        x={x + w / 2}
        y={note ? y + h / 2 - 3 : y + h / 2 + 4}
        textAnchor="middle"
        style={strong}
      >
        {title}
      </text>
      {note && (
        <text x={x + w / 2} y={y + h / 2 + 13} textAnchor="middle" style={faint}>
          {note}
        </text>
      )}
    </g>
  );
}

export function Bar({
  x,
  y,
  value,
  name,
  win = false,
  width = 160,
  suffix,
  color,
}: {
  x: number;
  y: number;
  value: number;
  name: string;
  win?: boolean;
  width?: number;
  suffix?: string;
  color?: string;
}) {
  const barFill = color ?? (win ? 'var(--accent)' : 'var(--fg-faint)');
  return (
    <g>
      <text x={x} y={y + 9} style={win ? strong : label}>
        {name}
      </text>
      <rect
        x={x + 118}
        y={y}
        width={width}
        height={10}
        rx="5"
        fill="var(--overlay)"
        stroke="var(--hairline)"
      />
      <rect
        x={x + 118}
        y={y}
        width={Math.max(3, width * Math.min(1, Math.max(0, value)))}
        height={10}
        rx="5"
        fill={barFill}
      />
      <text x={x + 118 + width + 8} y={y + 9} style={mono}>
        {suffix ?? `${Math.round(value * 100)}%`}
      </text>
    </g>
  );
}

export function DiagramLightbox({
  open,
  title,
  caption,
  footer,
  onClose,
  children,
}: {
  open: boolean;
  title?: string;
  caption?: string;
  footer?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title || t('workshop.runner.enlarge')}
    >
      <div
        className="w-full max-w-6xl max-h-[92vh] overflow-y-auto rounded-2xl border p-4 sm:p-6 shadow-2xl"
        style={{ background: 'var(--card)', borderColor: 'var(--hairline-strong)' }}
        onClick={e => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between gap-3 pb-3 mb-4 border-b"
          style={{ borderColor: 'var(--hairline)' }}
        >
          <span className="text-sm sm:text-base font-semibold text-fg truncate">
            {title || t('workshop.title')}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-mono text-fg-muted hover:text-fg hover:bg-overlay cursor-pointer shrink-0"
            style={{ borderColor: 'var(--hairline)' }}
          >
            <X className="w-3.5 h-3.5" />
            <span>{t('workshop.runner.closeZoom')}</span>
          </button>
        </div>

        <div
          className="rounded-xl border p-4 sm:p-6 overflow-x-auto [&_svg]:w-full [&_svg]:h-auto"
          style={{ borderColor: 'var(--hairline)', background: 'var(--color-stage)' }}
        >
          <div className="min-w-[600px] w-full">{children}</div>
        </div>

        {caption && (
          <p className="mt-3 mb-0 text-center text-xs sm:text-sm leading-relaxed text-fg-muted">
            {caption}
          </p>
        )}

        {footer && <div className="mt-4">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function FigureCard({
  title,
  caption,
  children,
}: {
  title?: string;
  caption?: string;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const [zoomed, setZoomed] = useState(false);

  const handleSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, [role="button"], [role="dialog"]')) return;
    setZoomed(true);
  };

  return (
    <>
      <figure
        className="group my-5 lg:-mx-10 xl:-mx-16 rounded-xl border p-4 sm:p-5 overflow-x-auto"
        style={{ borderColor: 'var(--hairline)', background: 'var(--overlay)' }}
      >
        <div className="flex justify-end mb-1.5">
          <button
            type="button"
            onClick={() => setZoomed(true)}
            className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-mono text-fg-muted hover:text-fg bg-card/90 transition-colors cursor-pointer"
            style={{ borderColor: 'var(--hairline)' }}
            aria-label={t('workshop.runner.enlarge')}
          >
            <Maximize2 className="w-3 h-3" style={{ color: 'var(--accent)' }} />
            <span>{t('workshop.runner.enlarge')}</span>
          </button>
        </div>

        <div
          onClick={handleSurfaceClick}
          className="min-w-[540px] max-w-full cursor-zoom-in [&_svg]:w-full [&_svg]:h-auto"
        >
          {children}
        </div>
        {caption && (
          <figcaption className="mt-3 text-center text-xs leading-relaxed text-fg-muted">
            {caption}
          </figcaption>
        )}
      </figure>

      <DiagramLightbox
        open={zoomed}
        title={title}
        caption={caption}
        onClose={() => setZoomed(false)}
      >
        {children}
      </DiagramLightbox>
    </>
  );
}

export function CodePopup({
  title,
  code,
  onClose,
}: {
  title: string;
  code: string;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full max-w-2xl rounded-xl border p-5 shadow-2xl"
        style={{ background: 'var(--card)', borderColor: 'var(--hairline-strong)' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-hairline">
          <span className="text-sm font-semibold text-fg">{title}</span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-fg-muted hover:text-fg hover:bg-overlay cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <pre
          className="text-xs font-mono leading-relaxed overflow-x-auto p-4 rounded-xl border"
          style={{
            background: 'var(--color-stage)',
            borderColor: 'var(--hairline)',
            color: 'var(--fg)',
          }}
        >
          {code}
        </pre>
      </div>
    </div>
  );
}
