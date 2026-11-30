import React, { useState } from 'react';
import { CheckCircle2, Maximize2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DiagramLightbox } from '../illustrations/parts';
import { PlayWhileWaitingButton, useArcadeWaiting } from './ArcadeContext';
import {
  DocCodeBlock,
  RunButton,
  TerminalBlock,
} from './WorkshopPanels';
import {
  labApi,
  type DockerStepLogs,
  type DockerStepName,
  type LabState,
} from '../lib/labApi';

export interface ActionStepSpec<K extends string> {
  step: K;
  heading: string;
  lead: string;
  code: string;
  buttonLabel: string;
  busyLabel: string;
  doneLabel: string;
  renderIllustration?: (state: { busy: boolean; done: boolean }) => React.ReactNode;
}

export function ActionStepSequence<K extends string>({
  idPrefix,
  steps,
  savedLogs,
  onRunStep,
  onStateChange,
  onActiveStepChange,
}: {
  idPrefix: string;
  steps: ActionStepSpec<K>[];
  savedLogs?: Partial<Record<K, string>>;
  onRunStep: (step: K) => Promise<{ state: LabState; terminal: string }>;
  onStateChange: (s: LabState) => void;
  onActiveStepChange?: (step: K | null) => void;
}) {
  const { t } = useTranslation();
  const [busyStep, setBusyStep] = useState<K | null>(null);
  const [zoomedStep, setZoomedStep] = useState<K | null>(null);
  useArcadeWaiting(busyStep !== null);
  const [localLogs, setLocalLogs] = useState<Partial<Record<K, string>>>({});
  const [errors, setErrors] = useState<Partial<Record<K, string>>>({});

  const handleRun = async (spec: ActionStepSpec<K>) => {
    setBusyStep(spec.step);
    onActiveStepChange?.(spec.step);
    setErrors(prev => ({ ...prev, [spec.step]: undefined }));
    setLocalLogs(prev => ({
      ...prev,
      [spec.step]: `$ ${spec.code}\n...`,
    }));
    try {
      const res = await onRunStep(spec.step);
      onStateChange(res.state);
      setLocalLogs(prev => ({ ...prev, [spec.step]: res.terminal }));
    } catch (e) {
      setErrors(prev => ({
        ...prev,
        [spec.step]: e instanceof Error ? e.message : String(e),
      }));
    } finally {
      setBusyStep(null);
      onActiveStepChange?.(null);
    }
  };

  return (
    <div className="space-y-6 mt-4">
      {steps.map(spec => {
        const savedOut = savedLogs?.[spec.step] || '';
        const output = localLogs[spec.step] || savedOut;
        const err = errors[spec.step] || null;
        const isBusy = busyStep === spec.step;
        const isDone = Boolean(savedOut) && !isBusy && !err;
        const isZoomed = zoomedStep === spec.step;

        return (
          <div
            key={spec.step}
            className="lg:-mx-14 xl:-mx-24 rounded-xl border p-4 sm:p-5"
            style={{ borderColor: 'var(--hairline)', background: 'var(--card)' }}
          >
            <h3 className="text-sm sm:text-base font-semibold text-fg m-0">
              {spec.heading}
            </h3>
            <p className="text-sm text-fg-muted mt-1 mb-2.5">{spec.lead}</p>

            {spec.renderIllustration && (
              <>
                <div
                  className="group my-3.5 rounded-xl border p-3.5 sm:p-4 overflow-x-auto"
                  style={{ borderColor: 'var(--hairline)', background: 'var(--overlay)' }}
                >
                  <div className="flex justify-end mb-1">
                    <button
                      type="button"
                      onClick={() => setZoomedStep(spec.step)}
                      className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-mono text-fg-muted hover:text-fg bg-card/90 transition-colors cursor-pointer"
                      style={{ borderColor: 'var(--hairline)' }}
                      aria-label={t('workshop.runner.enlarge')}
                    >
                      <Maximize2 className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                      <span>{t('workshop.runner.enlarge')}</span>
                    </button>
                  </div>

                  <div
                    onClick={() => setZoomedStep(spec.step)}
                    className="min-w-[520px] w-full cursor-zoom-in [&_svg]:w-full [&_svg]:h-auto"
                  >
                    {spec.renderIllustration({ busy: isBusy, done: isDone })}
                  </div>
                </div>

                <DiagramLightbox
                  open={isZoomed}
                  title={spec.heading}
                  caption={spec.lead}
                  onClose={() => setZoomedStep(null)}
                  footer={
                    <div>
                      <DocCodeBlock code={spec.code} />
                      <div className="flex flex-wrap items-center gap-3 mt-2">
                        <RunButton
                          id={`${idPrefix}-${spec.step}-modal-btn`}
                          onClick={() => handleRun(spec)}
                          busy={isBusy}
                          label={spec.buttonLabel}
                          busyLabel={spec.busyLabel}
                        />
                        {isBusy && <PlayWhileWaitingButton />}
                        {isDone && (
                          <span
                            className="inline-flex items-center gap-1.5 text-xs font-mono"
                            style={{ color: 'var(--green)' }}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            {spec.doneLabel}
                          </span>
                        )}
                      </div>
                      {(output || err) && <TerminalBlock output={output} error={err} />}
                    </div>
                  }
                >
                  {spec.renderIllustration({ busy: isBusy, done: isDone })}
                </DiagramLightbox>
              </>
            )}

            <DocCodeBlock code={spec.code} />

            <div className="flex flex-wrap items-center gap-3 mt-2">
              <RunButton
                id={`${idPrefix}-${spec.step}-btn`}
                onClick={() => handleRun(spec)}
                busy={isBusy}
                label={spec.buttonLabel}
                busyLabel={spec.busyLabel}
              />
              {isBusy && <PlayWhileWaitingButton />}
              {isDone && (
                <span
                  className="inline-flex items-center gap-1.5 text-xs font-mono"
                  style={{ color: 'var(--green)' }}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {spec.doneLabel}
                </span>
              )}
            </div>

            {(output || err) && (
              <TerminalBlock output={output} error={err} />
            )}
          </div>
        );
      })}
    </div>
  );
}

export type DockerSubStepSpec = ActionStepSpec<DockerStepName>;

export function DockerStepSequence({
  target,
  steps,
  savedLogs,
  onStateChange,
}: {
  target: 'bob' | 'alice';
  steps: DockerSubStepSpec[];
  savedLogs?: DockerStepLogs;
  onStateChange: (s: LabState) => void;
}) {
  return (
    <ActionStepSequence
      idPrefix={`docker-${target}`}
      steps={steps}
      savedLogs={savedLogs}
      onRunStep={step => labApi.testDocker(target, step)}
      onStateChange={onStateChange}
    />
  );
}
