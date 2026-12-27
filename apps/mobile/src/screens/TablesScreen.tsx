import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme, type AppTheme } from '../theme';
import { loadTables, type TableInfo } from '../lib/data';

const LABEL: Record<TableInfo['status'], string> = { available: 'Available', occupied: 'Occupied', reserved: 'Reserved' };

function colorOf(status: TableInfo['status'], t: AppTheme): string {
  if (status === 'available') return t.mint;
  if (status === 'occupied') return t.accent;
  return '#60a5fa';
}

export default function TablesScreen() {
  const { theme: t } = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);
  const [tables, setTables] = useState<TableInfo[]>([]);
  const [source, setSource] = useState<'cloud' | 'demo'>('demo');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await loadTables();
      setTables(res.tables);
      setSource(res.source);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 20000);
    return () => clearInterval(timer);
  }, [load]);

  if (loading) {
    return <View style={styles.center}><ActivityIndicator color={t.accent} /><Text style={styles.muted}>Loading tables…</Text></View>;
  }

  return (
    <ScrollView
      contentContainerStyle={styles.wrap}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={t.accent} />}
    >
      <Text style={styles.source}>
        {source === 'cloud' ? 'Synced · saved on this phone' : 'Offline sample tables · stored on this device'} · {tables.filter((x) => x.status === 'available').length} available
      </Text>
      <View style={styles.grid}>
        {tables.map((table) => {
          const color = colorOf(table.status, t);
          return (
            <View key={table.id} style={[styles.card, { borderColor: `${color}66` }]}>
              <View style={[styles.dot, { backgroundColor: color }]} />
              <Text style={styles.name}>{table.name}</Text>
              <Text style={styles.seats}>{table.seats} seats</Text>
              <View style={[styles.pill, { backgroundColor: `${color}26` }]}>
                <Text style={[styles.pillText, { color }]}>{LABEL[table.status]}</Text>
              </View>
            </View>
          );
        })}
      </View>
      <Text style={styles.note}>Tables update here from the desktop over the restaurant Wi-Fi or cloud sync. Open orders are started on the cashier desktop and appear on the kitchen tickets screen.</Text>
    </ScrollView>
  );
}

function makeStyles(theme: AppTheme) {
  return StyleSheet.create({
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
    muted: { color: theme.ink3, fontSize: 12.5 },
    wrap: { paddingHorizontal: 14, paddingBottom: 24 },
    source: { fontSize: 11.5, color: theme.ink3, marginBottom: 8 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    card: { width: '47.5%', backgroundColor: theme.glassStrong, borderRadius: theme.radius, padding: 15, borderWidth: 1.5, shadowColor: theme.shadow, shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
    dot: { width: 10, height: 10, borderRadius: 5, marginBottom: 8 },
    name: { fontSize: 16, fontWeight: '800', color: theme.ink },
    seats: { fontSize: 12, color: theme.ink3, marginTop: 1, marginBottom: 9 },
    pill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: theme.pill },
    pillText: { fontSize: 11, fontWeight: '800' },
    note: { fontSize: 11.5, color: theme.ink3, marginTop: 14, lineHeight: 16 },
  });
}
