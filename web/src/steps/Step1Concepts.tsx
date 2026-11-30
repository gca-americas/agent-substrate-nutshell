import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Gamepad2, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useArcade } from '../components/ArcadeContext';
import { DocHeader, DocNote, DocSection } from '../components/WorkshopPanels';
import type { LabState } from '../lib/labApi';
import {
  ClassicK8sVsAgents,
  FigureCard,
  GvisorIsolation,
  TwoPlanesAndFastPath,
} from '../illustrations';

interface Props {
  labState: LabState | null;
  onSelectStep: (stepId: string) => void;
  onSubStepChange?: (subStep: number) => void;
}

type SubStepIndex = 0 | 1 | 2;

export function Step1Concepts({ labState, onSelectStep, onSubStepChange }: Props) {
  const { t } = useTranslation();
  const { openArcade } = useArcade();
  const [subStep, setSubStep] = useState<SubStepIndex>(0);
  const [visited, setVisited] = useState<Set<SubStepIndex>>(() => new Set([0]));
  const gkeReady = Boolean(labState?.gke_ready);
  const gkeRunning = labState?.jobs?.gke?.status === 'running';

  useEffect(() => {
    onSubStepChange?.(subStep);
    return () => onSubStepChange?.(0);
  }, [subStep, onSubStepChange]);

  const subSteps: { idx: SubStepIndex; num: string; shortLabel: string }[] = [
    { idx: 0, num: '2.1', shortLabel: t('workshop.step1.sub1Label') },
    { idx: 1, num: '2.2', shortLabel: t('workshop.step1.sub2Label') },
    { idx: 2, num: '2.3', shortLabel: t('workshop.step1.sub3Label') },
  ];

  const goToSubStep = (idx: SubStepIndex) => {
    setSubStep(idx);
    setVisited(prev => {
      const next = new Set(prev);
      next.add(idx);
      return next;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <article className="max-w-3xl mx-auto animate-rise">
      <DocHeader
        title={t('workshop.step1.title')}
        lead={t('workshop.step1.lead')}
      />

      {/* Sub-step navigation bar (2.1 -> 2.2 -> 2.3) */}
      <nav
        aria-label="Step 2 sub-steps"
        className="mb-4 grid grid-cols-1 sm:grid-cols-3 gap-2"
      >
        {subSteps.map(s => {
          const isActive = subStep === s.idx;
          const isSeen = visited.has(s.idx) && !isActive;
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => goToSubStep(s.idx)}
              aria-current={isActive ? 'step' : undefined}
              className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                isActive
                  ? 'bg-card text-fg shadow-sm font-semibold'
                  : 'text-fg-muted hover:text-fg hover:bg-card/60'
              }`}
              style={{
                borderColor: isActive ? 'var(--accent)' : 'var(--hairline)',
                background: isActive
                  ? 'color-mix(in srgb, var(--accent) 8%, var(--card))'
                  : 'var(--overlay)',
              }}
            >
              <span
                className="flex h-6 w-8 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold"
                style={{
                  background: isActive
                    ? 'var(--accent)'
                    : isSeen
                      ? 'color-mix(in srgb, var(--green) 16%, transparent)'
                      : 'var(--card)',
                  color: isActive
                    ? '#ffffff'
                    : isSeen
                      ? 'var(--green)'
                      : 'var(--fg-muted)',
                  border: isActive ? 'none' : '1px solid var(--hairline)',
                }}
              >
                {isSeen ? <Check className="w-3.5 h-3.5" /> : s.num}
              </span>
              <span className="text-xs sm:text-sm leading-tight truncate">
                {s.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Sub-step 2.1: Classic K8s vs Stateful 95%-Idle Agents */}
      {subStep === 0 && (
        <div key="sub-0" className="animate-rise">
          <DocSection heading={t('workshop.step1.s1Heading')}>
            <ul>
              <li>
                <strong>{t('workshop.step1.s1B1Label')}</strong> {t('workshop.step1.s1B1Body')}
              </li>
              <li>
                <strong>{t('workshop.step1.s1B2Label')}</strong> {t('workshop.step1.s1B2Body')}
              </li>
              <li>
                <strong>{t('workshop.step1.s1B3Label')}</strong> {t('workshop.step1.s1B3Body')}
              </li>
            </ul>
            <p>{t('workshop.step1.s1Summary')}</p>
            <FigureCard>
              <ClassicK8sVsAgents />
            </FigureCard>

            <div className="mt-5 flex items-center justify-between gap-3">
              <span className="font-mono text-xs text-fg-muted">2.1 / 2.3</span>
              <button
                type="button"
                onClick={() => goToSubStep(1)}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold text-fg hover:bg-card transition-colors cursor-pointer"
                style={{ borderColor: 'var(--accent)', background: 'color-mix(in srgb, var(--accent) 10%, var(--card))' }}
              >
                <span>{t('workshop.step1.nextSubBtn', { num: '2.2', label: t('workshop.step1.sub2Label') })}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </DocSection>
        </div>
      )}

      {/* Sub-step 2.2: gVisor */}
      {subStep === 1 && (
        <div key="sub-1" className="animate-rise">
          <DocSection heading={t('workshop.step1.s2Heading')}>
            <p>{t('workshop.step1.s2Summary')}</p>
            <FigureCard>
              <GvisorIsolation />
            </FigureCard>

            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => goToSubStep(0)}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium text-fg-muted hover:text-fg hover:bg-card transition-colors cursor-pointer"
                style={{ borderColor: 'var(--hairline)' }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>2.1 {t('workshop.step1.sub1Label')}</span>
              </button>
              <span className="font-mono text-xs text-fg-muted">2.2 / 2.3</span>
              <button
                type="button"
                onClick={() => goToSubStep(2)}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold text-fg hover:bg-card transition-colors cursor-pointer"
                style={{ borderColor: 'var(--accent)', background: 'color-mix(in srgb, var(--accent) 10%, var(--card))' }}
              >
                <span>{t('workshop.step1.nextSubBtn', { num: '2.3', label: t('workshop.step1.sub3Label') })}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </DocSection>
        </div>
      )}

      {/* Sub-step 2.3: Two Control Planes & Wake-Up Fast Path */}
      {subStep === 2 && (
        <div key="sub-2" className="animate-rise">
          <DocSection heading={t('workshop.step1.s3Heading')}>
            <p>{t('workshop.step1.s3Summary')}</p>
            <ol>
              <li>
                <strong>atenet:</strong> {t('workshop.step1.s3Step1')}
              </li>
              <li>
                <strong>ateapi:</strong> {t('workshop.step1.s3Step2')}
              </li>
              <li>
                <strong>atelet:</strong> {t('workshop.step1.s3Step3')}
              </li>
            </ol>
            <FigureCard>
              <TwoPlanesAndFastPath />
            </FigureCard>

            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => goToSubStep(1)}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium text-fg-muted hover:text-fg hover:bg-card transition-colors cursor-pointer"
                style={{ borderColor: 'var(--hairline)' }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>2.2 {t('workshop.step1.sub2Label')}</span>
              </button>
              <span className="font-mono text-xs text-fg-muted">2.3 / 2.3</span>
            </div>

            <DocNote title={t('workshop.step1.checkGkeTitle')}>
              <p className="!mt-0">{t('workshop.step1.checkGkeBody')}</p>
              <p className="!mt-2 !mb-0">{t('workshop.step1.playWhileWaitingHint')}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onSelectStep('step-1')}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium text-fg hover:bg-card transition-colors cursor-pointer"
                  style={{ borderColor: 'var(--hairline-strong)', background: 'var(--card)' }}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  {t('workshop.step1.checkGkeBtn')}
                </button>
                <button
                  type="button"
                  onClick={openArcade}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer hover:scale-[1.02] active:scale-95"
                  style={{
                    borderColor: 'var(--accent)',
                    background: 'color-mix(in srgb, var(--accent) 12%, var(--card))',
                    color: 'var(--accent)',
                  }}
                >
                  <Gamepad2 className="w-3.5 h-3.5" />
                  {t('workshop.step1.playWhileWaitingBtn')}
                </button>
                {gkeReady ? (
                  <span
                    className="inline-flex items-center gap-1.5 text-xs font-medium"
                    style={{ color: 'var(--green)' }}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {t('workshop.step1.checkGkeReady')}
                  </span>
                ) : gkeRunning ? (
                  <span
                    className="inline-flex items-center gap-1.5 text-xs font-medium"
                    style={{ color: 'var(--accent)' }}
                  >
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {t('workshop.step1.checkGkeRunning')}
                  </span>
                ) : null}
              </div>
            </DocNote>
          </DocSection>
        </div>
      )}
    </article>
  );
}
