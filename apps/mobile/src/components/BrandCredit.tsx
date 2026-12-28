import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';

/** Developer credit link. Opens in the phone's web browser. */
export const BLACKBOX_URL = 'https://blackboxtech.online';

/**
 * "Design & Developed by BLACK-BOX TECH" credit with the BLACK-BOX logo.
 * Tap it to open https://blackboxtech.online in the browser.
 */
export default function BrandCredit({ compact, light }: { compact?: boolean; light?: boolean }) {
  const { theme: t } = useTheme();
  const ink = light ? '#f5ede4' : t.ink3;
  const strong = light ? '#ffffff' : t.ink2;
  return (
    <Pressable
      onPress={() => void Linking.openURL(BLACKBOX_URL).catch(() => {})}
      style={({ pressed }) => [styles.wrap, compact ? styles.wrapCompact : styles.wrapNormal, pressed && { opacity: 0.65 }]}
      accessibilityRole="link"
      accessibilityLabel="Design and developed by BLACK-BOX TECH. Open blackboxtech.online."
    >
      <View style={styles.logoBox}>
        <Image source={require('../../assets/blackbox-logo.png')} style={styles.logo} resizeMode="contain" />
      </View>
      <Text style={[styles.text, { color: ink }]}>
        Design &amp; Developed by <Text style={[styles.strong, { color: strong }]}>BLACK-BOX TECH</Text>
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, alignSelf: 'center', borderRadius: 999 },
  wrapNormal: { marginTop: 14, paddingVertical: 6, paddingHorizontal: 10 },
  wrapCompact: { paddingVertical: 3, paddingHorizontal: 8 },
  logoBox: { width: 20, height: 20, borderRadius: 999, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', padding: 2, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.12)' },
  logo: { width: '100%', height: '100%' },
  text: { fontSize: 11, fontWeight: '600' },
  strong: { fontWeight: '800' },
});
