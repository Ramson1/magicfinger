import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, useColorScheme, View,
} from 'react-native';
import { SafeAreaProvider, initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemeContext, darkTheme, lightTheme, type AppTheme, type ThemeMode } from './src/theme';
import { cloudEnabled } from './src/lib/supabase';
import { getLicenseExpiry, loadProfiles, type StaffProfile } from './src/lib/data';
import { getDb, getState, setState } from './src/lib/local-db';
import { initOrderNotifications, notifyNewOrder } from './src/lib/notify';
import { startSync, type MobileSyncStatus } from './src/lib/sync';
import { autoConnectDesktop, configureDesktop, getLanHost, getLanStatus, loginViaLan, loginViaLanDev, startLanSync, type LanStatus } from './src/lib/lan';
import KitchenScreen from './src/screens/KitchenScreen';
import TablesScreen from './src/screens/TablesScreen';
import InventoryScreen from './src/screens/InventoryScreen';
import ShiftsScreen from './src/screens/ShiftsScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import DesktopToolsScreen, { PosScreen } from './src/screens/DesktopToolsScreen';
import OnboardingTour from './src/screens/OnboardingTour';
import UpdateModal from './src/screens/UpdateModal';
import BrandCredit from './src/components/BrandCredit';

type Tab = 'kitchen' | 'tables' | 'inventory' | 'shifts' | 'tools' | 'settings' | 'pos';
const TAB_TITLE: Record<Tab, string> = { kitchen: 'Kitchen Tickets', tables: 'Tables', inventory: 'Inventory', shifts: 'My Shift', tools: 'Desktop Tools', settings: 'Settings', pos: 'New Order' };
// Admin and manager share the same rights. The developer also gets these tools.
const TOOLS_ROLES = ['admin', 'manager', 'dev'];
// Front desk and owners can take orders from the phone.
const POS_ROLES = ['admin', 'manager', 'dev', 'cashier'];
type IconName = ComponentProps<typeof Ionicons>['name'];
const TABS: Array<{ key: Tab; icon: IconName; label: string }> = [
  { key: 'tools', icon: 'construct-outline', label: 'Desktop Tools' },
  { key: 'pos', icon: 'cart-outline', label: 'New Order' },
  { key: 'kitchen', icon: 'restaurant-outline', label: 'Kitchen Tickets' },
  { key: 'tables', icon: 'grid-outline', label: 'Tables' },
  { key: 'inventory', icon: 'cube-outline', label: 'Inventory' },
  { key: 'shifts', icon: 'time-outline', label: 'My Shift' },
  { key: 'settings', icon: 'settings-outline', label: 'Settings' },
];
interface DemoStaff { id: string; name: string; role: 'kitchen' | 'waiter' }

const DEMO_STAFF: DemoStaff[] = [
  { id: 'demo-kitchen', name: 'Kitchen Lead', role: 'kitchen' },
  { id: 'demo-waiter', name: 'Floor Waiter', role: 'waiter' },
];

const EMPTY_SYNC: MobileSyncStatus = { enabled: false, online: false, syncing: false, last_sync_at: null, pending: 0, error: null };
const EMPTY_LAN: LanStatus = {
  host: '', configured: false, online: false, desktopName: null, adminOnline: false, adminDeviceName: null, last_sync_at: null, error: null,
};
const THEME_KEY = 'theme';
const SESSION_KEY = 'session';
const MODES: ThemeMode[] = ['light', 'dark', 'auto'];

function roleLabel(role: string): string {
  if (role === 'admin') return 'Administrator';
  if (role === 'manager') return 'Manager';
  if (role === 'cashier') return 'Cashier';
  if (role === 'waiter') return 'Waiter';
  if (role === 'kitchen') return 'Kitchen staff';
  return role;
}

function syncLabel(c: MobileSyncStatus, l: LanStatus): string {
  const parts: string[] = [];
  if (l.configured) parts.push(l.online ? `Wi-Fi: ${l.desktopName ?? 'desktop'}` : 'Wi-Fi offline');
  if (c.enabled) parts.push(c.syncing ? 'Syncing…' : c.pending > 0 ? `Online · ${c.pending} queued` : 'Online synced');
  else if (!l.configured) parts.push('Offline mode');
  if (!l.online && c.pending > 0) parts.push(`${c.pending} queued`);
  if (!c.enabled && l.configured && !l.online) parts.push('working locally');
  return parts.join(' · ');
}

