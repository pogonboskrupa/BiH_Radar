export const REPORT_TYPES = [
  { code: 'police', label: 'Kontrola / radar', icon: '🚓' },
  { code: 'accident', label: 'Nezgoda', icon: '💥' },
  { code: 'traffic', label: 'Gužva', icon: '🚗' },
  { code: 'hazard', label: 'Opasnost', icon: '⚠️' },
  { code: 'roadworks', label: 'Radovi / zatvoreno', icon: '🚧' },
  { code: 'other', label: 'Ostalo', icon: '❗' },
] as const;

export type ReportType = (typeof REPORT_TYPES)[number]['code'];

export type Report = {
  id: string;
  type: ReportType;
  lat: number;
  lng: number;
  created_at: string;
  expires_at: string;
};

export const reportTypeInfo = (type: ReportType) =>
  REPORT_TYPES.find((t) => t.code === type) ?? REPORT_TYPES[REPORT_TYPES.length - 1]!;

export const withoutExpired = <T extends { expires_at: string }>(reports: readonly T[], now: number): T[] =>
  reports.filter((r) => Date.parse(r.expires_at) > now);

export const ageLabel = (createdAt: string, now: number): string => {
  const minutes = Math.floor((now - Date.parse(createdAt)) / 60_000);
  if (minutes < 1) return 'upravo sada';
  return minutes < 60 ? `prije ${minutes} min` : `prije ${Math.floor(minutes / 60)} h`;
};

const MESSAGES: Record<string, string> = {
  '23505': 'Već si glasao za ovu dojavu.',
  '42501': 'Dojava više nije aktivna.',
};

export const errorMessage = (error: unknown): string => {
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  if (message === 'outside_usk') return 'Lokacija je izvan USK.';
  if (message === 'imprecise_location') return 'GPS još nije dovoljno precizan. Pokušaj ponovo.';
  return (typeof code === 'string' ? MESSAGES[code] : undefined) ?? 'Nije uspjelo. Pokušaj ponovo.';
};

export const MAX_ACCURACY_METERS = 100;

export const isUsableFix = ({ accuracy }: { accuracy: number | null }): boolean =>
  accuracy !== null && accuracy <= MAX_ACCURACY_METERS;

/** Applies only the result of the most recently started task, so reloads cannot go back in time. */
export const createLatestOnly = <T>(apply: (value: T) => void) => {
  let latest = 0;
  return async (task: () => Promise<T>): Promise<void> => {
    const ticket = ++latest;
    const value = await task();
    if (ticket === latest) apply(value);
  };
};
