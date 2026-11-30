import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Gamepad2 } from 'lucide-react';

interface ArcadeContextValue {
  enabled: boolean;
  openArcade: () => void;
  isWaiting: boolean;
  incWaiting: () => void;
  decWaiting: () => void;
}

const ArcadeContext = createContext<ArcadeContextValue>({
  enabled: false,
  openArcade: () => {},
  isWaiting: false,
  incWaiting: () => {},
  decWaiting: () => {},
});

export function ArcadeProvider({
  enabled = true,
  onOpen,
  externalWaiting = false,
  children,
}: {
  enabled?: boolean;
  onOpen: () => void;
  externalWaiting?: boolean;
  children: React.ReactNode;
}) {
  const [waitCount, setWaitCount] = useState(0);

  const incWaiting = useCallback(() => setWaitCount(c => c + 1), []);
  const decWaiting = useCallback(() => setWaitCount(c => Math.max(0, c - 1)), []);

  return (
    <ArcadeContext.Provider
      value={{
        enabled,
        openArcade: onOpen,
        isWaiting: enabled && (externalWaiting || waitCount > 0),
        incWaiting,
        decWaiting,
      }}
    >
      {children}
    </ArcadeContext.Provider>
  );
}

export function useArcade() {
  return useContext(ArcadeContext);
}

export function useArcadeWaiting(active: boolean) {
  const { incWaiting, decWaiting } = useContext(ArcadeContext);
  useEffect(() => {
    if (!active) return;
    incWaiting();
    return () => decWaiting();
  }, [active, incWaiting, decWaiting]);
}

export function PlayWhileWaitingButton() {
  const { enabled, openArcade } = useContext(ArcadeContext);
  if (!enabled) return null;
  return (
    <button
      type="button"
      onClick={openArcade}
      title="Play Agent Substrate Adventure while waiting"
      className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-all cursor-pointer hover:scale-[1.02] active:scale-95 animate-rise"
      style={{
        borderColor: 'var(--accent)',
        background: 'color-mix(in srgb, var(--accent) 12%, var(--card))',
        color: 'var(--accent)',
      }}
    >
      <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
      <span>Play while waiting</span>
    </button>
  );
}