function AppInner() {
  const insets = useSafeAreaInsets();
  const safeStyle = { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right };
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('auto');
  const [staff, setStaff] = useState<{ id: string; name: string; role: string } | null>(null);
  const [profiles, setProfiles] = useState<StaffProfile[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [nameQuery, setNameQuery] = useState('');
  const [nameOpen, setNameOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [devPassword, setDevPassword] = useState('');
  const [showDevPassword, setShowDevPassword] = useState(false);
  const logoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>('kitchen');
  const [sync, setSync] = useState<MobileSyncStatus>(EMPTY_SYNC);
  const [lan, setLan] = useState<LanStatus>(EMPTY_LAN);
  const [finding, setFinding] = useState(false);
  const [manualHost, setManualHost] = useState('');
  const [manualBusy, setManualBusy] = useState(false);
  const [licenseExpired, setLicenseExpired] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);

  // Alert on new kitchen and bar tickets saved on this phone (from the desktop, cloud or another phone).
  useEffect(() => {
    if (!staff) return;
    void initOrderNotifications();
    let alive = true;
    const seen = new Set<string>();
    const startMs = Date.now() - 15000;
    const check = async () => {
      try {
        const db = await getDb();
        const rows = await db.getAllAsync<{ id: string; table_name: string | null; section: string; items_json: string; created_at: string | null }>(
          "SELECT id, table_name, section, items_json, created_at FROM kot WHERE deleted_at IS NULL ORDER BY created_at ASC",
        );
        if (!alive) return;
        const fresh = rows.filter((r) => !seen.has(r.id));
        for (const r of fresh) seen.add(r.id);
        for (const r of fresh) {
          const created = r.created_at ? Date.parse(r.created_at) : 0;
          if (!Number.isFinite(created) || created < startMs) continue;
          let items: Array<{ name: string; qty: number; size?: string }> = [];
          try { items = JSON.parse(r.items_json) as Array<{ name: string; qty: number; size?: string }>; } catch { /* ignore bad items */ }
          const bar = r.section.split('+').map((x) => x.trim()).includes('Bar');
          const where = r.table_name ?? 'Takeaway / Delivery';
          const summary = items.map((i) => `${i.qty}× ${i.name}${i.size ? ` (${i.size})` : ''}`).join(', ');
          void notifyNewOrder(`New ${bar ? 'Bar' : 'Kitchen'} order · ${where}`, `${r.section} · ${summary || 'New ticket'}`);
        }
      } catch { /* keep checking */ }
    };
    void check();
    const timer = setInterval(() => void check(), 3000);
    return () => { alive = false; clearInterval(timer); };
  }, [staff?.id]);

  // First launch: show the onboarding tour. Staff can play it again from Settings.
  useEffect(() => {
    void getState('onboarding_done').then((done) => { if (done !== '1') setTourOpen(true); }).catch(() => {});
  }, []);
  const finishTour = () => {
    setTourOpen(false);
    void setState('onboarding_done', '1').catch(() => {});
  };

  // Load the saved theme mode and staff session once.
  useEffect(() => {
    void getState(THEME_KEY).then((saved) => {
      if (saved === 'light' || saved === 'dark' || saved === 'auto') setModeState(saved);
    }).catch(() => {});
    void getState(SESSION_KEY).then((saved) => {
      if (!saved) return;
      try {
        const s = JSON.parse(saved) as { id?: string; name?: string; role?: string };
        if (s.id && s.name && s.role) setStaff({ id: s.id, name: s.name, role: s.role });
      } catch { /* ignore a bad saved session */ }
    }).catch(() => {});
  }, []);

  const setMode = (next: ThemeMode) => {
    setModeState(next);
    void setState(THEME_KEY, next).catch(() => {});
  };

  const resolved: 'light' | 'dark' = mode === 'auto' ? (systemScheme === 'dark' ? 'dark' : 'light') : mode;
  const t: AppTheme = resolved === 'dark' ? darkTheme : lightTheme;
  const styles = useMemo(() => makeStyles(t), [t]);

  const demoMode = profiles.length === 0;
  const selectedDemo = DEMO_STAFF.find((s) => s.id === selectedId) ?? null;
  const selectedProfile = profiles.find((p) => p.id === selectedId) ?? null;
  const staffPool: Array<{ id: string; name: string; role: string }> = demoMode ? DEMO_STAFF : profiles;
  const nameMatches = staffPool.filter((s) => s.name.toLowerCase().includes(nameQuery.trim().toLowerCase()));

  const pickStaff = (id: string, name: string) => {
    setSelectedId(id);
    setNameQuery(name);
    setNameOpen(false);
    setError(null);
  };

  useEffect(() => {
    if (!staff) return;
    if (TOOLS_ROLES.includes(staff.role)) setTab('tools');
    else if (staff.role === 'cashier') setTab('pos');
    else if (staff.role === 'kitchen') setTab('kitchen');
    else if (staff.role === 'waiter') setTab('tables');
    else setTab('shifts');
  }, [staff]);

  // Signed-in staff must still exist on the synced staff list. Demo profiles are local only.
  useEffect(() => {
    if (!staff || staff.role === 'dev' || profiles.length === 0 || staff.id.startsWith('demo-')) return;
    if (!profiles.some((p) => p.id === staff.id)) {
      setStaff(null);
      void setState(SESSION_KEY, '').catch(() => {});
    }
  }, [profiles, staff]);

  // Staff list for the sign-in screen. It comes from the desktop over Wi-Fi (or cloud).
  useEffect(() => {
    if (staff) return;
    const refresh = async () => {
      try {
        const list = await loadProfiles();
        setProfiles(list);
        setSelectedId((cur) => (list.some((p) => p.id === cur) ? cur : ''));
      } catch { /* keep the previous list */ }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), 4000);
    return () => clearInterval(timer);
  }, [staff]);

  // Background sync (cloud + Wi-Fi desktop) and license cache check. All devices lock together when the tenant license expires.
  useEffect(() => {
    const stopCloud = startSync(setSync);
    const stopLan = startLanSync(setLan);
    const checkLicense = async () => {
      try {
        const expiresAt = await getLicenseExpiry();
        setLicenseExpired(Boolean(expiresAt) && new Date(expiresAt as string).getTime() <= Date.now());
      } catch { /* keep the previous state */ }
    };
    void checkLicense();
    const timer = setInterval(() => void checkLicense(), 30_000);
    // Find the admin computer on the Wi-Fi this phone is connected to. No address typing.
    const tryFind = () => { if (!getLanStatus().online) void autoConnectDesktop(); };
    const firstFind = setTimeout(tryFind, 600);
    const findTimer = setInterval(tryFind, 20000);
    return () => { stopCloud(); stopLan(); clearInterval(timer); clearTimeout(firstFind); clearInterval(findTimer); };
  }, []);

  const findDesktop = async () => {
    setError(null);
    setFinding(true);
    try {
      const next = await autoConnectDesktop();
      if (next.error) setError(next.error);
    } finally {
      setFinding(false);
    }
  };

  const connectManual = async () => {
    setError(null);
    if (!manualHost.trim()) {
      setError('Enter the Wi-Fi address shown on the admin computer.');
      return;
    }
    setManualBusy(true);
    try {
      const next = await configureDesktop(manualHost);
      if (next.error) setError(next.error);
      else setManualHost(next.host);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not connect to that address.');
    } finally {
      setManualBusy(false);
    }
  };

  const signIn = async () => {
    setError(null);
    if (!/^\d{4,6}$/.test(pin)) return setError('Enter your 4 to 6 digit PIN.');
    if (demoMode) {
      setBusy(true);
      // No desktop connected yet: sample profiles sign in with any PIN so the screens can be reviewed offline.
      await new Promise((r) => setTimeout(r, 250));
      setBusy(false);
      if (!selectedDemo) { setBusy(false); return setError('Choose your name from the drop-down list.'); }
      const s = { id: selectedDemo.id, name: selectedDemo.name, role: selectedDemo.role };
      setStaff(s);
      void setState(SESSION_KEY, JSON.stringify(s)).catch(() => {});
      return;
    }
    if (!selectedProfile) return setError('Choose your name from the drop-down list.');
    let host = await getLanHost();
    if (!host) {
      setBusy(true);
      try { await autoConnectDesktop(); } finally { setBusy(false); }
      host = await getLanHost();
    }
    if (!host) return setError('Admin computer not found on this Wi-Fi. Connect this phone to the restaurant Wi-Fi and keep the admin computer open.');
    setBusy(true);
    try {
      const user = await loginViaLan(selectedProfile.id, pin);
      const s = { id: user.id, name: user.name, role: user.role };
      await setState(SESSION_KEY, JSON.stringify(s));
      setStaff(s);
      setPin('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign in failed. Check the PIN and the Wi-Fi.');
    } finally {
      setBusy(false);
    }
  };

  const cancelLogoTimer = () => {
    if (logoTimer.current) {
      clearTimeout(logoTimer.current);
      logoTimer.current = null;
    }
  };
  const startLogoTimer = () => {
    cancelLogoTimer();
    logoTimer.current = setTimeout(() => {
      logoTimer.current = null;
      setDevOpen(true);
      setError(null);
    }, 5000);
  };

  const devSignIn = async () => {
    setError(null);
    if (!devPassword) return setError('Enter the developer password.');
    setBusy(true);
    try {
      const user = await loginViaLanDev(devPassword);
      const s = { id: user.id, name: user.name, role: user.role };
      await setState(SESSION_KEY, JSON.stringify(s));
      setStaff(s);
      setPin('');
      setDevPassword('');
      setShowDevPassword(false);
      setDevOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Developer sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  const signOut = () => {
    setStaff(null);
    setPin('');
    setShowPin(false);
    setDevOpen(false);
    setDevPassword('');
    setShowDevPassword(false);
    setError(null);
    void setState(SESSION_KEY, '').catch(() => {});
    void setState('desktop_token', '').catch(() => {});
  };

  const themeRow = (label = true) => (
    <View style={styles.themeRow}>
      {label && <Text style={styles.themeLabel}>Theme</Text>}
      {MODES.map((m) => (
        <Pressable key={m} onPress={() => setMode(m)} style={[styles.themeChip, mode === m && styles.themeChipOn]}>
          <Text style={[styles.themeChipText, mode === m && styles.themeChipTextOn]}>
            {m === 'light' ? 'Light' : m === 'dark' ? 'Dark' : 'Auto'}
          </Text>
        </Pressable>
      ))}
    </View>
  );

  const ctx = { theme: t, mode, setMode };

  // Expired license: the developer keeps full access. Admin and manager see only the License page. Other staff are locked out.
  const licenseLocked = licenseExpired && staff?.role !== 'dev';
  const licenseAdminOnly = licenseLocked && (staff?.role === 'admin' || staff?.role === 'manager');

  if (licenseLocked && !licenseAdminOnly) {
    return (
      <ThemeContext.Provider value={ctx}>
        <View style={[styles.root, safeStyle]}>
          <StatusBar style={t.statusBar} />
          <View style={styles.lockWrap}>
            <View style={styles.glassCard}>
              <Image source={require('./assets/logo.png')} style={styles.logo} resizeMode="contain" />
              <Text style={styles.title}>Subscription expired</Text>
              <Text style={styles.subtitle}>
                This device is locked. Ask the admin to renew the restaurant subscription. The app unlocks after the next sync.
              </Text>
              {themeRow()}
              <BrandCredit />
            </View>
          </View>
        </View>
      </ThemeContext.Provider>
    );
  }

  if (!staff) {
    return (
      <ThemeContext.Provider value={ctx}>
        <View style={[styles.root, safeStyle]}>
          <StatusBar style={t.statusBar} />
          <View style={styles.brandBar}><View style={[styles.brandBarSeg, { backgroundColor: t.pepper }]} /><View style={[styles.brandBarSeg, { backgroundColor: t.yellow }]} /></View>
          <ScrollView contentContainerStyle={styles.loginWrap} keyboardShouldPersistTaps="handled">
            {devOpen ? (
              <>
                <Image source={require('./assets/logo.png')} style={styles.logo} resizeMode="contain" />
                <Text style={styles.title}>Magic Finger Staff</Text>
                <Text style={styles.subtitle}>Developer sign in</Text>
                <View style={styles.glassCard}>
                  <Text style={styles.cardLabel}>Developer access</Text>
                  <Text style={styles.wifiSub}>Enter the developer password from the desktop .env file (MF_DEV_PASSWORD).</Text>
                  <View style={[styles.pinRow, { marginTop: 8 }]}>
                    <TextInput
                      style={[styles.input, styles.nameInput, { flex: 1, marginTop: 0 }]}
                      placeholder="Developer password"
                      placeholderTextColor={t.ink3}
                      autoCapitalize="none"
                      autoCorrect={false}
                      secureTextEntry={!showDevPassword}
                      value={devPassword}
                      onChangeText={setDevPassword}
                      onSubmitEditing={() => void devSignIn()}
                    />
                    <Pressable onPress={() => setShowDevPassword((v) => !v)} style={styles.showPinBtn} accessibilityLabel={showDevPassword ? 'Hide password' : 'Show password'}>
                      <Text style={styles.showPinText}>{showDevPassword ? 'Hide' : 'Show'}</Text>
                    </Pressable>
                  </View>
                  {error && <Text style={styles.error}>{error}</Text>}
                  <Pressable style={[styles.primaryBtn, busy && { opacity: 0.6 }]} disabled={busy} onPress={() => void devSignIn()}>
                    {busy ? <ActivityIndicator color={t.onAccent} /> : <Text style={styles.primaryBtnText}>Developer sign in</Text>}
                  </Pressable>
                  <Pressable onPress={() => { cancelLogoTimer(); setDevOpen(false); setDevPassword(''); setShowDevPassword(false); setError(null); }} style={styles.backBtn} accessibilityLabel="Go back to staff sign in">
                    <Text style={styles.backBtnText}>Go back</Text>
                  </Pressable>
                </View>
                {themeRow()}
              </>
            ) : (
              <>
            <Pressable onPressIn={startLogoTimer} onPressOut={cancelLogoTimer} delayLongPress={5000} accessibilityLabel="Magic Finger logo. Hold for 5 seconds for developer access.">
              <Image source={require('./assets/logo.png')} style={styles.logo} resizeMode="contain" />
            </Pressable>
            <Text style={styles.title}>Magic Finger Staff</Text>
            <Text style={styles.subtitle}>
              Kitchen &amp; floor staff app · {syncLabel(sync, lan)}
            </Text>

            <View style={styles.glassCard}>
              <Text style={styles.cardLabel}>Who are you?</Text>
              <TextInput
                style={[styles.input, styles.nameInput]}
                placeholder="Type your name to search…"
                placeholderTextColor={t.ink3}
                autoCorrect={false}
                value={nameQuery}
                onChangeText={(v) => { setNameQuery(v); setSelectedId(''); setNameOpen(true); }}
                onFocus={() => setNameOpen(true)}
              />
              {nameOpen && (
                <View style={styles.dropdown}>
                  {nameMatches.length === 0 && (
                    <Text style={styles.noMatch}>No staff name matches “{nameQuery.trim()}”.</Text>
                  )}
                  {nameMatches.map((s) => (
                    <Pressable
                      key={s.id}
                      onPress={() => pickStaff(s.id, s.name)}
                      style={[styles.profile, selectedId === s.id && styles.profileOn]}
                    >
                      <View style={styles.avatar}><Text style={styles.avatarText}>{s.name.slice(0, 1)}</Text></View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.profileName}>{s.name}</Text>
                        <Text style={styles.profileRole}>{roleLabel(s.role)}</Text>
                      </View>
                    </Pressable>
                  ))}
                </View>
              )}
              <View style={styles.pinRow}>
                <TextInput
                  style={[styles.input, styles.pinInput]}
                  placeholder="PIN"
                  placeholderTextColor={t.ink3}
                  keyboardType="number-pad"
                  secureTextEntry={!showPin}
                  maxLength={6}
                  value={pin}
                  onChangeText={(v) => setPin(v.replace(/\D/g, ''))}
                  onSubmitEditing={() => void signIn()}
                />
                <Pressable onPress={() => setShowPin((v) => !v)} style={styles.showPinBtn} accessibilityLabel={showPin ? 'Hide PIN' : 'Show PIN'}>
                  <Text style={styles.showPinText}>{showPin ? 'Hide' : 'Show'}</Text>
                </Pressable>
              </View>
              {error && <Text style={styles.error}>{error}</Text>}
              <Pressable style={[styles.primaryBtn, busy && { opacity: 0.6 }]} disabled={busy} onPress={() => void signIn()}>
                {busy ? <ActivityIndicator color={t.onAccent} /> : <Text style={styles.primaryBtnText}>Sign in</Text>}
              </Pressable>
              <Text style={styles.hint}>
                {demoMode
                  ? 'No desktop connected yet. These sample profiles sign in with any 4 to 6 digit PIN. Connect the restaurant Wi-Fi below to load the real staff, shifts and tickets.'
                  : 'Staff list, shifts, clock records and stock come from the admin computer on the same Wi-Fi and are saved on this phone.'}
              </Text>
            </View>

            <View style={styles.glassCard}>
              <Text style={styles.cardLabel}>Restaurant Wi-Fi</Text>
              <Text style={styles.wifiSub}>The app finds the admin computer on the Wi-Fi this phone is using now. You do not need to type an address.</Text>
              <Pressable style={[styles.primaryBtn, finding && { opacity: 0.6 }]} disabled={finding} onPress={() => void findDesktop()}>
                {finding ? <ActivityIndicator color={t.onAccent} /> : <Text style={styles.primaryBtnText}>{lan.configured ? 'Find admin computer again' : 'Find admin computer'}</Text>}
              </Pressable>
              <Text style={styles.wifiSub}>Or type the Wi-Fi address shown on the admin computer (for example 192.168.1.5:47812). Find it in the admin app: Settings → Staff phones over Wi-Fi.</Text>
              <TextInput
                style={[styles.input, styles.nameInput, { marginTop: 8 }]}
                placeholder="Wi-Fi address"
                placeholderTextColor={t.ink3}
                autoCapitalize="none"
                autoCorrect={false}
                value={manualHost}
                onChangeText={setManualHost}
                onSubmitEditing={() => void connectManual()}
              />
              <Pressable style={[styles.primaryBtn, manualBusy && { opacity: 0.6 }]} disabled={manualBusy} onPress={() => void connectManual()}>
                {manualBusy ? <ActivityIndicator color={t.onAccent} /> : <Text style={styles.primaryBtnText}>Connect to this address</Text>}
              </Pressable>
              <Text style={[styles.wifiState, lan.online ? { color: t.mint } : { color: t.ink3 }]}>
                {lan.online
                  ? `Connected to ${lan.desktopName ?? 'desktop'}${lan.adminOnline ? ' · Admin dashboard on this Wi-Fi' : ' · Admin not signed in on this Wi-Fi'}`
                  : finding ? 'Looking for the admin computer on this Wi-Fi…' : lan.error ?? (lan.configured ? 'Admin computer not reachable now.' : 'Looking for the admin computer on this Wi-Fi…')}
              </Text>
            </View>
            {themeRow()}
            <BrandCredit />
              </>
            )}
          </ScrollView>
        </View>
        <OnboardingTour visible={tourOpen} onClose={finishTour} />
      </ThemeContext.Provider>
    );
  }

  if (licenseAdminOnly && staff) {
    return (
      <ThemeContext.Provider value={ctx}>
        <View style={[styles.root, safeStyle]}>
          <StatusBar style={t.statusBar} />
          <View style={styles.brandBar}><View style={[styles.brandBarSeg, { backgroundColor: t.pepper }]} /><View style={[styles.brandBarSeg, { backgroundColor: t.yellow }]} /></View>
          <View style={styles.header}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.headerTitle}>License</Text>
              <Text style={styles.headerSub}>{staff.name} · {roleLabel(staff.role)}</Text>
            </View>
            <Pressable onPress={signOut} style={styles.showPinBtn} accessibilityLabel="Sign out">
              <Text style={styles.showPinText}>Sign out</Text>
            </Pressable>
          </View>
          <View style={styles.expiredBanner}>
            <Text style={styles.expiredBannerText}>Subscription expired. Renew in License to unlock all devices.</Text>
          </View>
          <View style={{ flex: 1 }}>
            <DesktopToolsScreen staff={{ id: staff.id, name: staff.name, role: staff.role }} lan={lan} lockedToLicense />
          </View>
          <BrandCredit compact />
        </View>
      </ThemeContext.Provider>
    );
  }

  const isOwner = TOOLS_ROLES.includes(staff.role);
  const canPos = POS_ROLES.includes(staff.role);

  return (
    <ThemeContext.Provider value={ctx}>
      <View style={[styles.root, safeStyle]}>
        <StatusBar style={t.statusBar} />
        <View style={styles.brandBar}><View style={[styles.brandBarSeg, { backgroundColor: t.pepper }]} /><View style={[styles.brandBarSeg, { backgroundColor: t.yellow }]} /></View>
        <View style={styles.header}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.headerTitle}>{TAB_TITLE[tab]}</Text>
            <Text style={styles.headerSub}>{staff.name} · {roleLabel(staff.role)} · {syncLabel(sync, lan)}</Text>
          </View>
          <Image source={require('./assets/logo.png')} style={styles.headerLogo} resizeMode="contain" />
        </View>

        <View style={{ flex: 1 }}>
          {tab === 'pos' && canPos && <PosScreen staff={{ id: staff.id, name: staff.name, role: staff.role }} lan={lan} />}
          {tab === 'kitchen' && <KitchenScreen />}
          {tab === 'tables' && <TablesScreen />}
          {tab === 'inventory' && <InventoryScreen staff={{ id: staff.id, name: staff.name, role: staff.role }} />}
          {tab === 'shifts' && <ShiftsScreen staff={{ id: staff.id, name: staff.name, role: staff.role }} lan={lan} />}
          {tab === 'tools' && isOwner && <DesktopToolsScreen staff={{ id: staff.id, name: staff.name, role: staff.role }} lan={lan} />}
          {tab === 'settings' && <SettingsScreen staff={{ id: staff.id, name: staff.name, role: staff.role }} lan={lan} sync={sync} onSignOut={signOut} onShowTour={() => setTourOpen(true)} />}
        </View>

        <BrandCredit compact />
        <View style={styles.tabBar}>
          {TABS.filter((item) => (item.key !== 'tools' || isOwner) && (item.key !== 'pos' || canPos)).map((item) => (
            <Pressable
              key={item.key}
              style={[styles.tab, tab === item.key && styles.tabOn]}
              onPress={() => setTab(item.key)}
              accessibilityLabel={item.label}
              accessibilityRole="button"
              accessibilityState={{ selected: tab === item.key }}
            >
              <Ionicons name={item.icon} size={23} color={tab === item.key ? t.accent : t.ink3} />
            </Pressable>
          ))}
        </View>
      </View>
      <OnboardingTour visible={tourOpen} onClose={finishTour} />
    </ThemeContext.Provider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <AppInner />
      <UpdateModal />
    </SafeAreaProvider>
  );
}

