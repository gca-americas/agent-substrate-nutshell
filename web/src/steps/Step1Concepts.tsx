import { useTranslation } from 'react-i18next';
import { DocHeader, DocSection } from '../components/WorkshopPanels';
import {
  ClassicK8sVsAgents,
  FigureCard,
  GvisorIsolation,
  TwoPlanesAndFastPath,
} from '../illustrations';

export function Step1Concepts() {
  const { t } = useTranslation();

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
      </DocSection>
    </article>
  );
}
