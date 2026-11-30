import { useState } from 'react';
import { Eye } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ActionStepSequence } from '../components/DockerStepSequence';
import { DocHeader, DocSection } from '../components/WorkshopPanels';
import {
  MultiplexCard1AliceWakeSvg,
  MultiplexCard2AliceTurn2Svg,
  MultiplexCard3AliceSuspendSvg,
  MultiplexCard4BobWakeSvg,
  MultiplexCard5BobSuspendSvg,
  MultiplexCard6AliceThawSvg,
} from '../illustrations';
import { labApi, type LabState, type MultiplexAction } from '../lib/labApi';

const ACT1_TURN1_CMD = `curl -sS -X POST http://127.0.0.1:9001/ \\
  -d '{"prompt":"Recall my Acme FinTech memories and save notes to 1-research-notes.md."}'`;

const ACT1_TURN2_CMD = `curl -sS -X POST http://127.0.0.1:9001/ \\
  -d '{"prompt":"Save a 3-row CSV comparing runc, gVisor, and Substrate to 2-comparison.csv."}'`;

const ACT1_SUSPEND_CMD = `kubectl ate suspend actor alice-research-adk -a agent-demo --mode=sync
kubectl ate get actor -a agent-demo`;

const ACT2_BOB_CMD = `curl -sS -X POST http://127.0.0.1:9002/ \\
  -d '{"prompt":"Run pytest -q, fix auth.py, re-run pytest -q, and save fix.patch."}'`;

const ACT2_SUSPEND_CMD = `kubectl ate suspend actor bob-antigravity -a agent-demo --mode=sync`;

const ACT3_TURN3_CMD = `curl -sS -X POST http://127.0.0.1:9001/ \\
  -d '{"prompt":"Read 2-comparison.csv and write <svg> bar-chart markup to 3-briefing-chart.svg."}'`;

