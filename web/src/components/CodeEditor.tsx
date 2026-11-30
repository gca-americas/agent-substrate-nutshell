import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Copy,
  Check,
  Code2,
  RotateCcw,
  Loader2,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

type SaveState = 'saved' | 'unsaved' | 'saving' | 'invalid';

export interface ValidationResult {
  valid: boolean;
  message: string;
  line?: number | null;
  offset?: number | null;
}

interface Token {
  type:
    | 'keyword'
    | 'builtin'
    | 'string'
    | 'number'
    | 'function'
    | 'operator'
    | 'punctuation'
    | 'comment'
    | 'plain';
  text: string;
}

function tokenizeLine(line: string): Token[] {
  const tokens: Token[] = [];
  let remaining = line;

  const patterns: { type: Token['type']; regex: RegExp }[] = [
    { type: 'comment', regex: /^(?:#|\/\/|--).*/ },
    {
      type: 'string',
      regex: /^(?:[frbFRB]?(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`))/,
    },
    {
      type: 'number',
      regex: /^\b(?:0[xX][0-9a-fA-F]+|0[bB][01]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b/,
    },
    {
      type: 'keyword',
      regex: /^\b(?:def|class|if|elif|else|while|for|in|return|yield|import|from|as|try|except|finally|with|pass|break|continue|lambda|global|nonlocal|assert|del|raise|async|await|const|let|var|function|export|default|interface|type|apiVersion|kind|metadata|spec|rules|https|hostnames|effects|replaceHeaders|containers|volumes|volumeMounts|resources|snapshotConfig|workerSelector|matchLabels|env|wakeupProbe|httpGet|durableDir|preferredFidelity|FROM|RUN|COPY|WORKDIR|EXPOSE|CMD)\b/,
    },
    {
      type: 'builtin',
      regex: /^\b(?:True|False|None|true|false|null|undefined|self|print|len|range|dict|list|set|tuple|int|float|str|bool|sum|min|max|any|all|map|filter|zip|enumerate|isinstance)\b/,
    },
    { type: 'function', regex: /^[a-zA-Z_]\w*(?=\s*\()/ },
    {
      type: 'operator',
      regex: /^(?:\b(?:and|or|not|is)\b|==|!=|<=|>=|\+=|-=|\*=|\/=|=>|[+\-*\/%<>=&|^~])/,
    },
    { type: 'punctuation', regex: /^[()\[\]{}:,.;]/ },
    { type: 'plain', regex: /^[a-zA-Z_]\w*/ },
    { type: 'plain', regex: /^\s+/ },
    { type: 'plain', regex: /^./ },
  ];

  while (remaining.length > 0) {
    let matched = false;
    for (const { type, regex } of patterns) {
      const match = remaining.match(regex);
      if (match && match[0].length > 0) {
        tokens.push({ type, text: match[0] });
        remaining = remaining.slice(match[0].length);
        matched = true;
        break;
      }
    }
    if (!matched) {
      tokens.push({ type: 'plain', text: remaining[0] });
      remaining = remaining.slice(1);
    }
  }

  return tokens;
}

function getTokenStyle(type: Token['type'], isLight: boolean): React.CSSProperties {
  if (isLight) {
    switch (type) {
      case 'keyword':
        return { color: '#6b21a8', fontWeight: 700 };
      case 'builtin':
        return { color: '#1d4ed8', fontWeight: 600 };
      case 'function':
        return { color: '#0369a1', fontWeight: 700 };
      case 'string':
        return { color: '#9a3412', fontWeight: 600 };
      case 'number':
        return { color: '#b91c1c', fontWeight: 600 };
      case 'operator':
        return { color: '#0f766e', fontWeight: 700 };
      case 'punctuation':
        return { color: '#334155', fontWeight: 500 };
      case 'comment':
        return { color: '#64748b', fontStyle: 'italic' };
      case 'plain':
      default:
        return { color: '#0f172a', fontWeight: 500 };
    }
  }

  switch (type) {
    case 'keyword':
      return { color: '#b38cff', fontWeight: 600 };
    case 'builtin':
      return { color: '#8054f0', fontWeight: 500 };
    case 'function':
      return { color: '#30dfee', fontWeight: 600 };
    case 'string':
      return { color: '#ffe6cc' };
    case 'number':
      return { color: '#ff8f94', fontWeight: 500 };
    case 'operator':
      return { color: '#4db8ff' };
    case 'punctuation':
      return { color: '#1c88cb' };
    case 'comment':
      return { color: '#7a7f9d', fontStyle: 'italic' };
    case 'plain':
    default:
      return { color: '#f5f3f0' };
  }
}

export interface CodeEditorProps {
  /** Repo-relative file path on disk (e.g. "policies/heuristic_policy.py"). */
  file: string;
  /**
   * Optional region marker ID. When provided, only edits lines between
   * `[WORKBENCH:<region>:start]` and `[WORKBENCH:<region>:end]` on disk.
   * When omitted, edits the entire file on disk.
   */
  region?: string;
  /**
   * Optional Hole ID for Click-N-Times solution auto-fill and reset.
   * Defaults to `region` if `region` is set.
   */
  holeId?: string;
  /** Number of clicks required on the assist button to auto-fill the solution (default: 3). */
  clicksToFill?: number;
  /** Whether the user can edit the code (default: true). */
  editable?: boolean;
  /** Show line numbers in the left gutter (default: true). */
  showLineNumbers?: boolean;
  /** Base endpoint for workbench API (default: `/api/workbench`). */
  apiBase?: string;
  /** Optional callback fired after a valid save or auto-fill. */
  onSaved?: (content: string, validation: ValidationResult) => void;
  className?: string;
}

export function CodeEditor({
  file,
  region,
  holeId,
  clicksToFill = 3,
  editable = true,
  showLineNumbers = true,
  apiBase = '/api/workbench',
  onSaved,
  className = '',
}: CodeEditorProps) {
  const { t } = useTranslation();
  const effectiveHoleId = holeId ?? region;

  const [code, setCode] = useState<string>('');
  const [originalOnDisk, setOriginalOnDisk] = useState<string>('');
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [isSolved, setIsSolved] = useState<boolean>(false);
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [diskChangePending, setDiskChangePending] = useState<{
    content: string;
    is_solved?: boolean;
    validation: ValidationResult;
  } | null>(null);

  // Click-N-times progressive solution fill state
  const [fillClicks, setFillClicks] = useState<number>(0);

  const [copied, setCopied] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const generation = useRef(0);
  const latestState = useRef({ code: '', originalOnDisk: '' });
  latestState.current = { code, originalOnDisk };

  const [isLight, setIsLight] = useState(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('light');
    }
    return false;
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const checkTheme = () => setIsLight(document.documentElement.classList.contains('light'));
    checkTheme();
    const observer = new MutationObserver(checkTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  const fetchFromDisk = useCallback(async () => {
    const params = new URLSearchParams({ file });
    if (region) params.set('region', region);
    const res = await fetch(`${apiBase}/code?${params.toString()}`, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || typeof data.content !== 'string') {
      throw new Error(data.detail || `Failed to load ${file} (${res.status})`);
    }
    return data as {
      content: string;
      is_solved?: boolean;
      validation: ValidationResult;
    };
  }, [apiBase, file, region]);

  const adoptPayload = useCallback(
    (data: { content: string; is_solved?: boolean; validation: ValidationResult }) => {
      generation.current += 1;
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      setCode(data.content);
      setOriginalOnDisk(data.content);
      setIsSolved(Boolean(data.is_solved));
      setValidation(data.validation);
      setDiskChangePending(null);
      setSaveState(data.validation?.valid === false ? 'invalid' : 'saved');
    },
    []
  );

  useEffect(() => {
    setFillClicks(0);
    fetchFromDisk()
      .then(data => {
        adoptPayload(data);
        setLoadError(null);
      })
      .catch((err: Error) => {
        setLoadError(err.message);
      });
  }, [fetchFromDisk, adoptPayload]);

  // Listen for external disk sync events (e.g., CatchUp button)
  const syncWithDisk = useCallback(() => {
    fetchFromDisk()
      .then(data => {
        const { code: curr, originalOnDisk: orig } = latestState.current;
        if (data.content === orig) return;
        if (data.content === curr) {
          setOriginalOnDisk(data.content);
          setDiskChangePending(null);
          return;
        }
        if (curr === orig) {
          adoptPayload(data);
        } else {
          setDiskChangePending(data);
        }
      })
      .catch(() => undefined);
  }, [fetchFromDisk, adoptPayload]);

  useEffect(() => {
    window.addEventListener('workbench:sync', syncWithDisk);
    return () => window.removeEventListener('workbench:sync', syncWithDisk);
  }, [syncWithDisk]);

  const saveToDisk = async (nextContent: string) => {
    const gen = generation.current;
    setSaveState('saving');
    try {
      const res = await fetch(`${apiBase}/code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file, region, content: nextContent }),
      });
      const data = await res.json().catch(() => ({}));
      if (gen !== generation.current) return;
      if (!res.ok || !data.validation) {
        setValidation({
          valid: false,
          message: data.detail || `Save failed (${res.status})`,
        });
        setSaveState('invalid');
        return;
      }
      setValidation(data.validation);
      setIsSolved(Boolean(data.is_solved));
      setSaveState(data.validation.valid ? 'saved' : 'invalid');
      setOriginalOnDisk(nextContent);
      if (data.validation.valid) {
        onSaved?.(nextContent, data.validation);
        window.dispatchEvent(new CustomEvent('workbench:sync'));
      }
    } catch (e) {
      if (gen !== generation.current) return;
      setValidation({ valid: false, message: (e as Error).message });
      setSaveState('invalid');
    }
  };

  const handleCodeChange = (nextContent: string) => {
    setCode(nextContent);
    setSaveState('unsaved');
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      saveToDisk(nextContent);
    }, 600);
  };

  const handleReset = async () => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    setSaveState('saving');
    setFillClicks(0);
    try {
      const res = await fetch(`${apiBase}/code/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file, region, hole_id: effectiveHoleId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || typeof data.content !== 'string') {
        throw new Error(data.detail || `Reset failed (${res.status})`);
      }
      adoptPayload(data);
      window.dispatchEvent(new CustomEvent('workbench:sync'));
    } catch (e) {
      setLoadError((e as Error).message);
      setSaveState('saved');
    }
  };

  const handleAutoFillClick = async () => {
    if (!effectiveHoleId) return;
    const nextClicks = fillClicks + 1;
    if (nextClicks < clicksToFill) {
      setFillClicks(nextClicks);
      return;
    }

    // Reached target clicks: write solution to disk
    setFillClicks(0);
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    setSaveState('saving');
    try {
      const res = await fetch(`${apiBase}/code/fill`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hole_id: effectiveHoleId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !Array.isArray(data.results) || !data.results[0]) {
        throw new Error(data.detail || `Auto-fill failed (${res.status})`);
      }
      const result = data.results[0];
      adoptPayload(result);
      if (result.validation?.valid) {
        onSaved?.(result.content, result.validation);
      }
      window.dispatchEvent(new CustomEvent('workbench:sync'));
    } catch (e) {
      setLoadError((e as Error).message);
      setSaveState('saved');
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    const { scrollTop, scrollLeft } = e.currentTarget;
    if (preRef.current) {
      preRef.current.scrollTop = scrollTop;
      preRef.current.scrollLeft = scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = code.substring(0, start) + '    ' + code.substring(end);
      handleCodeChange(updated);
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + 4;
          textareaRef.current.selectionEnd = start + 4;
        }
      }, 0);
    }
  };

  if (loadError) {
    return (
      <div className="rounded-2xl border border-red-500/40 bg-card p-4 font-mono text-xs text-red-500">
        {loadError}
      </div>
    );
  }

  const lines = code.split('\n');
  const lineCount = Math.max(lines.length, 1);
  const remainingClicks = Math.max(clicksToFill - fillClicks, 1);

  return (
    <div
      className={`flex flex-col rounded-2xl border transition-all overflow-hidden font-mono text-xs ${
        isLight
          ? 'bg-slate-50 border-slate-200 shadow-xl'
          : 'border-white/10 shadow-2xl'
      } ${
        isFocused
          ? isLight
            ? 'border-blue-500/60 ring-2 ring-blue-500/20'
            : 'border-vibe-cyan/50 ring-1 ring-vibe-cyan/30'
          : ''
      } ${className}`}
      style={{ backgroundColor: isLight ? '#f8fafc' : '#0f0f18' }}
    >
      {/* Header Bar */}
      <div
        className={`shrink-0 px-4 py-2.5 border-b flex items-center justify-between gap-2 flex-wrap text-xs transition-colors ${
          isLight
            ? 'bg-slate-100 border-slate-200 text-slate-900'
            : 'border-white/10 text-zinc-200'
        }`}
        style={{ backgroundColor: isLight ? '#f1f5f9' : '#1e1e2d' }}
      >
        <div className="flex items-center gap-2 flex-wrap">
          <Code2 size={15} style={{ color: isLight ? '#0284c7' : '#30dfee' }} />
          <span className={`font-semibold tracking-wide ${isLight ? 'text-slate-900' : 'text-zinc-200'}`}>
            {file}
          </span>
          {region && (
            <span className="px-2 py-0.5 rounded-md text-[11px] bg-cyan-500/15 text-cyan-800 dark:text-vibe-cyan border border-cyan-500/30 font-semibold">
              {t('workbench.codeEditor.regionBadge', { region })}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {diskChangePending && (
            <button
              type="button"
              onClick={() => adoptPayload(diskChangePending)}
              title={t('workbench.codeEditor.diskChangedTitle')}
              className="flex items-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/10 px-2.5 py-1 text-amber-700 dark:text-amber-300 font-semibold cursor-pointer"
            >
              <RotateCcw size={12} />
              <span>{t('workbench.codeEditor.diskChanged')}</span>
            </button>
          )}

          {/* Save State Pill */}
          {editable && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-hairline bg-overlay/60">
              {saveState === 'saving' && <Loader2 size={12} className="animate-spin text-vibe-cyan" />}
              {saveState === 'saved' && <Check size={12} className="text-emerald-500" />}
              {saveState === 'invalid' && <AlertTriangle size={12} className="text-red-500" />}
              <span>
                {saveState === 'saved'
                  ? t('workbench.codeEditor.saved')
                  : saveState === 'saving'
                  ? t('workbench.codeEditor.saving')
                  : saveState === 'invalid'
                  ? t('workbench.codeEditor.invalid')
                  : t('workbench.codeEditor.unsaved')}
              </span>
            </div>
          )}

          {/* Click-N-Times Auto-Fill Button */}
          {editable && effectiveHoleId && (
            <button
              type="button"
              onClick={handleAutoFillClick}
              className={`p-1.5 px-2.5 rounded-lg transition-all flex items-center gap-1.5 text-xs cursor-pointer border ${
                fillClicks > 0
                  ? 'bg-vibe-cyan/20 text-cyan-900 dark:text-vibe-cyan border-vibe-cyan/50 font-semibold'
                  : isSolved
                  ? 'text-emerald-700 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10'
                  : isLight
                  ? 'text-slate-700 hover:text-slate-950 border-slate-300 hover:bg-slate-200/80'
                  : 'text-zinc-300 hover:text-white border-white/10 hover:bg-white/10'
              }`}
            >
              <Sparkles size={12} />
              <span>
                {fillClicks === 0
                  ? isSolved
                    ? t('workbench.codeEditor.autoFillDone')
                    : t('workbench.codeEditor.autoFillPrompt', { remaining: clicksToFill })
                  : remainingClicks === 1
                  ? t('workbench.codeEditor.autoFillReady')
                  : t('workbench.codeEditor.autoFillPrompt', { remaining: remainingClicks })}
              </span>
            </button>
          )}

          {/* Reset Button */}
          {editable && effectiveHoleId && (
            <button
              type="button"
              onClick={handleReset}
              title={t('workbench.codeEditor.resetTitle')}
              className={`p-1.5 px-2.5 rounded-lg transition-colors flex items-center gap-1 text-xs cursor-pointer ${
                isLight
                  ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/80'
                  : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/10'
              }`}
            >
              <RotateCcw size={12} />
              <span>{t('workbench.codeEditor.reset')}</span>
            </button>
          )}

          {/* Copy Button */}
          <button
            type="button"
            onClick={handleCopy}
            className={`p-1.5 px-2 rounded-lg transition-colors flex items-center gap-1 text-xs cursor-pointer ${
              isLight
                ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/80'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/10'
            }`}
          >
            {copied ? (
              <>
                <Check size={13} className="text-emerald-500" />
                <span className="text-emerald-600 font-semibold">{t('workbench.codeEditor.copied')}</span>
              </>
            ) : (
              <>
                <Copy size={13} />
                <span>{t('workbench.codeEditor.copy')}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Editor Body */}
      <div
        className={`flex items-stretch text-xs relative flex-1 min-h-0 ${
          editable ? 'overflow-hidden min-h-[220px]' : 'overflow-y-auto overflow-x-auto'
        }`}
      >
        {showLineNumbers && (
          <div
            ref={gutterRef}
            className={`select-none py-4 pr-3 pl-4 text-right font-mono text-xs sm:text-[13px] border-r shrink-0 ${
              editable ? 'overflow-hidden' : 'sticky left-0 z-10 self-stretch'
            } ${
              isLight
                ? 'border-slate-300 text-slate-600 font-bold bg-slate-100'
                : 'border-white/5 text-purple-400/70 bg-[#0c0c14]'
            }`}
          >
            {Array.from({ length: lineCount }).map((_, idx) => (
              <div key={idx} className="leading-[1.625rem]">
                {idx + 1}
              </div>
            ))}
          </div>
        )}

        <div className={`relative flex-1 ${editable ? 'overflow-hidden min-h-[220px]' : ''}`}>
          {editable ? (
            <>
              <pre
                ref={preRef}
                aria-hidden="true"
                className="m-0 p-4 font-mono text-xs sm:text-[13px] leading-[1.625rem] pointer-events-none select-none whitespace-pre overflow-hidden w-full h-full block absolute inset-0 font-medium"
                style={{ tabSize: 4 }}
              >
                <code>
                  {lines.map((lineStr, lineIdx) => {
                    const tokens = tokenizeLine(lineStr);
                    return (
                      <div key={lineIdx} className="leading-[1.625rem]">
                        {tokens.length === 0 ? (
                          '\u00A0'
                        ) : (
                          tokens.map((token, tokenIdx) => (
                            <span key={tokenIdx} style={getTokenStyle(token.type, isLight)}>
                              {token.text}
                            </span>
                          ))
                        )}
                      </div>
                    );
                  })}
                </code>
              </pre>

              <textarea
                ref={textareaRef}
                value={code}
                onChange={e => handleCodeChange(e.target.value)}
                onScroll={handleScroll}
                onKeyDown={handleKeyDown}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                spellCheck={false}
                className="absolute inset-0 m-0 p-4 font-mono text-xs sm:text-[13px] leading-[1.625rem] bg-transparent outline-none resize-none overflow-auto whitespace-pre font-medium w-full h-full z-10"
                style={{
                  color: 'transparent',
                  caretColor: isLight ? '#2563eb' : '#30dfee',
                  tabSize: 4,
                }}
              />
            </>
          ) : (
            <pre
              className="m-0 p-4 font-mono text-xs sm:text-[13px] leading-[1.625rem] whitespace-pre w-full block font-medium"
              style={{ tabSize: 4 }}
            >
              <code>
                {lines.map((lineStr, lineIdx) => {
                  const tokens = tokenizeLine(lineStr);
                  return (
                    <div key={lineIdx} className="leading-[1.625rem]">
                      {tokens.length === 0 ? (
                        '\u00A0'
                      ) : (
                        tokens.map((token, tokenIdx) => (
                          <span key={tokenIdx} style={getTokenStyle(token.type, isLight)}>
                            {token.text}
                          </span>
                        ))
                      )}
                    </div>
                  );
                })}
              </code>
            </pre>
          )}
        </div>
      </div>

      {/* Validation Error Banner (if invalid) */}
      {validation && !validation.valid && (
        <div className="px-4 py-2 border-t border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-mono flex items-center gap-2">
          <AlertTriangle size={13} className="shrink-0" />
          <span>
            {validation.line ? `Line ${validation.line}: ` : ''}
            {validation.message}
          </span>
        </div>
      )}

      {/* Footer Help Bar */}
      {editable && (
        <div
          className={`px-4 py-2 border-t flex items-center justify-between text-xs font-mono transition-colors ${
            isLight
              ? 'bg-slate-100/90 border-slate-200 text-slate-600'
              : 'bg-black/50 border-white/5 text-zinc-400'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <span
              className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                isLight ? 'bg-blue-600' : 'bg-vibe-cyan'
              }`}
            />
            {t('workbench.codeEditor.footerHint')}
          </span>
          <span className="font-semibold">
            {t('workbench.codeEditor.lineCount', { count: lineCount })}
          </span>
        </div>
      )}
    </div>
  );
}

export default CodeEditor;
