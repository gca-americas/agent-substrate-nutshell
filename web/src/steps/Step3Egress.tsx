import { useTranslation } from 'react-i18next';
import { ActionStepSequence } from '../components/DockerStepSequence';
import { LabFileExplorer } from '../components/LabFileExplorer';
import { DocHeader, DocSection } from '../components/WorkshopPanels';
import {
  EgressCredRefresherSvg,
  EgressPushImagesSvg,
  EgressVerifyStubSvg,
  FigureCard,
  ZeroSecretsEgress,
} from '../illustrations';
import { labApi, type EgressStepName, type LabState } from '../lib/labApi';

const CRED_CMD = `sed "s/\\\${PROJECT_ID}/\${PROJECT_ID}/g" lab/0-credential-provider.yaml | kubectl apply -f -
kubectl get secret gemini-platform-creds -n agent-demo`;

const VERIFY_CMD = `curl -sS -H "Metadata-Flavor: Google" \\
  http://127.0.0.1:18321/computeMetadata/v1/instance/service-accounts/default/token`;

const PUSH_CMD = `gcloud auth configure-docker "\${GCE_REGION}-docker.pkg.dev" --quiet

for IMG in antigravity-coder adk-researcher; do
  docker tag "\${IMG}:local" \\
    "\${GCE_REGION}-docker.pkg.dev/\${PROJECT_ID}/demo-agents/\${IMG}:v1"
  docker push \\
    "\${GCE_REGION}-docker.pkg.dev/\${PROJECT_ID}/demo-agents/\${IMG}:v1"
done`;

export function Step3Egress({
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
        title={t('workshop.step3.title')}
        lead={t('workshop.step3.lead')}
      />

      {/* 1. Zero-Secrets Egress Concept + Interactive Header Diagram */}
      <DocSection heading={t('workshop.step3.conceptHeading')}>
        <p>{t('workshop.step3.conceptSummary')}</p>
        <FigureCard caption={t('workshop.step3.conceptCaption')}>
          <ZeroSecretsEgress />
        </FigureCard>
      </DocSection>

      {/* 2. File Explorer for 4-gemini-egress-policy.yaml, 0-credential-provider.yaml, and entrypoint.py */}
      <DocSection heading={t('workshop.step3.explorerHeading')}>
        <p>{t('workshop.step3.explorerLead')}</p>

        <LabFileExplorer
          scope="egress"
          defaultFile="lab/4-gemini-egress-policy.yaml"
        />

        <ul>
          <li>
            <code className="doc-code">4-gemini-egress-policy.yaml</code>:{' '}
            {t('workshop.step3.policyNote')}
          </li>
          <li>
            <code className="doc-code">0-credential-provider.yaml</code>:{' '}
            {t('workshop.step3.credNote')}
          </li>
          <li>
            <code className="doc-code">entrypoint.py</code>:{' '}
            {t('workshop.step3.entrypointNote')}
          </li>
        </ul>
      </DocSection>

      {/* 3. Step-by-step Install, Test, & Push to Artifact Registry */}
      <DocSection heading={t('workshop.step3.runHeading')}>
        <p>{t('workshop.step3.runLead')}</p>

        <ActionStepSequence<EgressStepName>
          idPrefix="egress"
          savedLogs={labState?.egress_logs}
          onRunStep={step => labApi.egressStep(step)}
          onStateChange={onStateChange}
          steps={[
            {
              step: 'cred',
              heading: t('workshop.step3.s1CredHeading'),
              lead: t('workshop.step3.s1CredLead'),
              code: CRED_CMD,
              buttonLabel: t('workshop.step3.s1CredBtn'),
              busyLabel: t('workshop.step3.s1CredBusy'),
              doneLabel: t('workshop.step3.s1CredDone'),
              renderIllustration: ({ busy, done }) => (
                <EgressCredRefresherSvg busy={busy} done={done} />
              ),
            },
            {
              step: 'verify',
              heading: t('workshop.step3.s2VerifyHeading'),
              lead: t('workshop.step3.s2VerifyLead'),
              code: VERIFY_CMD,
              buttonLabel: t('workshop.step3.s2VerifyBtn'),
              busyLabel: t('workshop.step3.s2VerifyBusy'),
              doneLabel: t('workshop.step3.s2VerifyDone'),
              renderIllustration: ({ busy, done }) => (
                <EgressVerifyStubSvg busy={busy} done={done} />
              ),
            },
            {
              step: 'push',
              heading: t('workshop.step3.s3PushHeading'),
              lead: t('workshop.step3.s3PushLead'),
              code: PUSH_CMD,
              buttonLabel: t('workshop.step3.s3PushBtn'),
              busyLabel: t('workshop.step3.s3PushBusy'),
              doneLabel: t('workshop.step3.s3PushDone'),
              renderIllustration: ({ busy, done }) => (
                <EgressPushImagesSvg busy={busy} done={done} />
              ),
            },
          ]}
        />
      </DocSection>
    </article>
  );
}
