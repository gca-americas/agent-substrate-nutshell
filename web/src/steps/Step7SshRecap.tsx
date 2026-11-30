import { useTranslation } from 'react-i18next';
import { ActionStepSequence } from '../components/DockerStepSequence';
import {
  DocHeader,
  DocSection,
  ReadOnlyFileDrawer,
} from '../components/WorkshopPanels';
import { FigureCard, FourPillarsRecapSvg, SshSandboxStepSvg } from '../illustrations';
import { labApi, type LabState } from '../lib/labApi';

const SSH_ALICE_CMD = `ssh -F lab/ssh_config alice-pod \\
  'uname -sr && ls -lh /workspace/artifacts && cat /workspace/artifacts/2-comparison.csv'`;

const SSH_BOB_CMD = `kubectl ate suspend actor alice-research-adk -a agent-demo --mode=sync
ssh -F lab/ssh_config bob-pod \\
  'uname -sr && ls -la /workspace && cd /workspace/repo && cat fix.patch && pytest -q'`;

export function Step7SshRecap({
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
        title={t('workshop.step7.title')}
        lead={t('workshop.step7.lead')}
      />

      <DocSection heading={t('workshop.step7.sshHeading')}>
        <p>{t('workshop.step7.sshLead')}</p>

        <ReadOnlyFileDrawer
          file="lab/ssh_config"
          label={t('workshop.step7.inspectSshConfig')}
        />

        <ActionStepSequence<'alice' | 'bob'>
          idPrefix="ssh"
          savedLogs={{
            alice: labState?.ssh_alice_output || '',
            bob: labState?.ssh_bob_output || '',
          }}
          onRunStep={step => labApi.ssh(step)}
          onStateChange={onStateChange}
          steps={[
            {
              step: 'alice',
              heading: t('workshop.step7.sshAliceBtn'),
              lead: t('workshop.step7.sshAliceLead'),
              code: SSH_ALICE_CMD,
              buttonLabel: t('workshop.step7.sshAliceBtn'),
              busyLabel: t('workshop.step7.sshBusy'),
              doneLabel: t('workshop.step7.sshAliceDone'),
              renderIllustration: ({ busy, done }) => (
                <SshSandboxStepSvg target="alice" busy={busy} done={done} />
              ),
            },
            {
              step: 'bob',
              heading: t('workshop.step7.sshBobBtn'),
              lead: t('workshop.step7.sshBobLead'),
              code: SSH_BOB_CMD,
              buttonLabel: t('workshop.step7.sshBobBtn'),
              busyLabel: t('workshop.step7.sshBusy'),
              doneLabel: t('workshop.step7.sshBobDone'),
              renderIllustration: ({ busy, done }) => (
                <SshSandboxStepSvg target="bob" busy={busy} done={done} />
              ),
            },
          ]}
        />
      </DocSection>

      <DocSection heading={t('workshop.step7.recapHeading')}>
        <ol>
          <li>
            <strong>{t('workshop.step7.take1Label')}</strong> {t('workshop.step7.take1Body')}
          </li>
          <li>
            <strong>{t('workshop.step7.take2Label')}</strong> {t('workshop.step7.take2Body')}
          </li>
          <li>
            <strong>{t('workshop.step7.take3Label')}</strong> {t('workshop.step7.take3Body')}
          </li>
          <li>
            <strong>{t('workshop.step7.take4Label')}</strong> {t('workshop.step7.take4Body')}
          </li>
        </ol>

        <FigureCard>
          <FourPillarsRecapSvg />
        </FigureCard>
      </DocSection>
    </article>
  );
}
