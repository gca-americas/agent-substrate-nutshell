import { useTranslation } from 'react-i18next';
import { ActionStepSequence } from '../components/DockerStepSequence';
import { LabFileExplorer } from '../components/LabFileExplorer';
import { DocHeader, DocSection } from '../components/WorkshopPanels';
import {
  FigureCard,
  TemplateActorsStepSvg,
  TemplateWorkerPoolStepSvg,
  WorkerPoolTemplatesSvg,
} from '../illustrations';
import { labApi, type LabState, type TemplateStepName } from '../lib/labApi';

const WORKERPOOL_CMD = `kubectl apply -f lab/1-workerpool.yaml
kubectl get pods -n agent-demo -l ate.dev/worker-pool=warm-gvisor-pool`;

const ACTORS_CMD = `kubectl ate create actor-template -f lab/2-adk-research-template.yaml
kubectl ate create actor-template -f lab/3-antigravity-template.yaml

for PAIR in "alice-research-adk:adk-research-agent" "bob-antigravity:antigravity-agent"; do
  ACTOR="\${PAIR%%:*}"; TPL="\${PAIR##*:}"
  kubectl ate create actor "\${ACTOR}" -a agent-demo --template "\${TPL}"
  kubectl ate create egress-policy "\${ACTOR}" -a agent-demo \\
    -f lab/4-gemini-egress-policy.yaml
done
kubectl ate get actor -a agent-demo`;

export function Step5Templates({
  labState,
  onStateChange,
}: {
  labState: LabState | null;
  onStateChange: (s: LabState) => void;
}) {
  const { t } = useTranslation();

  return (
    <article className="max-w-3xl mx-auto animate-rise">
      <DocHeader
        title={t('workshop.step5.title')}
        lead={t('workshop.step5.lead')}
      />

      {/* Top Illustration explaining WorkerPool vs ActorTemplates vs Actors */}
      <FigureCard caption={t('workshop.step5.diagramCaption')}>
        <WorkerPoolTemplatesSvg deployed={labState?.deployed} />
      </FigureCard>

      {/* 1. File Explorer explaining the two key settings */}
      <DocSection heading={t('workshop.step5.explorerHeading')}>
        <p>{t('workshop.step5.explorerLead')}</p>

        <LabFileExplorer
          scope="templates"
          defaultFile="lab/1-workerpool.yaml"
        />

        <ul>
          <li>
            <code className="doc-code">1-workerpool.yaml</code>:{' '}
            {t('workshop.step5.workerpoolNote')}
          </li>
          <li>
            <code className="doc-code">2-adk-research-template.yaml</code> &{' '}
            <code className="doc-code">3-antigravity-template.yaml</code>:{' '}
            {t('workshop.step5.templatesNote')}
          </li>
        </ul>
      </DocSection>

      {/* 2. Step-by-step script execution with per-step illustrations & terminals */}
      <DocSection heading={t('workshop.step5.deployHeading')}>
        <p>{t('workshop.step5.deployLead')}</p>

        <ActionStepSequence<TemplateStepName>
          idPrefix="templates"
          savedLogs={labState?.template_logs}
          onRunStep={step => labApi.templateStep(step)}
          onStateChange={onStateChange}
          steps={[
            {
              step: 'workerpool',
              heading: t('workshop.step5.s1WpHeading'),
              lead: t('workshop.step5.s1WpLead'),
              code: WORKERPOOL_CMD,
              buttonLabel: t('workshop.step5.s1WpBtn'),
              busyLabel: t('workshop.step5.s1WpBusy'),
              doneLabel: t('workshop.step5.s1WpDone'),
              renderIllustration: ({ busy, done }) => (
                <TemplateWorkerPoolStepSvg busy={busy} done={done} />
              ),
            },
            {
              step: 'actors',
              heading: t('workshop.step5.s2ActorsHeading'),
              lead: t('workshop.step5.s2ActorsLead'),
              code: ACTORS_CMD,
              buttonLabel: t('workshop.step5.s2ActorsBtn'),
              busyLabel: t('workshop.step5.s2ActorsBusy'),
              doneLabel: t('workshop.step5.s2ActorsDone'),
              renderIllustration: ({ busy, done }) => (
                <TemplateActorsStepSvg busy={busy} done={done} />
              ),
            },
          ]}
        />
      </DocSection>
    </article>
  );
}
