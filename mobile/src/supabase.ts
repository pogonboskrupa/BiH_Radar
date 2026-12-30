import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import type { Report, ReportType } from './reports/model.ts';

type Database = {
  public: {
    Tables: {
      reports: {
        Row: Report;
        Insert: { type: ReportType; lat: number; lng: number };
        Update: Record<string, never>;
        Relationships: [];
      };
      report_votes: {
        Row: { report_id: string; still_there: boolean };
        Insert: { report_id: string; still_there: boolean };
        Update: Record<string, never>;
        Relationships: [];
      };
    };
    Views: { active_reports: { Row: Report; Relationships: [] } };
    Functions: Record<string, never>;
  };
};

// Expo inlines only statically written EXPO_PUBLIC_* accesses.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(url && anonKey);

export const supabase = createClient<Database>(url || 'http://localhost', anonKey || 'missing', {
  auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

AppState.addEventListener('change', (state) => {
  if (state === 'active') void supabase.auth.startAutoRefresh();
  else void supabase.auth.stopAutoRefresh();
});
