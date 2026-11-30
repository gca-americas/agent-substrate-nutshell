import { useTranslation } from 'react-i18next';
import { DockerStepSequence } from '../components/DockerStepSequence';
import { LabFileExplorer } from '../components/LabFileExplorer';
import { DocHeader, DocNote, DocSection } from '../components/WorkshopPanels';
import {
  DockerAliceTurn1Svg,
  DockerAliceTurn2Svg,
  DockerBuildStepSvg,
  DockerRunStepSvg,
  DockerStopStepSvg,
  DualContainerCutawaySvg,
  FigureCard,
} from '../illustrations';
import type { LabState } from '../lib/labApi';

const ALICE_BUILD_CMD = `docker build -t adk-researcher:local lab/agents/adk-researcher`;

const ALICE_RUN_CMD = `docker run -d --rm --name alice-local --network=host \\
  -e PORT=18081 \\
  -e GOOGLE_GENAI_USE_VERTEXAI=true \\
  -e GOOGLE_CLOUD_PROJECT="\${PROJECT_ID}" \\
  -e GOOGLE_CLOUD_LOCATION=global \\
  -e MEMORY_BANK_LOCATION=us-central1 \\
  -e GEMINI_AGENT_ENGINE_ID="\${GEMINI_AGENT_ENGINE_ID}" \\
  -e GCE_METADATA_HOST="\${GCE_METADATA_HOST:-}" \\
  adk-researcher:local python3 -u /app/app.py`;

const ALICE_QUERY1_CMD = `curl -sS -X POST http://127.0.0.1:18081/ \\
  -d '{"prompt":"Recall my Acme FinTech memories and save notes to 1-research-notes.md."}'`;

const ALICE_QUERY2_CMD = `curl -sS -X POST http://127.0.0.1:18081/ \\
  -d '{"prompt":"From those notes, save a 3-row CSV comparison to 2-comparison.csv."}'`;

const ALICE_STOP_CMD = `docker stop alice-local`;

export function Step6AliceAgent({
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
        title={t('workshop.stepAlice.title')}
        lead={t('workshop.stepAlice.lead')}
      />

      {/* 1. Inspect Alice's Google ADK Container */}
      <DocSection heading={t('workshop.stepAlice.aliceSectionHeading')}>
        <p>{t('workshop.stepAlice.aliceSectionLead')}</p>

        <LabFileExplorer
          scope="alice"
          defaultFile="lab/agents/adk-researcher/Dockerfile"
        />

        <ul>
          <li>
            <code className="doc-code">Dockerfile</code> &{' '}
            <code className="doc-code">requirements.txt</code>:{' '}
            {t('workshop.stepAlice.aliceDockerfileNote')}
          </li>
          <li>
            <code className="doc-code">app.py</code>:{' '}
            {t('workshop.stepAlice.aliceAppNote')}
          </li>
          <li>
            <code className="doc-code">entrypoint.py</code> &{' '}
            <code className="doc-code">ws_sshd.py</code>:{' '}
            {t('workshop.stepAlice.aliceHelpersNote')}
          </li>
        </ul>

        <FigureCard>
          <DualContainerCutawaySvg built={labState?.images_built} />
        </FigureCard>
      </DocSection>

      {/* 2. Test Alice's Container step-by-step in Docker (Cloud Shell) */}
      <DocSection heading={t('workshop.stepAlice.aliceDockerHeading')}>
        <p>{t('workshop.stepAlice.aliceDockerLead')}</p>

        <DockerStepSequence
          target="alice"
          savedLogs={labState?.docker_logs?.alice}
          onStateChange={onStateChange}
          steps={[
            {
              step: 'build',
              heading: t('workshop.stepAlice.s1BuildHeading'),
              lead: t('workshop.stepAlice.s1BuildLead'),
              code: ALICE_BUILD_CMD,
              buttonLabel: t('workshop.stepAlice.s1BuildBtn'),
              busyLabel: t('workshop.stepAlice.s1BuildBusy'),
              doneLabel: t('workshop.stepAlice.s1BuildDone'),
              renderIllustration: ({ busy, done }) => (
                <DockerBuildStepSvg agent="alice" busy={busy} done={done} />
              ),
            },
            {
              step: 'run',
              heading: t('workshop.stepAlice.s2RunHeading'),
              lead: t('workshop.stepAlice.s2RunLead'),
              code: ALICE_RUN_CMD,
              buttonLabel: t('workshop.stepAlice.s2RunBtn'),
              busyLabel: t('workshop.stepAlice.s2RunBusy'),
              doneLabel: t('workshop.stepAlice.s2RunDone'),
              renderIllustration: ({ busy, done }) => (
                <DockerRunStepSvg agent="alice" busy={busy} done={done} />
              ),
            },
            {
              step: 'query',
              heading: t('workshop.stepAlice.s3QueryHeading'),
              lead: t('workshop.stepAlice.s3QueryLead'),
              code: ALICE_QUERY1_CMD,
              buttonLabel: t('workshop.stepAlice.s3QueryBtn'),
              busyLabel: t('workshop.stepAlice.s3QueryBusy'),
              doneLabel: t('workshop.stepAlice.s3QueryDone'),
              renderIllustration: ({ busy, done }) => (
                <DockerAliceTurn1Svg busy={busy} done={done} />
              ),
            },
            {
              step: 'query2',
              heading: t('workshop.stepAlice.s4Query2Heading'),
              lead: t('workshop.stepAlice.s4Query2Lead'),
              code: ALICE_QUERY2_CMD,
              buttonLabel: t('workshop.stepAlice.s4Query2Btn'),
              busyLabel: t('workshop.stepAlice.s4Query2Busy'),
              doneLabel: t('workshop.stepAlice.s4Query2Done'),
              renderIllustration: ({ busy, done }) => (
                <DockerAliceTurn2Svg busy={busy} done={done} />
              ),
            },
            {
              step: 'stop',
              heading: t('workshop.stepAlice.s5StopHeading'),
              lead: t('workshop.stepAlice.s5StopLead'),
              code: ALICE_STOP_CMD,
              buttonLabel: t('workshop.stepAlice.s5StopBtn'),
              busyLabel: t('workshop.stepAlice.s5StopBusy'),
              doneLabel: t('workshop.stepAlice.s5StopDone'),
              renderIllustration: ({ busy, done }) => (
                <DockerStopStepSvg agent="alice" busy={busy} done={done} />
              ),
            },
          ]}
        />

        <DocNote title={t('workshop.stepAlice.whyNextTitle')}>
          {t('workshop.stepAlice.whyNextBody')}
        </DocNote>
      </DocSection>
    </article>
  );
}