function makeStyles(theme: AppTheme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg },
    brandBar: { flexDirection: 'row', height: 4, marginBottom: 2 },
    brandBarSeg: { flex: 1 },
    loginWrap: { flexGrow: 1, justifyContent: 'center', padding: 24 },
    lockWrap: { flex: 1, justifyContent: 'center', padding: 24 },
    expiredBanner: { backgroundColor: `${theme.danger}18`, borderColor: `${theme.danger}55`, borderWidth: 1, borderRadius: 12, marginHorizontal: 14, marginVertical: 8, padding: 10 },
    expiredBannerText: { color: theme.danger, fontSize: 12.5, fontWeight: '700', textAlign: 'center' },
    logo: { width: 156, height: 110, alignSelf: 'center', marginBottom: 8, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 26, padding: 6, borderWidth: 2, borderColor: theme.yellow },
    title: { fontSize: 24, fontWeight: '800', color: theme.ink, textAlign: 'center', letterSpacing: -0.5 },
    subtitle: { fontSize: 13, color: theme.ink3, textAlign: 'center', marginTop: 4, marginBottom: 20 },
    glassCard: { backgroundColor: theme.glassStrong, borderRadius: theme.radius, padding: 18, borderWidth: 1, borderColor: theme.border, shadowColor: theme.pepper, shadowOpacity: 0.16, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 6, marginBottom: 12 },
    cardLabel: { fontSize: 12, fontWeight: '800', color: theme.ink2, marginBottom: 8, letterSpacing: 0.3 },
    profile: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: theme.radiusSm, backgroundColor: theme.surface, marginBottom: 8, borderWidth: 1, borderColor: 'transparent' },
    profileOn: { borderColor: theme.accent, backgroundColor: theme.surfaceOn },
    avatar: { width: 34, height: 34, borderRadius: 12, backgroundColor: theme.accent, alignItems: 'center', justifyContent: 'center' },
    avatarText: { color: '#fff', fontWeight: '800' },
    profileName: { fontWeight: '700', color: theme.ink },
    profileRole: { fontSize: 12, color: theme.ink3 },
    input: { backgroundColor: theme.inputBg, borderRadius: theme.radiusSm, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: theme.ink, marginTop: 8, textAlign: 'center', letterSpacing: 4, borderWidth: 1, borderColor: theme.inputBorder },
    nameInput: { letterSpacing: 0.3, fontSize: 15, marginTop: 0, textAlign: 'left' },
    pinRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    pinInput: { flex: 1 },
    showPinBtn: { paddingHorizontal: 14, paddingVertical: 12, borderRadius: theme.pill, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border },
    showPinText: { fontSize: 12.5, fontWeight: '700', color: theme.ink2 },
    dropdown: { marginTop: 8, gap: 0 },
    noMatch: { fontSize: 12.5, color: theme.ink3, paddingVertical: 10, textAlign: 'center' },
    error: { color: theme.danger, marginTop: 8, fontSize: 12.5, textAlign: 'center' },
    primaryBtn: { marginTop: 12, backgroundColor: theme.accent, borderRadius: theme.pill, paddingVertical: 14, alignItems: 'center', shadowColor: theme.pepper, shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 5 },
    primaryBtnText: { color: theme.onAccent, fontWeight: '800', fontSize: 15 },
    hint: { fontSize: 11.5, color: theme.ink3, textAlign: 'center', marginTop: 12, lineHeight: 16 },
    backBtn: { marginTop: 10, paddingVertical: 10, alignItems: 'center', borderRadius: theme.pill, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border },
    backBtnText: { fontSize: 13, fontWeight: '700', color: theme.ink2 },
    wifiSub: { fontSize: 11.5, color: theme.ink3, lineHeight: 16 },
    wifiState: { fontSize: 12, fontWeight: '700', marginTop: 10, textAlign: 'center' },
    themeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 16 },
    themeLabel: { fontSize: 12, color: theme.ink3, marginRight: 4 },
    themeChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: theme.pill, backgroundColor: theme.glass, borderWidth: 1, borderColor: theme.border },
    themeChipOn: { backgroundColor: theme.yellow, borderColor: theme.yellow2 },
    themeChipText: { fontSize: 12, fontWeight: '700', color: theme.ink3 },
    themeChipTextOn: { color: theme.onYellow },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 10, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.inputBorder },
    headerLogo: { width: 76, height: 46, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.94)', padding: 3, borderWidth: 1.5, borderColor: theme.yellow },
    headerTitle: { fontSize: 23, fontWeight: '800', color: theme.ink, letterSpacing: -0.5 },
    headerSub: { fontSize: 12, color: theme.ink3, marginTop: 2 },
    signOutBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: theme.pill, backgroundColor: theme.glass, borderWidth: 1, borderColor: theme.border },
    signOutText: { fontWeight: '700', color: theme.ink2, fontSize: 12.5 },
    tabBar: { flexDirection: 'row', margin: 14, padding: 4, borderRadius: theme.pill, backgroundColor: theme.glass, borderWidth: 1, borderColor: theme.border, gap: 4, shadowColor: theme.shadow, shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
    tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: theme.pill },
    tabOn: { backgroundColor: theme.tabOnBg, shadowColor: theme.pepper, shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
    tabText: { fontWeight: '700', color: theme.ink3, fontSize: 11 },
    tabTextOn: { color: theme.accent },
  });
}
