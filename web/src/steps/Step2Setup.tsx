import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AnimatedSetupRunner,
  type ScriptStageBlock,
} from '../components/AnimatedSetupRunner';
import { DocHeader, DocSection } from '../components/WorkshopPanels';
import {
  FigureCard,
  GkeClusterFoundationSvg,
  GkeProvisionAnimSvg,
} from '../illustrations';
import { labApi, type LabState } from '../lib/labApi';

const GKE_SCRIPT_BLOCKS: ScriptStageBlock[] = [
  {
    stage: 0,
    code: `git clone https://github.com/ai-on-gke/substrate-gke.git \\
  /tmp/substrate-gke`,
  },
  {
    stage: 1,
    code: `(
  cd /tmp/substrate-gke/tools/setup-gcp
  GOTOOLCHAIN=auto go run . bootstrap \\
    --project-id="\${PROJECT_ID}" \\
    --region="\${GCE_REGION}" \\
    --cluster-name="\${CLUSTER_NAME}" \\
    --cluster-location="\${CLUSTER_LOCATION}" \\
    --release-channel=rapid \\
    --machine-type=e2-standard-4 \\
    --enable-nested-virtualization=false \\
    --separate-system-nodes=false \\`,
  },
  {
    stage: 2,
    code: `    --bucket-name="\${BUCKET_NAME}"
)`,
  },
  {
    stage: 3,
    code: `KUBECONFIG="$PWD/lab/.kubeconfig" \\
  gcloud container clusters get-credentials "\${CLUSTER_NAME}" \\
  --location="\${CLUSTER_LOCATION}" --project="\${PROJECT_ID}"
export KUBECONFIG="$PWD/lab/.kubeconfig"`,
  },
];

export function Step2Setup({
  labState,
  onStateChange,
  onSelectStep,
}: {
  labState: LabState | null;
  onStateChange: (s: LabState) => void;
  onSelectStep: (stepId: string) => void;
}) {
  const { t } = useTranslation();
  const [drawerOpen, setDrawerOpen] = useState(
    () =>
      labState?.jobs?.gke?.status === 'running' ||
      labState?.jobs?.gke?.status === 'done'
  );

  return (
    <article className="max-w-3xl mx-auto animate-rise">
      <DocHeader
        title={t('workshop.step2.title')}
        lead={t('workshop.step2.lead')}
      />

      {!drawerOpen && (
        <FigureCard>
          <GkeClusterFoundationSvg />
        </FigureCard>
      )}

      <DocSection heading={t('workshop.step2.s1Heading')}>
        <p>{t('workshop.step2.s1Intro')}</p>

        <AnimatedSetupRunner
          id="run-setup-gke-btn"
          job={labState?.jobs?.gke}
          isDone={Boolean(labState?.gke_ready)}
          autoCloseOnDone={false}
          runLabel={t('workshop.step2.runSetupGkeBtn')}
          runningLabel={t('workshop.step2.runningSetupGkeBtn')}
          doneBadgeLabel={t('workshop.step2.gkeReadyBadge')}
          scriptTitle="substrate-gke bootstrap + get-credentials"
          scriptBlocks={GKE_SCRIPT_BLOCKS}
          stages={[
            t('workshop.step2.gkeStage1'),
            t('workshop.step2.gkeStage2'),
            t('workshop.step2.gkeStage3'),
            t('workshop.step2.gkeStage4'),
          ]}
          onDrawerChange={setDrawerOpen}
          continueStep={{
            label: t('workshop.step2.continueToConceptsBtn'),
            hint: t('workshop.step2.whileProvisioningHint'),
            onClick: () => onSelectStep('step-2'),
          }}
          renderIllustration={(stage, done) => (
            <GkeProvisionAnimSvg
              stage={stage}
              done={done}
              projectId={labState?.project_id}
              clusterName={labState?.cluster_name}
              bucketName={labState?.bucket_name}
            />
          )}
          onStart={async () => {
            const res = await labApi.setupGke();
            onStateChange(res.state);
          }}
        />

        <ul>
          <li>
            <code className="doc-code">--release-channel=rapid</code>:{' '}
            {t('workshop.step2.choiceRapid')}
          </li>
          <li>
            <code className="doc-code">--machine-type=e2-standard-4</code> &{' '}
            <code className="doc-code">--enable-nested-virtualization=false</code>:{' '}
            {t('workshop.step2.choiceVm')}
          </li>
          <li>
            <code className="doc-code">--separate-system-nodes=false</code>:{' '}
            {t('workshop.step2.choiceDpV2')}
          </li>
          <li>
            <code className="doc-code">--bucket-name=&quot;$&#123;BUCKET_NAME&#125;&quot;</code>:{' '}
            {t('workshop.step2.choiceBucket')}
          </li>
        </ul>
      </DocSection>
    </article>
  );
}
