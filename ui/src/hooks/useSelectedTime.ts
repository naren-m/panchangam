// The moment the person is looking at. Every sky screen reads and writes it here.
import { createContext, createElement, useContext, useMemo, useState, type ReactNode } from 'react';

export interface SelectedTime {
  /** YYYY-MM-DD at the place; null means today. */
  date: string | null;
  /** Epoch milliseconds; null until a screen has picked a moment on that date. */
  timeMs: number | null;
  /** Changing the date also forgets the time. */
  setDate: (date: string | null) => void;
  setTimeMs: (timeMs: number) => void;
}

const SelectedTimeContext = createContext<SelectedTime | null>(null);

export function SelectedTimeProvider({ children }: { children: ReactNode }) {
  const [{ date, timeMs }, setState] = useState<{ date: string | null; timeMs: number | null }>(
    { date: null, timeMs: null });
  const actions = useMemo(() => ({
    setDate: (next: string | null) => setState({ date: next, timeMs: null }),
    setTimeMs: (next: number) => setState(state => ({ ...state, timeMs: next })),
  }), []);
  return createElement(SelectedTimeContext.Provider, { value: { date, timeMs, ...actions } }, children);
}

export function useSelectedTime(): SelectedTime {
  const value = useContext(SelectedTimeContext);
  if (!value) throw new Error('useSelectedTime needs a SelectedTimeProvider');
  return value;
}
