import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DocHeader, DocSection } from '../components/WorkshopPanels';

export function BriefingView({ onStart }: { onStart: () => void }) {
  const { t } = useTranslation();

  return (
    <article className="max-w-3xl mx-auto py-4 sm:py-6 animate-rise">
      <DocHeader
        title={t('workshop.briefing.title')}
        lead={t('workshop.briefing.lead')}
      />

      <figure
        className="mb-6 overflow-hidden rounded-xl border shadow-sm"
        style={{ borderColor: 'var(--hairline)' }}
      >
        <img
          src="/agent-substrate-nutshell-title.png"
          alt="Agent Substrate in a nutshell — Alice (ADK), Cloud Storage snapshots, 1 warm gVisor Pod, Gemini Memory Bank, and Bob (Antigravity CLI)"
          className="w-full h-auto block"
        />
      </figure>

      <DocSection>
        <ol>
          <li>
            <strong>{t('workshop.briefing.part1Label')}</strong> {t('workshop.briefing.part1Body')}
          </li>
          <li>
            <strong>{t('workshop.briefing.part2Label')}</strong> {t('workshop.briefing.part2Body')}
          </li>
          <li>
            <strong>{t('workshop.briefing.part3Label')}</strong> {t('workshop.briefing.part3Body')}
          </li>
        </ol>

        <div className="pt-3">
          <button
            id="start-workshop-btn"
            type="button"
            onClick={onStart}
            className="inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold bg-vibe-cyan text-slate-950 hover:opacity-90 transition-all cursor-pointer group"
          >
            <span>{t('workshop.briefing.startCta')}</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
          </button>
        </div>
      </DocSection>
    </article>
  );
}
