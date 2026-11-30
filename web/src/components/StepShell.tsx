import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { TopNav, WorkshopStep } from './TopNav';
import { CatchUp } from './CatchUp';

export interface StepShellProps {
  steps: WorkshopStep[];
  activeStepId: string;
  onSelectStep: (stepId: string) => void;
  homeId?: string;
  title?: string;
  logo?: React.ReactNode;
  topBanner?: React.ReactNode;
  rightActions?: React.ReactNode;
  apiBase?: string;
  enableKeyboardNav?: boolean;
  children: React.ReactNode;
}

/**
 * Standard workshop frame: TopNav on top, CatchUp banner for steps > 1,
 * step content in the center, and Back/Next controls at the bottom.
 */
export function StepShell({
  steps,
  activeStepId,
  onSelectStep,
  homeId = 'briefing',
  title,
  logo,
  topBanner,
  rightActions,
  apiBase = '/api/workbench',
  enableKeyboardNav = true,
  children,
}: StepShellProps) {
  const { t } = useTranslation();
  const stepOrder = steps.map(s => s.id);
  const index = steps.findIndex(
    s => s.id === activeStepId || Boolean(s.aliases && s.aliases.includes(activeStepId))
  );

  const prevStep = index > 0 ? steps[index - 1] : undefined;
  const nextStep = index >= 0 && index < steps.length - 1 ? steps[index + 1] : undefined;

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [activeStepId]);

  useEffect(() => {
    if (!enableKeyboardNav) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight' && nextStep) onSelectStep(nextStep.id);
      if (e.key === 'ArrowLeft' && prevStep) onSelectStep(prevStep.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enableKeyboardNav, nextStep, prevStep, onSelectStep]);

  return (
    <div className="relative z-10 flex flex-col min-h-screen">
      <header
        className="sticky top-0 z-50 backdrop-blur-xl"
        style={{ background: 'color-mix(in srgb, var(--color-stage) 92%, transparent)' }}
      >
        {topBanner}
        <TopNav
          steps={steps}
          activeStepId={activeStepId}
          onSelectStep={onSelectStep}
          homeId={homeId}
          title={title}
          logo={logo}
          rightActions={rightActions}
        />
      </header>

      <main className="flex flex-1 flex-col">
        <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 md:px-8 md:py-10">
          {index > 0 && (
            <CatchUp
              stepOrder={stepOrder}
              activeStepId={steps[index].id}
              apiBase={apiBase}
            />
          )}
          {children}
        </div>

        {index >= 0 && (
          <div className="flex items-center justify-center gap-3 px-6 pb-8 pt-2">
            {prevStep ? (
              <button
                type="button"
                onClick={() => onSelectStep(prevStep.id)}
                className="rounded-full border border-hairline px-5 py-2.5 text-sm font-semibold text-fg-muted transition-colors hover:text-fg cursor-pointer"
              >
                ← {t('workbench.stepShell.back')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSelectStep(homeId)}
                className="rounded-full border border-hairline px-5 py-2.5 text-sm font-semibold text-fg-muted transition-colors hover:text-fg cursor-pointer"
              >
                ← {t('workbench.topNav.briefing')}
              </button>
            )}

            <span className="min-w-28 text-center font-mono text-xs text-fg-muted">
              {t('workbench.stepShell.stepProgress', {
                current: index + 1,
                total: steps.length,
              })}
            </span>

            {nextStep ? (
              <button
                type="button"
                onClick={() => onSelectStep(nextStep.id)}
                className="group flex items-center gap-2 rounded-full px-7 py-2.5 text-sm font-semibold bg-vibe-cyan text-slate-950 hover:bg-vibe-cyan/90 transition-all cursor-pointer shadow-sm"
              >
                <span>{t('workbench.stepShell.next')}</span>
                <span className="transition-transform group-hover:translate-x-1">→</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSelectStep(homeId)}
                className="rounded-full border border-hairline px-7 py-2.5 text-sm font-semibold transition-colors hover:text-fg cursor-pointer"
              >
                {t('workbench.stepShell.backToStart')}
              </button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default StepShell;
