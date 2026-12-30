import { supabase } from '../supabase.ts';
import type { Report, ReportType } from './model.ts';

export const fetchActiveReports = async (): Promise<Report[]> => {
  const { data, error } = await supabase
    .from('active_reports')
    .select('id, type, lat, lng, created_at, expires_at');
  if (error) throw error;
  return data;
};

export const createReport = async (type: ReportType, lat: number, lng: number): Promise<void> => {
  const { error } = await supabase.from('reports').insert({ type, lat, lng });
  if (error) throw error;
};

export const voteOnReport = async (reportId: string, stillThere: boolean): Promise<void> => {
  const { error } = await supabase.from('report_votes').insert({ report_id: reportId, still_there: stillThere });
  if (error) throw error;
};

/** `onChange` also fires on every (re)connect, which covers events missed while offline. */
export const subscribeToReports = (onChange: () => void): (() => void) => {
  const channel = supabase
    .channel('reports')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'reports' }, onChange)
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') onChange();
    });
  return () => void supabase.removeChannel(channel);
};
