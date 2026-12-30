import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { fetchActiveReports, subscribeToReports } from './api.ts';
import { createLatestOnly, withoutExpired, type Report } from './model.ts';

const TICK_MS = 30_000;

/** Realtime events only trigger a reload: the view stays the single definition of "active". */
export const useReports = () => {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(Date.now);

  const [latest] = useState(() =>
    createLatestOnly<Report[] | null>((result) => {
      if (result) setReports(result);
      setFailed(!result);
      setLoading(false);
    }),
  );
  const reload = useCallback(() => latest(() => fetchActiveReports().catch(() => null)), [latest]);

  useEffect(() => {
    void reload();
    const unsubscribe = subscribeToReports(() => void reload());
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') void reload();
    });
    const tick = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => {
      unsubscribe();
      appState.remove();
      clearInterval(tick);
    };
  }, [reload]);

  return { reports: withoutExpired(reports, Math.max(now, Date.now())), now, loading, failed, reload };
};
