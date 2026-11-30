import React, { useState, useEffect, useRef } from 'react';
import { Moon, Sun, Home, Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LANGUAGES } from '../i18n';

export interface WorkshopStep {
  id: string;
  stepNumber?: number;
  labelKey?: string;
  label?: string;
  aliases?: string[];
}

export interface TopNavProps {
  steps: WorkshopStep[];
  activeStepId: string;
  onSelectStep: (stepId: string) => void;
  homeId?: string;
  title?: string;
  logo?: React.ReactNode;
  rightActions?: React.ReactNode;
  className?: string;
}

export function TopNav({
  steps,
  activeStepId,
  onSelectStep,
  homeId = 'briefing',
  title = 'Project Workbench',
  logo,
  rightActions,
  className = '',
}: TopNavProps) {
  const { t, i18n } = useTranslation();
  const [isDark, setIsDark] = useState(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('theme');
      if (stored) return stored === 'dark';
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return true;
  });

  const navScrollRef = useRef<HTMLDivElement>(null);
  const activeStepRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isDark) {
      document.documentElement.classList.remove('light');
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
      localStorage.setItem('theme', 'light');
    }
  }, [isDark]);

  useEffect(() => {
    const container = navScrollRef.current;
    const el = activeStepRef.current;
    if (container && el) {
      const targetLeft = el.offsetLeft - container.clientWidth / 2 + el.clientWidth / 2;
      container.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
    }
  }, [activeStepId]);

  const isHomeActive = activeStepId === homeId;

  return (
    <nav className={`border-b border-hairline ${className}`}>
      <div className="max-w-7xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-3">
        {/* Brand / Title */}
        <button
          type="button"
          onClick={() => onSelectStep(homeId)}
          className="flex items-center gap-2.5 cursor-pointer group shrink-0 text-left"
        >
          {logo ? (
            logo
          ) : (
            <span className="font-display font-bold text-base tracking-tight text-fg group-hover:opacity-90 transition-opacity">
              {title}
            </span>
          )}
        </button>

        {/* Step Progression Bar */}
        <div ref={navScrollRef} className="flex items-center justify-center overflow-x-auto gap-1.5 scrollbar-none py-1 mx-2">
          <button
            type="button"
            onClick={() => onSelectStep(homeId)}
            ref={isHomeActive ? activeStepRef : null}
            title={t('workbench.topNav.briefingTitle')}
            className={`transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0 border ${
              isHomeActive
                ? 'px-3.5 py-1.5 rounded-xl text-sm bg-card text-fg font-semibold shadow-sm border-hairline'
                : 'w-8 h-8 rounded-xl text-fg-muted hover:text-fg hover:bg-overlay border-transparent'
            }`}
          >
            <Home size={15} />
            {isHomeActive && <span>{t('workbench.topNav.briefing')}</span>}
          </button>

          <span className="text-fg-muted/30 text-xs shrink-0 px-0.5">/</span>

          {steps.map((s, idx) => {
            const stepNum = s.stepNumber ?? idx + 1;
            const resolvedLabel = s.labelKey ? t(s.labelKey) : (s.label ?? s.id);
            const isActive =
              activeStepId === s.id || Boolean(s.aliases && s.aliases.includes(activeStepId));

            return (
              <div key={s.id} className="flex items-center gap-1.5 shrink-0">
                {idx > 0 && <span className="text-fg-muted/25 text-xs px-0.5">➔</span>}
                <button
                  type="button"
                  onClick={() => onSelectStep(s.id)}
                  ref={isActive ? activeStepRef : null}
                  title={t('workbench.topNav.stepTitle', { step: stepNum, label: resolvedLabel })}
                  className={`transition-all flex items-center justify-center gap-1.5 cursor-pointer border ${
                    isActive
                      ? 'px-3.5 py-1.5 rounded-xl text-sm font-semibold bg-card text-fg border-hairline shadow-sm'
                      : 'w-8 h-8 rounded-full text-xs font-semibold text-fg-muted hover:text-fg bg-overlay/60 hover:bg-hairline border-hairline hover:scale-105'
                  }`}
                >
                  <span
                    className={
                      isActive
                        ? 'w-5 h-5 rounded-full bg-fg/10 text-fg flex items-center justify-center text-xs font-bold'
                        : ''
                    }
                  >
                    {stepNum}
                  </span>
                  {isActive && <span className="whitespace-nowrap">{resolvedLabel}</span>}
                </button>
              </div>
            );
          })}
        </div>

        {/* Language, Theme & Extra Controls */}
        <div className="flex items-center space-x-2.5 shrink-0">
          {rightActions}
          <label
            className="relative flex items-center gap-1.5 text-fg-muted hover:text-fg transition-colors cursor-pointer"
            title={t('workbench.topNav.language')}
          >
            <Languages className="w-4 h-4 shrink-0" />
            <select
              value={i18n.resolvedLanguage}
              onChange={e => i18n.changeLanguage(e.target.value)}
              aria-label={t('workbench.topNav.language')}
              className="bg-transparent text-sm font-medium cursor-pointer focus:outline-none appearance-none pr-1"
            >
              {LANGUAGES.map(l => (
                <option key={l.code} value={l.code} className="bg-card text-fg">
                  {l.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => setIsDark(!isDark)}
            className="p-2 hover:opacity-80 transition-all flex items-center justify-center cursor-pointer rounded-lg"
            title={isDark ? t('workbench.topNav.switchToLight') : t('workbench.topNav.switchToDark')}
            aria-label={t('workbench.topNav.toggleTheme')}
          >
            {isDark ? (
              <Sun className="w-5 h-5 text-[#fdba12]" />
            ) : (
              <Moon className="w-5 h-5 text-[#6362f9]" />
            )}
          </button>
        </div>
      </div>
    </nav>
  );
}

export default TopNav;
