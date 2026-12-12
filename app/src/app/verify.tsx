import { router } from 'expo-router';
import { CheckCheck, ChevronLeft, KeyRound, LogOut, Search, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SubmissionStatusBadge } from '@/components/ui/Badge';
import { Button, IconButton } from '@/components/ui/Button';
import { FieldLabel, Picker, TextField } from '@/components/ui/Field';
import { Banner, EmptyState } from '@/components/ui/Feedback';
import { Segmented } from '@/components/ui/Segmented';
import { Text } from '@/components/ui/Text';
import { api, ApiError } from '@/lib/api';
import { relativeDate } from '@/lib/format';
import { setSetting, useSetting } from '@/lib/settings';
import { submissionSummary } from '@/lib/submission-text';
import type { NetworkStop, Submission, SubmissionStatus } from '@/lib/types';
import { useTheme } from '@/theme/theme';
import { EASE_OUT } from '@/theme/motion';
import { radius } from '@/theme/tokens';

const ROW_LAYOUT = LinearTransition.duration(220).easing(EASE_OUT);

/** Verifier console: token-gated review queue. Verifying applies the change server-side with history. */
export default function VerifyScreen() {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const token = useSetting('verifierToken');
  const [who, setWho] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [authError, setAuthError] = useState<string | undefined>();
  const [filter, setFilter] = useState<SubmissionStatus>('pending');
  const [items, setItems] = useState<Submission[]>([]);
  const [stops, setStops] = useState<NetworkStop[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const [tick, setTick] = useState(0);
  const load = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!token) return;
    api.verifier.whoami(token).then((r) => setWho(r.verifier)).catch(() => { setSetting('verifierToken', null); });
    api.network().then((r) => setStops(r.data.stops)).catch(() => {});
  }, [token]);
  useEffect(() => {
    if (!token) return;
    let alive = true;
    api.verifier.list(token, filter)
      .then((x) => alive && setItems(x))
      .catch((e) => { if (alive && e instanceof ApiError && e.kind === 'unauthorized') { setSetting('verifierToken', null); setWho(null); } });
    return () => { alive = false; };
  }, [token, filter, tick]);

  const signIn = async () => {
    try {
      const r = await api.verifier.whoami(input.trim());
      setSetting('verifierToken', input.trim());
      setWho(r.verifier);
      setAuthError(undefined);
    } catch {
      setAuthError('That access code was not accepted.');
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 18, paddingBottom: insets.bottom + 40, gap: 18, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <IconButton icon={ChevronLeft} label="Back" onPress={() => router.back()} />
        <Text variant="display" style={{ flex: 1 }}>Verifier console</Text>
        {who ? <IconButton icon={LogOut} label="Sign out" onPress={() => { setSetting('verifierToken', null); setWho(null); setItems([]); }} /> : null}
      </View>

      {!token || !who ? (
        <View style={{ gap: 14 }}>
          <Text variant="body" color="textMuted">For authorised verifiers. Enter your access code to review rider reports.</Text>
          <TextField value={input} onChangeText={setInput} placeholder="Access code" secureTextEntry autoCapitalize="none" error={authError} prefix={<KeyRound size={20} color={c.textMuted} />} onSubmitEditing={signIn} />
          <Button label="Sign in" onPress={signIn} disabled={input.trim().length < 6} />
        </View>
      ) : (
        <>
          <Text variant="label" color="textMuted">Signed in as {who}</Text>
          <Segmented label="Filter" value={filter} onChange={setFilter} options={[{ value: 'pending', label: 'Pending' }, { value: 'under_review', label: 'In review' }, { value: 'verified', label: 'Verified' }, { value: 'rejected', label: 'Rejected' }]} />
          {msg ? <Banner icon={CheckCheck} tone="info" text={msg} /> : null}
          {!items.length ? <EmptyState icon={CheckCheck} title="Nothing here" body="No reports with this status." /> : null}
          {items.map((s) => (
            <Animated.View key={s.id} layout={ROW_LAYOUT} entering={FadeInDown.duration(220)} exiting={FadeOut.duration(160)}>
              <ReviewCard s={s} token={token} stops={stops} onDone={(text) => { setMsg(text); load(); }} />
            </Animated.View>
          ))}
        </>
      )}
    </ScrollView>
  );
}

function ReviewCard({ s, token, stops, onDone }: { s: Submission; token: string; stops: NetworkStop[]; onDone: (msg: string) => void }) {
  const { c } = useTheme();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [board, setBoard] = useState<string | null>(null);
  const [alight, setAlight] = useState<string | null>(null);
  const stopItems = useMemo(() => stops.map((x) => ({ id: x.id, title: x.name })), [stops]);
  const p = s.payload as Record<string, string>;
  const needsMapping = s.type === 'new_route' && (!p.boardStopId || !p.alightStopId);
  const open = s.status === 'pending' || s.status === 'under_review';

  const act = async (action: 'review' | 'verify' | 'reject') => {
    setBusy(action);
    setErrors({});
    try {
      const resolution: Record<string, string> = {};
      if (board) resolution.boardStopId = board;
      if (alight) resolution.alightStopId = alight;
      await api.verifier.act(token, s.id, action, { note: note.trim() || undefined, resolution });
      onDone(action === 'verify' ? `Report #${s.id} verified and applied. Change recorded in history.` : action === 'reject' ? `Report #${s.id} rejected.` : `Report #${s.id} is now under review.`);
    } catch (e) {
      if (e instanceof ApiError && e.fields) setErrors(e.fields);
      else setErrors({ note: e instanceof Error ? e.message : 'Failed' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: c.surface }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <SubmissionStatusBadge status={s.status} />
        <Text variant="caption" color="textMuted">#{s.id} · {relativeDate(s.createdAt)} · seen {s.observedWhen.replace('_', ' ')}</Text>
      </View>
      <Text variant="headline">{submissionSummary(s)}</Text>
      {p.details ? <Text variant="body" color="textMuted">“{p.details}”</Text> : null}
      {open ? (
        <>
          {needsMapping ? (
            <View style={{ gap: 8 }}>
              <Text variant="caption" color="textMuted">Map free-text places to known stops before verifying:</Text>
              {!p.boardStopId ? <><FieldLabel label={`Board: “${p.boardName}”`} /><Picker items={stopItems} value={board} onChange={setBoard} placeholder="Choose stop" error={errors.boardStopId} /></> : null}
              {!p.alightStopId ? <><FieldLabel label={`Alight: “${p.alightName}”`} /><Picker items={stopItems} value={alight} onChange={setAlight} placeholder="Choose stop" error={errors.alightStopId} /></> : null}
            </View>
          ) : null}
          <TextField value={note} onChangeText={setNote} placeholder="Note to rider (needed to reject)" error={errors.note} />
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {s.status === 'pending' ? <Button size="sm" variant="secondary" icon={Search} label="Start review" onPress={() => act('review')} loading={busy === 'review'} /> : null}
            <Button size="sm" variant="primary" icon={CheckCheck} label="Verify & apply" onPress={() => act('verify')} loading={busy === 'verify'} />
            <Button size="sm" variant="danger" icon={X} label="Reject" onPress={() => act('reject')} loading={busy === 'reject'} />
          </View>
        </>
      ) : s.reviewNote ? <Text variant="caption" color="textMuted">Note: {s.reviewNote}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: 16, gap: 12 },
});
