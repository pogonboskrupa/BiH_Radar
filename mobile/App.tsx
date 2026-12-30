import type { Session } from '@supabase/supabase-js';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { LoginScreen } from './src/screens/LoginScreen.tsx';
import { MapScreen } from './src/screens/MapScreen.tsx';
import { isConfigured, supabase } from './src/supabase.ts';

const useSession = (): Session | null | undefined => {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    // Emits INITIAL_SESSION on subscribe, so no separate getSession call is needed.
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
};

const Root = () => {
  const session = useSession();
  if (!isConfigured) return <Text style={styles.message}>Nedostaje Supabase konfiguracija.</Text>;
  if (session === undefined) return <ActivityIndicator style={styles.screen} />;
  return session ? <MapScreen /> : <LoginScreen />;
};

export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.screen}>
        <Root />
        <StatusBar style="dark" />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  message: { margin: 24, textAlign: 'center' },
});
