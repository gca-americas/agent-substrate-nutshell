import { ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  AnimatedSetupRunner,
  type ScriptStageBlock,
} from '../components/AnimatedSetupRunner';
import {
  DocHeader,
  DocSection,
  ReadOnlyFileDrawer,
} from '../components/WorkshopPanels';
import {
  FigureCard,
  MemoryBankProvisionAnimSvg,
  MemoryBankSetupSvg,
} from '../illustrations';
import { labApi, type LabState } from '../lib/labApi';

const MB_SCRIPT_BLOCKS: ScriptStageBlock[] = [
  {
    stage: 0,
    code: `gcloud iam service-accounts create demo-gemini-sa
gcloud artifacts repositories create demo-agents \\
  --repository-format=docker --location="\${GCE_REGION}"`,
  },
  {
    stage: 1,
    code: `kubectl ate create atespace agent-demo
sed "s/\\\${PROJECT_ID}/\${PROJECT_ID}/g" \\
  lab/0-credential-provider.yaml | kubectl apply -f -`,
  },
  {
    stage: 2,
    code: `API="https://us-central1-aiplatform.googleapis.com/v1beta1"
TOKEN="$(gcloud auth application-default print-access-token)"
curl -sS -X POST -H "Authorization: Bearer \${TOKEN}" \\
  "\${API}/projects/\${PROJECT_ID}/locations/us-central1/reasoningEngines" \\
  -d '{"displayName":"substrate-demo-memory-bank"}'`,
  },
  {
    stage: 3,
    code: `for FACT in "\${ALICE_FACTS[@]}"; do
  curl -sS -X POST "\${API}/\${ENGINE_NAME}/memories" \\
    -H "Authorization: Bearer \${TOKEN}" \\
    -d "{\\"scope\\":{\\"user_id\\":\\"alice\\"},\\"fact\\":\\"\${FACT}\\"}"
done`,
  },
];

export function Step4DemoIntro({
  labState,
  onStateChange,
  onSelectStep,
}: {
  labState: LabState | null;
  onStateChange: (s: LabState) => void;
  onSelectStep: (stepId: string) => void;
}) {
  const { t } = useTranslation();
  const memoryBankConsoleUrl =
    labState?.memory_bank_console_url ||
    `https://console.cloud.google.com/agent-platform/memory-bank?project=${encodeURIComponent(
      labState?.project_id || 'my-gcp-project'
    )}`;

  return (
    <article className="max-w-3xl mx-auto animate-rise">
      <DocHeader
        title={t('workshop.stepDemo.title')}
        lead={t('workshop.stepDemo.lead')}
      />

      {/* 1. Intro: What this setup creates for Alice & Bob */}
      <DocSection heading={t('workshop.stepDemo.introHeading')}>
        <p>{t('workshop.stepDemo.introLead')}</p>

        <ul>
          <li>
            <code className="doc-code">demo-gemini-sa</code> &{' '}
            <code className="doc-code">demo-agents</code>:{' '}
            {t('workshop.stepDemo.choiceRepo')}
          </li>
          <li>
            <code className="doc-code">agent-demo</code> &{' '}
            <code className="doc-code">0-credential-provider.yaml</code>:{' '}
            {t('workshop.stepDemo.choiceIam')}
          </li>
          <li>
            <code className="doc-code">substrate-demo-memory-bank</code>:{' '}
            {t('workshop.stepDemo.choiceMb')}
          </li>
          <li>
            <code className="doc-code">ALICE_FACTS</code>:{' '}
            {t('workshop.stepDemo.choiceSeed')}
          </li>
        </ul>

        <ReadOnlyFileDrawer
          file="lab/0-credential-provider.yaml"
          label={t('workshop.stepDemo.inspectCredProvider')}
        />

        <FigureCard>
          <MemoryBankSetupSvg />
        </FigureCard>
      </DocSection>

      {/* 2. Run the IAM & Memory Bank setup script */}
      <DocSection heading={t('workshop.stepDemo.s2Heading')}>
        <p>{t('workshop.stepDemo.s2Summary')}</p>

        <AnimatedSetupRunner
          id="run-setup-mb-btn"
          job={labState?.jobs?.mb}
          isDone={Boolean(labState?.memory_bank_ready)}
          autoCloseOnDone={false}
          runLabel={t('workshop.stepDemo.runSetupMbBtn')}
          runningLabel={t('workshop.stepDemo.runningSetupMbBtn')}
          doneBadgeLabel={t('workshop.stepDemo.mbReadyBadge')}
          scriptTitle="Demo IAM + Secret Refresher + Memory Bank"
          scriptBlocks={MB_SCRIPT_BLOCKS}
          stages={[
            t('workshop.stepDemo.mbStage1'),
            t('workshop.stepDemo.mbStage2'),
            t('workshop.stepDemo.mbStage3'),
            t('workshop.stepDemo.mbStage4'),
          ]}
          continueStep={{
            label: t('workshop.stepDemo.continueToEgressBtn'),
            onClick: () => onSelectStep('step-5'),
          }}
          renderIllustration={(stage, done) => (
            <MemoryBankProvisionAnimSvg
              stage={stage}
              done={done}
              engineId={labState?.agent_engine_id}
            />
          )}
          onStart={async () => {
            const res = await labApi.setupMemoryBank();
            onStateChange(res.state);
          }}
          extraActions={
            <a
              id="open-memory-console-link"
              href={memoryBankConsoleUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium text-fg-muted hover:text-fg hover:bg-overlay transition-colors cursor-pointer no-underline"
              style={{ borderColor: 'var(--hairline)' }}
            >
              <ExternalLink className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              <span>{t('workshop.stepDemo.viewMemoryBankConsole')}</span>
            </a>
          }
        />
      </DocSection>
    </article>
  );
}
