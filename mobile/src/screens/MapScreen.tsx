import { Camera, Map, Marker, UserLocation } from '@maplibre/maplibre-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { currentPoint, requestLocationPermission, type Point } from '../location.ts';
import { createReport, voteOnReport } from '../reports/api.ts';
import { ageLabel, errorMessage, REPORT_TYPES, reportTypeInfo, type ReportType } from '../reports/model.ts';
import { useReports } from '../reports/useReports.ts';
import { supabase } from '../supabase.ts';
import { Button } from '../ui.tsx';

const MAP_STYLE = process.env.EXPO_PUBLIC_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/liberty';
const USK_CENTER: [number, number] = [16.1, 44.82];

type Panel = { kind: 'closed' } | { kind: 'types'; position: Promise<Point> } | { kind: 'report'; id: string };

export const MapScreen = () => {
  const { reports, now, loading, failed, reload } = useReports();
  const [located, setLocated] = useState<boolean | null>(null);
  const [panel, setPanel] = useState<Panel>({ kind: 'closed' });
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);

  useEffect(() => {
    requestLocationPermission().then(setLocated, () => setLocated(false));
  }, []);

  const run = async (action: () => Promise<void>, success: string): Promise<void> => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setNotice(null);
    try {
      await action();
      setNotice(success);
      await reload();
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      pending.current = false;
      setBusy(false);
      setPanel({ kind: 'closed' });
    }
  };

  // The fix is requested on the first tap, so it is where the driver saw the event.
  const openTypes = (): void => {
    const position = currentPoint();
    position.catch(() => {});
    setNotice(null);
    setPanel({ kind: 'types', position });
  };

  const submit = (type: ReportType, position: Promise<Point>): void =>
    void run(async () => {
      const { lat, lng } = await position;
      await createReport(type, lat, lng);
    }, 'Dojava poslana.');

  const selected = panel.kind === 'report' ? reports.find((r) => r.id === panel.id) : undefined;

  return (
    <View style={styles.screen}>
      <Map style={styles.screen} mapStyle={MAP_STYLE} attributionPosition={{ top: 8, right: 8 }}>
        <Camera
          initialViewState={{ center: USK_CENTER, zoom: 8.5 }}
          {...(located ? { trackUserLocation: 'default' as const, zoom: 13 } : {})}
        />
        {located && <UserLocation />}
        {reports.map((r) => (
          <Marker key={r.id} id={r.id} lngLat={[r.lng, r.lat]} onPress={() => setPanel({ kind: 'report', id: r.id })}>
            <View style={styles.marker}>
              <Text style={styles.markerIcon}>{reportTypeInfo(r.type).icon}</Text>
            </View>
          </Marker>
        ))}
      </Map>

      <View style={styles.sheet}>
        {(loading || busy) && <ActivityIndicator />}
        {failed && <Text style={styles.notice}>Dojave se ne mogu učitati.</Text>}
        {located === false && <Text style={styles.notice}>Za dojavu dozvoli pristup lokaciji.</Text>}
        {notice && <Text style={styles.notice}>{notice}</Text>}

        {panel.kind === 'types' && (
          <>
            <View style={styles.grid}>
              {REPORT_TYPES.map((t) => (
                <View key={t.code} style={styles.cell}>
                  <Button label={`${t.icon} ${t.label}`} disabled={busy} onPress={() => submit(t.code, panel.position)} />
                </View>
              ))}
            </View>
            <Button secondary label="Odustani" onPress={() => setPanel({ kind: 'closed' })} />
          </>
        )}

        {selected && (
          <>
            <Text style={styles.title}>{reportTypeInfo(selected.type).label}</Text>
            <Text>{ageLabel(selected.created_at, now)}</Text>
            <Button label="Još je tu" disabled={busy} onPress={() => void run(() => voteOnReport(selected.id, true), 'Hvala na potvrdi.')} />
            <Button label="Nema više" disabled={busy} onPress={() => void run(() => voteOnReport(selected.id, false), 'Hvala na potvrdi.')} />
            <Button secondary label="Zatvori" onPress={() => setPanel({ kind: 'closed' })} />
          </>
        )}

        {panel.kind !== 'types' && !selected && (
          <>
            <Button label="Dojavi" disabled={!located || busy} onPress={openTypes} />
            <Text style={styles.signOut} onPress={() => void supabase.auth.signOut()}>Odjava</Text>
          </>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sheet: { padding: 16, gap: 10, backgroundColor: '#fff' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { flexGrow: 1, flexBasis: '45%' },
  marker: { backgroundColor: '#fff', borderRadius: 24, borderWidth: 2, borderColor: '#1d4ed8', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  markerIcon: { fontSize: 22 },
  title: { fontSize: 20, fontWeight: '700' },
  notice: { textAlign: 'center' },
  signOut: { alignSelf: 'center', color: '#6b7280', padding: 6 },
});
