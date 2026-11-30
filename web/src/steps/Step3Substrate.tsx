import { useTranslation } from 'react-i18next';
import {
  AnimatedSetupRunner,
  type ScriptStageBlock,
} from '../components/AnimatedSetupRunner';
import { DocHeader, DocSection } from '../components/WorkshopPanels';
import {
  AteSystemArchitectureSvg,
  FigureCard,
  SubstrateAteSystemAnimSvg,
} from '../illustrations';
import { labApi, type LabState } from '../lib/labApi';

const SUBSTRATE_SCRIPT_BLOCKS: ScriptStageBlock[] = [
  {
    stage: 0,
    code: `git clone --branch v1.0.0 --depth 1 \\
  https://github.com/agent-substrate/substrate.git \\
  /tmp/substrate`,
  },
  {
    stage: 1,
    code: `(
  cd /tmp/substrate
  GOTOOLCHAIN=auto go install ./cmd/kubectl-ate
  export PATH="$(go env GOPATH)/bin:$PATH"`,
  },
  {
    stage: 2,
    code: `  SNAPSHOT_LOCATION="gs://\${BUCKET_NAME}/" \\
  SNAPSHOT_TRANSFER_GSA_NAME="ate-snapshot-transfer" \\
  ATE_CREDENTIAL_PROVIDER='{"name":"k8s.io"}' \\
  GOTOOLCHAIN=auto go run ./cmd/ate-setup deploy ate-system \\
    --image-repo=ghcr.io/agent-substrate/substrate \\
    --image-tag=v1.0.0 \\
    --ateapi-postgres-storage-class=standard \\
    --ingress-allowed-spiffe-ids=spiffe://cluster.local/ns/ate-system/sa/atenet-client
)`,
  },
  {
    stage: 3,
    code: 'kubectl get pods -n ate-system',
  },
];

export function Step3Substrate({
  labState,
  onStateChange,
  onSelectStep,
}: {
  labState: LabState | null;
  onStateChange: (s: LabState) => void;
  onSelectStep: (stepId: string) => void;
}) {
  const { t } = useTranslation();

  return (
    <article className="max-w-3xl mx-auto animate-rise">
      <DocHeader
        title={t('workshop.stepSub.title')}
        lead={t('workshop.stepSub.lead')}
      />

      {/* 1. Intro: What gets deployed onto GKE */}
      <DocSection heading={t('workshop.stepSub.introHeading')}>
        <p>{t('workshop.stepSub.introLead')}</p>

        <ul>
          <li>
            <strong>{t('workshop.stepSub.planeCliLabel')}</strong>{' '}
            {t('workshop.stepSub.planeCliBody')}
          </li>
          <li>
            <strong>{t('workshop.stepSub.planeControlLabel')}</strong>{' '}
            {t('workshop.stepSub.planeControlBody')}
          </li>
          <li>
            <strong>{t('workshop.stepSub.planeDataLabel')}</strong>{' '}
            {t('workshop.stepSub.planeDataBody')}
          </li>
          <li>
            <strong>{t('workshop.stepSub.planeCredLabel')}</strong>{' '}
            {t('workshop.stepSub.planeCredBody')}
          </li>
        </ul>

        <FigureCard>
          <AteSystemArchitectureSvg />
        </FigureCard>
      </DocSection>

      {/* 2. Run the installer script */}
      <DocSection heading={t('workshop.stepSub.s1Heading')}>
        <p>{t('workshop.stepSub.s1Intro')}</p>

        <AnimatedSetupRunner
          id="run-setup-substrate-btn"
          job={labState?.jobs?.substrate}
          isDone={Boolean(labState?.substrate_ready)}
          autoCloseOnDone={false}
          runLabel={t('workshop.stepSub.runBtn')}
          runningLabel={t('workshop.stepSub.runningBtn')}
          doneBadgeLabel={t('workshop.stepSub.readyBadge')}
          scriptTitle="kubectl-ate + ate-setup deploy ate-system"
          scriptBlocks={SUBSTRATE_SCRIPT_BLOCKS}
          stages={[
            t('workshop.stepSub.subStage1'),
            t('workshop.stepSub.subStage2'),
            t('workshop.stepSub.subStage3'),
            t('workshop.stepSub.subStage4'),
          ]}
          continueStep={{
            label: t('workshop.stepSub.continueToDemoBtn'),
            onClick: () => onSelectStep('step-4'),
          }}
          renderIllustration={(stage, done) => (
            <SubstrateAteSystemAnimSvg
              stage={stage}
              done={done}
              bucketName={labState?.bucket_name}
            />
          )}
          onStart={async () => {
            const res = await labApi.setupSubstrate();
            onStateChange(res.state);
          }}
        />
      </DocSection>
    </article>
  );
}