export function Step6Multiplexing({
  labState,
  onStateChange,
}: {
  labState: LabState | null;
  onStateChange: (s: LabState) => void;
}) {
  const { t } = useTranslation();
  const [showGcsConsole, setShowGcsConsole] = useState(false);

  const workerPod = labState?.worker_pod_name || 'warm-gvisor-pool-6b7f4c9d7-k9p4m';
  const mlogs = labState?.multiplex_logs;

  return (
    <article className="max-w-3xl mx-auto animate-rise">
      <DocHeader
        title={t('workshop.step6.title')}
        lead={t('workshop.step6.lead')}
      />

      {/* ── ACT 1: Alice Wakes, Runs Turns 1 & 2, and Freezes to GCS ── */}
      <DocSection heading={t('workshop.step6.act1Heading')}>
        <p>{t('workshop.step6.act1Lead')}</p>

        <ActionStepSequence<MultiplexAction>
          idPrefix="act1"
          savedLogs={mlogs}
          onRunStep={step => labApi.multiplex(step)}
          onStateChange={onStateChange}
          steps={[
            {
              step: 'alice-turn-1',
              heading: t('workshop.step6.s1Heading'),
              lead: t('workshop.step6.s1Lead'),
              code: ACT1_TURN1_CMD,
              buttonLabel: t('workshop.step6.act1Turn1Btn'),
              busyLabel: t('workshop.step6.s1Busy'),
              doneLabel: t('workshop.step6.s1Done'),
              renderIllustration: ({ busy, done }) => (
                <MultiplexCard1AliceWakeSvg busy={busy} done={done} pod={workerPod} />
              ),
            },
            {
              step: 'alice-turn-2',
              heading: t('workshop.step6.s2Heading'),
              lead: t('workshop.step6.s2Lead'),
              code: ACT1_TURN2_CMD,
              buttonLabel: t('workshop.step6.act1Turn2Btn'),
              busyLabel: t('workshop.step6.s2Busy'),
              doneLabel: t('workshop.step6.s2Done'),
              renderIllustration: ({ busy, done }) => (
                <MultiplexCard2AliceTurn2Svg busy={busy} done={done} pod={workerPod} />
              ),
            },
            {
              step: 'alice-suspend',
              heading: t('workshop.step6.s3Heading'),
              lead: t('workshop.step6.s3Lead'),
              code: ACT1_SUSPEND_CMD,
              buttonLabel: t('workshop.step6.act1SuspendBtn'),
              busyLabel: t('workshop.step6.s3Busy'),
              doneLabel: t('workshop.step6.s3Done'),
              renderIllustration: ({ busy, done }) => (
                <MultiplexCard3AliceSuspendSvg busy={busy} done={done} pod={workerPod} />
              ),
            },
          ]}
        />

        <div className="mt-4">
          <button
            id="toggle-gcs-console-btn"
            type="button"
            onClick={() => setShowGcsConsole(v => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline px-3 py-2 text-xs text-fg-muted hover:text-fg cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>{t('workshop.step6.viewGcsSnapshotBtn')}</span>
          </button>
        </div>

        {showGcsConsole && (
          <div className="my-4 grid grid-cols-1 md:grid-cols-2 gap-4 rounded-xl border border-hairline bg-overlay p-3.5">
            <div>
              <img
                src="/gcs-snapshot-console.png"
                alt="Cloud Storage Snapshot Objects"
                className="w-full rounded-lg border border-hairline"
              />
              <p className="!mt-2 !mb-0 text-xs text-fg-muted text-center">
                {t('workshop.step6.gcsImg1Caption')}
              </p>
            </div>
            <div>
              <img
                src="/gcs-snapshot-fs-console.png"
                alt="Cloud Storage durableDir Filesystem Snapshot"
                className="w-full rounded-lg border border-hairline"
              />
              <p className="!mt-2 !mb-0 text-xs text-fg-muted text-center">
                {t('workshop.step6.gcsImg2Caption')}
              </p>
            </div>
          </div>
        )}
      </DocSection>

      {/* ── ACT 2: Bob Claims That Same Pod & Freezes to GCS ── */}
      <DocSection heading={t('workshop.step6.act2Heading')}>
        <p>{t('workshop.step6.act2Lead')}</p>

        <ActionStepSequence<MultiplexAction>
          idPrefix="act2"
          savedLogs={mlogs}
          onRunStep={step => labApi.multiplex(step)}
          onStateChange={onStateChange}
          steps={[
            {
              step: 'bob-turn-1',
              heading: t('workshop.step6.s4Heading'),
              lead: t('workshop.step6.s4Lead'),
              code: ACT2_BOB_CMD,
              buttonLabel: t('workshop.step6.act2Turn1Btn'),
              busyLabel: t('workshop.step6.s4Busy'),
              doneLabel: t('workshop.step6.s4Done'),
              renderIllustration: ({ busy, done }) => (
                <MultiplexCard4BobWakeSvg busy={busy} done={done} pod={workerPod} />
              ),
            },
            {
              step: 'bob-suspend',
              heading: t('workshop.step6.s5Heading'),
              lead: t('workshop.step6.s5Lead'),
              code: ACT2_SUSPEND_CMD,
              buttonLabel: t('workshop.step6.act2SuspendBtn'),
              busyLabel: t('workshop.step6.s5Busy'),
              doneLabel: t('workshop.step6.s5Done'),
              renderIllustration: ({ busy, done }) => (
                <MultiplexCard5BobSuspendSvg busy={busy} done={done} pod={workerPod} />
              ),
            },
          ]}
        />
      </DocSection>

      {/* ── ACT 3: Alice Thaws in < 0.5s & Renders Live SVG ── */}
      <DocSection heading={t('workshop.step6.act3Heading')}>
        <p>{t('workshop.step6.act3Lead')}</p>

        <ActionStepSequence<MultiplexAction>
          idPrefix="act3"
          savedLogs={mlogs}
          onRunStep={step => labApi.multiplex(step)}
          onStateChange={onStateChange}
          steps={[
            {
              step: 'alice-turn-3',
              heading: t('workshop.step6.s6Heading'),
              lead: t('workshop.step6.s6Lead'),
              code: ACT3_TURN3_CMD,
              buttonLabel: t('workshop.step6.act3Turn3Btn'),
              busyLabel: t('workshop.step6.s6Busy'),
              doneLabel: t('workshop.step6.s6Done'),
              renderIllustration: ({ busy, done }) => (
                <MultiplexCard6AliceThawSvg busy={busy} done={done} pod={workerPod} />
              ),
            },
          ]}
        />

        {labState?.svg_chart && (
          <div
            className="my-5 rounded-xl border p-4"
            style={{ borderColor: 'var(--hairline)', background: 'var(--overlay)' }}
          >
            <p className="text-xs font-mono text-fg-muted !mt-0 mb-3">
              {t('workshop.step6.liveSvgLabel')}
            </p>
            <div
              className="flex justify-center overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: labState.svg_chart }}
            />
          </div>
        )}
      </DocSection>
    </article>
  );
}
