import { useEffect, useState } from 'react';

/** Seconds as "m:ss", or "h:mm:ss" from an hour. */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** The current time, ticking every second. Use it in small leaf components only. */
export function useSecondTick(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** Time since `startedAt`, as a clock, updated every second. */
export function useElapsed(startedAt: string): string {
  const now = useSecondTick();
  return formatClock((now.getTime() - new Date(startedAt).getTime()) / 1000);
}
