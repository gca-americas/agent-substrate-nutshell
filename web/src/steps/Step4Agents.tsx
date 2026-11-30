import { useTranslation } from 'react-i18next';
import { DockerStepSequence } from '../components/DockerStepSequence';
import { LabFileExplorer } from '../components/LabFileExplorer';
import { DocHeader, DocSection } from '../components/WorkshopPanels';
import {
  DemoTopologySvg,
  DockerBobQuerySvg,
  DockerBuildStepSvg,
  DockerRunStepSvg,
  DockerStopStepSvg,
  FigureCard,
} from '../illustrations';
import type { LabState } from '../lib/labApi';

const BOB_BUILD_CMD = `docker build -t antigravity-coder:local lab/agents/antigravity-coder`;

const BOB_RUN_CMD = `docker run -d --rm --name bob-local --network=host \\
  -e PORT=18082 \\
  -e GOOGLE_CLOUD_PROJECT="\${PROJECT_ID}" \\
  -e GOOGLE_CLOUD_LOCATION=global \\
  -e GCE_METADATA_HOST="\${GCE_METADATA_HOST:-}" \\
  antigravity-coder:local`;

const BOB_QUERY_CMD = `curl -sS -X POST http://127.0.0.1:18082/ \\
  -d '{"prompt":"Run pytest -q, fix auth.py, and save fix.patch."}'`;

const BOB_STOP_CMD = `docker stop bob-local`;

export function Step4Agents({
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
        title={t('workshop.step4.title')}
        lead={t('workshop.step4.lead')}
      />

      {/* 1. Intro: Story of Alice & Bob */}
      <DocSection heading={t('workshop.step4.introHeading')}>
        <p>{t('workshop.step4.exampleIntro')}</p>
        <ul>
          <li>
            <strong>{t('workshop.step4.aliceName')}</strong>{' '}
            {t('workshop.step4.aliceStory')}
          </li>
          <li>
            <strong>{t('workshop.step4.bobName')}</strong>{' '}
            {t('workshop.step4.bobStory')}
          </li>
        </ul>
        <p>{t('workshop.step4.swapLine')}</p>

        <FigureCard>
          <DemoTopologySvg />
        </FigureCard>
      </DocSection>

      {/* 2. Inspect Bob's Antigravity CLI Container */}
      <DocSection heading={t('workshop.step4.bobSectionHeading')}>
        <p>{t('workshop.step4.bobSectionLead')}</p>

        <LabFileExplorer
          scope="bob"
          defaultFile="lab/agents/antigravity-coder/Dockerfile"
        />

        <ul>
          <li>
            <code className="doc-code">Dockerfile</code>:{' '}
            {t('workshop.step4.bobDockerfileNote')}
          </li>
          <li>
            <code className="doc-code">server.py</code>:{' '}
            {t('workshop.step4.bobServerNote')}
          </li>
          <li>
            <code className="doc-code">ws_sshd.py</code>:{' '}
            {t('workshop.step4.bobSshNote')}
          </li>
        </ul>
      </DocSection>

      {/* 3. Test Bob's Container step-by-step in Docker (Cloud Shell) */}
      <DocSection heading={t('workshop.step4.bobDockerHeading')}>
        <p>{t('workshop.step4.bobDockerLead')}</p>

        <DockerStepSequence
          target="bob"
          savedLogs={labState?.docker_logs?.bob}
          onStateChange={onStateChange}
          steps={[
            {
              step: 'build',
              heading: t('workshop.step4.s1BuildHeading'),
              lead: t('workshop.step4.s1BuildLead'),
              code: BOB_BUILD_CMD,
              buttonLabel: t('workshop.step4.s1BuildBtn'),
              busyLabel: t('workshop.step4.s1BuildBusy'),
              doneLabel: t('workshop.step4.s1BuildDone'),
              renderIllustration: ({ busy, done }) => (
                <DockerBuildStepSvg agent="bob" busy={busy} done={done} />
              ),
            },
            {
              step: 'run',
              heading: t('workshop.step4.s2RunHeading'),
              lead: t('workshop.step4.s2RunLead'),
              code: BOB_RUN_CMD,
              buttonLabel: t('workshop.step4.s2RunBtn'),
              busyLabel: t('workshop.step4.s2RunBusy'),
              doneLabel: t('workshop.step4.s2RunDone'),
              renderIllustration: ({ busy, done }) => (
                <DockerRunStepSvg agent="bob" busy={busy} done={done} />
              ),
            },
            {
              step: 'query',
              heading: t('workshop.step4.s3QueryHeading'),
              lead: t('workshop.step4.s3QueryLead'),
              code: BOB_QUERY_CMD,
              buttonLabel: t('workshop.step4.s3QueryBtn'),
              busyLabel: t('workshop.step4.s3QueryBusy'),
              doneLabel: t('workshop.step4.s3QueryDone'),
              renderIllustration: ({ busy, done }) => (
                <DockerBobQuerySvg busy={busy} done={done} />
              ),
            },
            {
              step: 'stop',
              heading: t('workshop.step4.s4StopHeading'),
              lead: t('workshop.step4.s4StopLead'),
              code: BOB_STOP_CMD,
              buttonLabel: t('workshop.step4.s4StopBtn'),
              busyLabel: t('workshop.step4.s4StopBusy'),
              doneLabel: t('workshop.step4.s4StopDone'),
              renderIllustration: ({ busy, done }) => (
                <DockerStopStepSvg agent="bob" busy={busy} done={done} />
              ),
            },
          ]}
        />
      </DocSection>
    </article>
  );
}
