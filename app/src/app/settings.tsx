import { router } from 'expo-router';
import { ChevronLeft, ChevronRight, ClipboardCheck, FlaskConical, Server, ShieldCheck } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from '@/components/ui/Button';
import { Banner } from '@/components/ui/Feedback';
import { PressableScale } from '@/components/ui/PressableScale';
import { Segmented } from '@/components/ui/Segmented';
import { Text } from '@/components/ui/Text';
import { coverage, LANGUAGES, useT } from '@/i18n';
import { API_URL } from '@/lib/api';
import { useHealth } from '@/lib/health';
import { setSetting, useSetting, type ThemePref } from '@/lib/settings';
import { useTheme } from '@/theme/theme';
import { CSS_EASE_OUT, DUR } from '@/theme/motion';
import { radius } from '@/theme/tokens';

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const t = useT();
  const themePref = useSetting('themePref');
  const textScale = useSetting('textScale');
  const lang = useSetting('lang');
  const alertBeforeStop = useSetting('alertBeforeStop');
  const haptics = useSetting('haptics');
  const { status, dataMode } = useHealth();

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 18, paddingBottom: insets.bottom + 40, gap: 16, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <IconButton icon={ChevronLeft} label={t('common.back')} onPress={() => router.back()} />
        <Text variant="display">{t('settings.title')}</Text>
      </View>

      <Group title={t('settings.appearance')}>
        <Segmented<ThemePref> label={t('settings.appearance')} value={themePref} onChange={(v) => setSetting('themePref', v)}
          options={[{ value: 'system', label: t('settings.theme.system') }, { value: 'light', label: t('settings.theme.light') }, { value: 'dark', label: t('settings.theme.dark') }]} />
        <Text variant="label" color="textMuted" style={{ marginTop: 6 }}>{t('settings.textSize')}</Text>
        <Segmented<'1' | '1.15'> label={t('settings.textSize')} value={String(textScale) as '1' | '1.15'} onChange={(v) => setSetting('textScale', v === '1' ? 1 : 1.15)}
          options={[{ value: '1', label: t('settings.textNormal') }, { value: '1.15', label: t('settings.textLarge') }]} />
        <Text variant="caption" color="textSubtle">{t('settings.reducedMotion')}</Text>
      </Group>

      <Group title={t('settings.language')}>
        {LANGUAGES.map((l) => {
          const cov = coverage(l.code);
          const selected = lang === l.code;
          return (
            <PressableScale key={l.code} onPress={() => setSetting('lang', l.code)} accessibilityRole="radio" accessibilityState={{ selected }} style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text variant="headline">{l.native}</Text>
                {cov < 1 ? <Text variant="caption" color="textMuted">{cov === 0 ? 'Not translated yet' : `${Math.round(cov * 100)}% translated`}</Text> : null}
              </View>
              <Radio on={selected} />
            </PressableScale>
          );
        })}
        {coverage(lang) < 1 ? <Text variant="caption" color="textSubtle">{t('settings.langComingSoon')}</Text> : null}
      </Group>

      <Group title={t('settings.trip')}>
        <ToggleRow label={t('settings.alertBeforeStop')} on={alertBeforeStop} onToggle={() => setSetting('alertBeforeStop', !alertBeforeStop)} />
        <ToggleRow label={t('settings.haptics')} on={haptics} onToggle={() => setSetting('haptics', !haptics)} />
      </Group>

      <Group title={t('settings.data')}>
        {dataMode === 'development' ? <Banner icon={FlaskConical} tone="info" text={t('settings.dataDev')} /> : dataMode === 'production' ? <Banner icon={ShieldCheck} tone="info" text={t('settings.dataProd')} /> : null}
        <View style={styles.row}>
          <Server size={18} color={c.textMuted} />
          <View style={{ flex: 1 }}>
            <Text variant="label">{t('settings.server')}</Text>
            <Text variant="caption" color="textMuted" numberOfLines={1}>{API_URL} · {status === 'ok' ? 'connected' : status === 'down' ? 'unreachable' : 'checking…'}</Text>
          </View>
        </View>
        <Text variant="caption" color="textSubtle">Map data © OpenStreetMap contributors, tiles by OpenFreeMap.</Text>
      </Group>

      <PressableScale onPress={() => router.push('/verify')} style={[styles.row, { backgroundColor: c.surface, borderRadius: radius.lg, paddingHorizontal: 16 }]} accessibilityRole="link">
        <ClipboardCheck size={20} color={c.text} />
        <Text variant="headline" style={{ flex: 1 }}>{t('settings.verifier')}</Text>
        <ChevronRight size={20} color={c.textMuted} />
      </PressableScale>
    </ScrollView>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text variant="overline" color="textMuted" style={{ marginTop: 8 }}>{title}</Text>
      <View style={{ backgroundColor: c.surface, borderRadius: radius.lg, padding: 14, gap: 10 }}>{children}</View>
    </View>
  );
}

function Radio({ on }: { on: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: on ? c.brandInk : c.borderStrong, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c.brandInk, transform: [{ scale: on ? 1 : 0.5 }], opacity: on ? 1 : 0, transitionProperty: ['transform', 'opacity'], transitionDuration: DUR.small, transitionTimingFunction: CSS_EASE_OUT }} />
    </View>
  );
}

function ToggleRow({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  const { c } = useTheme();
  return (
    <PressableScale onPress={onToggle} haptic="selection" accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={label} style={styles.row}>
      <Text variant="headline" style={{ flex: 1 }}>{label}</Text>
      <View style={{ width: 52, height: 32, borderRadius: 16, padding: 3, backgroundColor: on ? c.brand : c.borderStrong, transitionProperty: 'backgroundColor', transitionDuration: DUR.small } as object}>
        <Animated.View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: '#fff', transform: [{ translateX: on ? 20 : 0 }], transitionProperty: 'transform', transitionDuration: DUR.small, transitionTimingFunction: CSS_EASE_OUT }} />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
});
