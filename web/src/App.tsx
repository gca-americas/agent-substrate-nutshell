import { useEffect, useState } from 'react';
import { Gamepad2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Ambience, StepShell, WorkshopStep } from './components';
import { AgentAdventureGame } from './components/AgentAdventureGame';
import { ArcadeProvider, useArcade } from './components/ArcadeContext';
import { ModeStatusBar } from './components/WorkshopPanels';
import { labApi, type LabState } from './lib/labApi';
import { BriefingView } from './steps/BriefingView';
import { Step1Concepts } from './steps/Step1Concepts';
import { Step2Setup } from './steps/Step2Setup';
import { Step3Substrate } from './steps/Step3Substrate';
import { Step4DemoIntro } from './steps/Step4DemoIntro';
import { Step3Egress } from './steps/Step3Egress';
import { Step4Agents } from './steps/Step4Agents';
import { Step6AliceAgent } from './steps/Step6AliceAgent';
import { Step5Templates } from './steps/Step5Templates';
import { Step6Multiplexing } from './steps/Step6Multiplexing';
import { Step7SshRecap } from './steps/Step7SshRecap';

const STEPS: WorkshopStep[] = [
  { id: 'step-1', stepNumber: 1, labelKey: 'workshop.steps.step1' },
  { id: 'step-2', stepNumber: 2, labelKey: 'workshop.steps.step2' },
  { id: 'step-3', stepNumber: 3, labelKey: 'workshop.steps.step3' },
  { id: 'step-4', stepNumber: 4, labelKey: 'workshop.steps.step4' },
  { id: 'step-5', stepNumber: 5, labelKey: 'workshop.steps.step5' },
  { id: 'step-6', stepNumber: 6, labelKey: 'workshop.steps.step6' },
  { id: 'step-7', stepNumber: 7, labelKey: 'workshop.steps.step7' },
  { id: 'step-8', stepNumber: 8, labelKey: 'workshop.steps.step8' },
  { id: 'step-9', stepNumber: 9, labelKey: 'workshop.steps.step9' },
  { id: 'step-10', stepNumber: 10, labelKey: 'workshop.steps.step10' },
];

function TopRightArcadeButton({ atStep23 }: { atStep23: boolean }) {
  const { enabled, openArcade, isWaiting } = useArcade();
  if (!enabled || (!atStep23 && !isWaiting)) return null;

  return (
    <button
      id="open-arcade-btn"
      type="button"
      onClick={openArcade}
      title="Play Agent Substrate Adventure while waiting"
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer hover:scale-[1.03] animate-rise"
      style={{
        borderColor: isWaiting ? 'var(--accent)' : 'var(--hairline-strong)',
        background: isWaiting
          ? 'color-mix(in srgb, var(--accent) 14%, var(--card))'
          : 'var(--card)',
        color: isWaiting ? 'var(--accent)' : 'var(--fg)',
      }}
    >
      <Gamepad2 className="w-3.5 h-3.5" />
      <span className="hidden sm:inline">Play</span>
    </button>
  );
}

export default function App() {
  const { t } = useTranslation();
  const [activeStep, setActiveStep] = useState<string>(() => {
    try {
      const qStep = new URLSearchParams(window.location.search).get('step');
      if (qStep) return qStep;
      return localStorage.getItem('substrate_workshop_step') || 'briefing';
    } catch {
      return 'briefing';
    }
  });
  const [labState, setLabState] = useState<LabState | null>(null);
  const [gameOpen, setGameOpen] = useState(false);
  const [step2SubStep, setStep2SubStep] = useState(0);
  const atStep23 = activeStep === 'step-2' && step2SubStep === 2;
  const isLiveMode = labState?.mode === 'live';

  useEffect(() => {
    if (!isLiveMode && gameOpen) {
      setGameOpen(false);
    }
  }, [isLiveMode, gameOpen]);

  useEffect(() => {
    try {
      localStorage.setItem('substrate_workshop_step', activeStep);
    } catch {
      // ignore storage quota errors
    }
  }, [activeStep]);

  useEffect(() => {
    labApi
      .getState()
      .then(setLabState)
      .catch(() => {});
  }, []);

  // Poll /api/lab/state whenever any background setup job is actively running,
  // regardless of which step the learner is currently viewing!
  const anyJobRunning = Boolean(
    labState?.jobs &&
      (labState.jobs.gke?.status === 'running' ||
        labState.jobs.substrate?.status === 'running' ||
        labState.jobs.mb?.status === 'running')
  );

  useEffect(() => {
    if (!anyJobRunning) return;
    const iv = setInterval(() => {
      labApi
        .getState()
        .then(setLabState)
        .catch(() => {});
    }, 900);
    return () => clearInterval(iv);
  }, [anyJobRunning]);

  const handleToggleMode = async (mode: 'live' | 'simulated') => {
    try {
      const res = await labApi.setMode(mode);
      setLabState(res.state);
    } catch {
      // ignore
    }
  };

  return (
    <ArcadeProvider
      enabled={isLiveMode}
      onOpen={() => setGameOpen(true)}
      externalWaiting={anyJobRunning}
    >
      <div className="min-h-screen bg-stage text-fg font-sans relative overflow-x-clip flex flex-col">
        <Ambience beam={false} />

        <StepShell
          title={t('workshop.title')}
          steps={STEPS}
          activeStepId={activeStep}
          onSelectStep={setActiveStep}
          enableKeyboardNav={!gameOpen}
          rightActions={<TopRightArcadeButton atStep23={atStep23} />}
          topBanner={
          <ModeStatusBar
            labState={labState}
            onToggleMode={handleToggleMode}
            onSelectStep={setActiveStep}
          />
        }
      >
        {activeStep === 'briefing' && (
          <BriefingView onStart={() => setActiveStep('step-1')} />
        )}
        {activeStep === 'step-1' && (
          <Step2Setup
            labState={labState}
            onStateChange={setLabState}
            onSelectStep={setActiveStep}
          />
        )}
        {activeStep === 'step-2' && (
          <Step1Concepts
            labState={labState}
            onSelectStep={setActiveStep}
            onSubStepChange={setStep2SubStep}
          />
        )}
        {activeStep === 'step-3' && (
          <Step3Substrate
            labState={labState}
            onStateChange={setLabState}
            onSelectStep={setActiveStep}
          />
        )}
        {activeStep === 'step-4' && (
          <Step4DemoIntro
            labState={labState}
            onStateChange={setLabState}
            onSelectStep={setActiveStep}
          />
        )}
        {activeStep === 'step-5' && (
          <Step4Agents labState={labState} onStateChange={setLabState} />
        )}
        {activeStep === 'step-6' && (
          <Step6AliceAgent labState={labState} onStateChange={setLabState} />
        )}
        {activeStep === 'step-7' && (
          <Step3Egress labState={labState} onStateChange={setLabState} />
        )}
        {activeStep === 'step-8' && (
          <Step5Templates labState={labState} onStateChange={setLabState} />
        )}
        {activeStep === 'step-9' && (
          <Step6Multiplexing labState={labState} onStateChange={setLabState} />
        )}
        {activeStep === 'step-10' && (
          <Step7SshRecap labState={labState} onStateChange={setLabState} />
        )}
      </StepShell>

        {isLiveMode && (
          <AgentAdventureGame
            open={gameOpen}
            onClose={() => setGameOpen(false)}
            labState={labState}
          />
        )}
      </div>
    </ArcadeProvider>
  );
}
