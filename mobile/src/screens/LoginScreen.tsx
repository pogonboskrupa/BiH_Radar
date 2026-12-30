import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '../supabase.ts';
import { Button } from '../ui.tsx';

export const LoginScreen = () => {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const address = email.trim();
      const result = codeSent
        ? await supabase.auth.verifyOtp({ email: address, token: code.trim(), type: 'email' })
        : await supabase.auth.signInWithOtp({ email: address });
      if (result.error) throw result.error;
      setCodeSent(true);
    } catch {
      setError(codeSent ? 'Kod nije ispravan ili je istekao.' : 'Slanje koda nije uspjelo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>BiH Radar</Text>
      <Text>{codeSent ? `Upiši kod poslan na ${email.trim()}` : 'Prijava putem e-maila'}</Text>
      {codeSent ? (
        <TextInput key="code" style={styles.input} value={code} onChangeText={setCode} placeholder="Kod" keyboardType="number-pad" autoComplete="one-time-code" />
      ) : (
        <TextInput key="email" style={styles.input} value={email} onChangeText={setEmail} placeholder="ime@primjer.ba" keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      )}
      {error && <Text style={styles.error}>{error}</Text>}
      <Button label={codeSent ? 'Prijavi se' : 'Pošalji kod'} onPress={() => void submit()} disabled={busy || !(codeSent ? code : email).trim()} />
      {codeSent && <Button secondary label="Drugi e-mail" onPress={() => { setCodeSent(false); setCode(''); setError(null); }} />}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', padding: 24, gap: 12 },
  title: { fontSize: 32, fontWeight: '800' },
  input: { borderWidth: 1, borderColor: '#9ca3af', borderRadius: 12, padding: 14, fontSize: 18 },
  error: { color: '#b91c1c' },
});
