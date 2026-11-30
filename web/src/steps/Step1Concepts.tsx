import { ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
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
}

export function Step1Concepts({ labState, onSelectStep }: Props) {
  const { t } = useTranslation();
  const gkeReady = Boolean(labState?.gke_ready);
  const gkeRunning = labState?.jobs?.gke?.status === 'running';

  return (
    <article className="max-w-3xl mx-auto animate-rise">
      <DocHeader
        title={t('workshop.step1.title')}
        lead={t('workshop.step1.lead')}
      />

      {/* 1. Classic K8s vs Stateful 95%-Idle Agents */}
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
      </DocSection>

      {/* 2. gVisor */}
      <DocSection heading={t('workshop.step1.s2Heading')}>
        <p>{t('workshop.step1.s2Summary')}</p>
        <FigureCard>
          <GvisorIsolation />
        </FigureCard>
      </DocSection>

      {/* 3. Two Control Planes & Wake-Up Fast Path */}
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

        <DocNote title={t('workshop.step1.checkGkeTitle')}>
          <p className="!mt-0">{t('workshop.step1.checkGkeBody')}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onSelectStep('step-1')}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium text-fg hover:bg-card transition-colors cursor-pointer"
              style={{ borderColor: 'var(--hairline-strong)', background: 'var(--card)' }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {t('workshop.step1.checkGkeBtn')}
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
    </article>
  );
}
