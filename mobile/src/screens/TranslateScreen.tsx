import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import type { ScrollViewInstance } from 'react-native';
import { ActivityIndicator, Alert, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Alt, alternatives, translate } from '../lib/claude';
import { Code, dialectOf, LangCode, LANGS } from '../lib/langs';
import { claudeCtx, sttKeys, useSettings } from '../lib/settings';
import { say, stopSpeaking } from '../lib/speech';
import { sttEngine } from '../lib/stt';
import { useListener } from '../lib/useListener';
import { RIVER, RIVER_INK, SUN, SUN_INK, usePalette } from '../theme';

type Result = { src: string; from: Code; to: Code; text: string; note: string };
type Props = { onConversation: () => void; onSettings: () => void };

export default function TranslateScreen({ onConversation, onSettings }: Props) {
  const { s, set } = useSettings();
  const p = usePalette();
  const L = LANGS[s.lang];
  const [src, setSrc] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [alts, setAlts] = useState<Alt[] | null>(null);
  const [altBusy, setAltBusy] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const listener = useListener();
  const from: Code = s.dir === 'toEn' ? s.lang : 'en';
  const canVoice = !!sttEngine(sttKeys(s));

  const fail = (e: any) => {
    if (e?.name === 'AbortError') return;
    Alert.alert('Something went wrong', e?.message ?? 'Try again.', e?.code === 'nokey'
      ? [{ text: 'Later' }, { text: 'Open Settings', onPress: onSettings }] : undefined);
  };
  const speakIfOn = (text: string, code: Code) => { if (s.autoSpeak) say(text, code, s.lang, s.dialects[s.lang], s.rate); };

  async function run(text = src) {
    Keyboard.dismiss();
    text = text.trim();
    if (!text) return;
    setBusy(true); setAlts(null);
    try {
      const r = await translate(claudeCtx(s), text, from);
      const to: Code = r.from === 'en' ? s.lang : 'en';
      setRes({ src: text, from: r.from, to, text: r.text, note: r.note });
      const hist = [{ src: text, text: r.text, from: r.from, lang: s.lang }, ...s.history.filter(h => h.src !== text)].slice(0, 40);
      set({ history: hist, ...(r.from !== from ? { dir: r.from === 'en' ? 'toX' : 'toEn' } : {}) });
      speakIfOn(r.text, to);
      requestAnimationFrame(() => scroll.current?.scrollTo({ y: 0, animated: true }));
    } catch (e) { fail(e); }
    setBusy(false);
  }

  async function showAlts() {
    if (!res) return;
    setAltBusy(true); setAlts(null);
    try { setAlts(await alternatives(claudeCtx(s), res.src, res.from, res.text)); } catch (e) { fail(e); }
    setAltBusy(false);
  }

  function mic() {
    Keyboard.dismiss();
    if (listener.active) { listener.stop(true); return; }
    if (!canVoice) { fail({ message: 'Add an OpenAI key in Settings to use the microphone.', code: 'nokey' }); return; }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const base = src.trim();
    listener.start({
      continuous: false, expect: from, lang: s.lang, keys: sttKeys(s),
      onHeard: h => { const t = (base ? base + ' ' : '') + h.text; setSrc(t); run(t); },
      onError: fail,
    });
  }

  const switchLang = (lang: LangCode) => {
    if (lang === s.lang) return;
    listener.stop(false); stopSpeaking();
    set({ lang }); setRes(null); setAlts(null);
  };
  const swap = () => {
    set({ dir: s.dir === 'toX' ? 'toEn' : 'toX' });
    if (res) { setSrc(res.text); setRes(null); setAlts(null); }
  };
  const history = s.history.filter(h => h.lang === s.lang).slice(0, 12);

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: SUN }}>
        <View style={st.header}>
          <View style={st.top}>
            <Pressable onPress={() => { listener.stop(false); onConversation(); }} style={st.iconBtn} accessibilityLabel="Back to talking">
              <Ionicons name="chevron-back" size={26} color={SUN_INK} />
            </Pressable>
            <Text style={st.h1} numberOfLines={1} adjustsFontSizeToFit>{L.title}</Text>
            <Pressable onPress={() => { set({ autoSpeak: !s.autoSpeak }); if (s.autoSpeak) stopSpeaking(); }} style={[st.iconBtn, s.autoSpeak && st.iconOn]}
              accessibilityLabel={s.autoSpeak ? 'Read aloud is on' : 'Read aloud is muted'}>
              <Ionicons name={s.autoSpeak ? 'volume-high' : 'volume-mute'} size={24} color={SUN_INK} />
            </Pressable>
            <Pressable onPress={onSettings} style={st.iconBtn} accessibilityLabel="Settings">
              <Ionicons name="settings-outline" size={24} color={SUN_INK} />
            </Pressable>
          </View>
          <View style={st.pills}>
            {(Object.keys(LANGS) as LangCode[]).map(k => (
              <Pressable key={k} onPress={() => switchLang(k)} style={[st.pill, s.lang === k && { backgroundColor: SUN_INK }]}>
                <Text style={[st.pillT, s.lang === k && { color: SUN }]}>{LANGS[k].native}</Text>
              </Pressable>
            ))}
          </View>
          <View style={st.seg}>
            {Object.entries(L.dialects).map(([k, d]) => {
              const on = (s.dialects[s.lang] ?? L.defaultDialect) === k;
              return (
                <Pressable key={k} onPress={() => set({ dialects: { ...s.dialects, [s.lang]: k } })} style={[st.segB, on && st.segOn]}>
                  <Text style={st.segT}>{d.name}</Text><Text style={st.segS}>{d.sub}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </SafeAreaView>

      <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={st.dir}>
          <Text style={[st.dirT, { color: p.ink }]}>{from === 'en' ? 'English' : L.native}</Text>
          <Pressable onPress={swap} style={[st.swap, { backgroundColor: p.card, borderColor: p.line }]} accessibilityLabel="Swap languages">
            <Ionicons name="swap-horizontal" size={22} color={p.ink} />
          </Pressable>
          <Text style={[st.dirT, { color: p.ink }]}>{from === 'en' ? L.native : 'English'}</Text>
        </View>

        <View style={[st.box, { backgroundColor: p.card, borderColor: p.line }]}>
          <TextInput value={src} onChangeText={setSrc} multiline placeholder={canVoice ? 'Type, or tap the mic and talk…' : 'Type here…'}
            placeholderTextColor={p.mute} style={[st.input, { color: p.ink }]}
            returnKeyType="send" submitBehavior="blurAndSubmit" onSubmitEditing={() => run()} />
          <View style={st.row}>
            <Pressable onPress={mic} style={[st.mic, { backgroundColor: p.red }, listener.active && st.micOn]} accessibilityLabel="Speak">
              <Ionicons name={listener.active ? 'stop' : 'mic'} size={28} color="#fff" />
            </Pressable>
            <Text style={{ flex: 1, color: p.mute, fontSize: 14 }}>
              {listener.state === 'listening' ? 'Listening…' : listener.state === 'transcribing' ? 'Transcribing…' : ''}
            </Text>
            {!!src && <Pressable onPress={() => { setSrc(''); setRes(null); setAlts(null); }} style={[st.ghost, { borderColor: p.line }]}><Text style={{ color: p.ink }}>Clear</Text></Pressable>}
            <Pressable onPress={() => run()} disabled={busy} style={[st.go, { backgroundColor: p.ink }]}>
              {busy ? <ActivityIndicator color={p.bg} /> : <Text style={{ color: p.bg, fontWeight: '700', fontSize: 16 }}>Translate</Text>}
            </Pressable>
          </View>
        </View>

        {res && (
          <View style={st.out}>
            <Text style={st.outT} selectable>{res.text}</Text>
            {!!res.note && <Text style={st.outN}>{res.note}</Text>}
            <View style={[st.row, { marginTop: 12 }]}>
              <Pressable onPress={() => say(res.text, res.to, s.lang, s.dialects[s.lang], s.rate)} style={st.outB}><Ionicons name="volume-high" size={18} color={RIVER_INK} /><Text style={st.outBT}>Speak</Text></Pressable>
              <Pressable onPress={() => Clipboard.setStringAsync(res.text)} style={st.outB}><Ionicons name="copy-outline" size={18} color={RIVER_INK} /><Text style={st.outBT}>Copy</Text></Pressable>
              <Pressable onPress={showAlts} style={st.outB}><Text style={st.outBT}>Alternatives</Text></Pressable>
            </View>
          </View>
        )}
        {altBusy && <View style={{ padding: 14 }}><ActivityIndicator color={p.mute} /></View>}
        {alts?.map((a, i) => (
          <Pressable key={i} onPress={() => { setRes(r => r && { ...r, text: a.text, note: a.style + (a.meaning ? ' · ' + a.meaning : '') }); speakIfOn(a.text, res!.to); }}
            style={[st.alt, { backgroundColor: p.card, borderColor: p.line }]}>
            <Text style={{ color: p.red, fontWeight: '700', fontSize: 13 }}>{a.style}</Text>
            <Text style={{ color: p.ink, fontWeight: '600', fontSize: 18, marginTop: 2 }}>{a.text}</Text>
            {!!a.meaning && <Text style={{ color: p.mute, fontSize: 13, marginTop: 2 }}>{a.meaning}</Text>}
          </Pressable>
        ))}

        <Pressable onPress={() => { listener.stop(false); onConversation(); }} style={[st.cta, { backgroundColor: p.red }]}>
          <Ionicons name="mic" size={24} color="#fff" />
          <Text style={st.ctaT}>Back to talking</Text>
        </Pressable>

        <Text style={[st.h2, { color: p.mute }]}>Recent</Text>
        {history.length === 0 && <Text style={{ color: p.mute }}>Your translations will show up here.</Text>}
        {history.map((h, i) => (
          <Pressable key={i} style={[st.hist, { borderColor: p.line }]} onPress={() => {
            set({ dir: h.from === 'en' ? 'toX' : 'toEn' }); setSrc(h.src); setAlts(null);
            setRes({ src: h.src, from: h.from, to: h.from === 'en' ? s.lang : 'en', text: h.text, note: '' });
          }}>
            <Text style={{ color: p.ink, fontSize: 16 }}>{h.text}</Text>
            <Text style={{ color: p.mute, fontSize: 14 }}>{h.src}</Text>
          </Pressable>
        ))}
        <Text style={{ color: p.mute, fontSize: 12, marginTop: 18 }}>
          Style: {dialectOf(s.lang, s.dialects[s.lang]).name}. Translations by Claude.
        </Text>
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingBottom: 16, paddingTop: 6 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  h1: { flex: 1, fontSize: 30, fontWeight: '800', color: SUN_INK },
  iconBtn: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  iconOn: { backgroundColor: 'rgba(26,20,18,0.12)' },
  pills: { flexDirection: 'row', gap: 4, alignSelf: 'flex-start', marginTop: 10, padding: 4, borderRadius: 999, backgroundColor: 'rgba(26,20,18,0.1)' },
  pill: { paddingHorizontal: 16, height: 38, borderRadius: 999, justifyContent: 'center' },
  pillT: { fontWeight: '700', fontSize: 15, color: SUN_INK },
  seg: { flexDirection: 'row', gap: 4, marginTop: 10, padding: 4, borderRadius: 14, backgroundColor: 'rgba(26,20,18,0.1)' },
  segB: { flex: 1, minHeight: 48, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  segOn: { backgroundColor: '#fff' },
  segT: { fontWeight: '700', fontSize: 15, color: SUN_INK },
  segS: { fontSize: 12, color: SUN_INK, opacity: 0.7 },
  dir: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  dirT: { flex: 1, textAlign: 'center', fontWeight: '700', fontSize: 16 },
  swap: { width: 48, height: 44, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  box: { borderWidth: 1, borderRadius: 18, padding: 12 },
  input: { minHeight: 100, fontSize: 19, lineHeight: 26, textAlignVertical: 'top' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  mic: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  micOn: { transform: [{ scale: 1.08 }] },
  ghost: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, height: 44, justifyContent: 'center' },
  go: { borderRadius: 26, paddingHorizontal: 22, height: 52, justifyContent: 'center', minWidth: 120, alignItems: 'center' },
  out: { marginTop: 14, borderRadius: 18, padding: 16, backgroundColor: RIVER },
  outT: { color: RIVER_INK, fontSize: 26, lineHeight: 34, fontWeight: '700' },
  outN: { color: RIVER_INK, opacity: 0.8, fontSize: 14, marginTop: 6 },
  outB: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', borderRadius: 12, paddingHorizontal: 12, height: 44 },
  outBT: { color: RIVER_INK, fontWeight: '600', fontSize: 15 },
  alt: { borderWidth: 1, borderRadius: 14, padding: 12, marginTop: 8 },
  cta: { marginTop: 18, height: 64, borderRadius: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  ctaT: { color: '#fff', fontWeight: '800', fontSize: 18 },
  h2: { fontWeight: '700', fontSize: 15, marginTop: 24, marginBottom: 8 },
  hist: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10 },
});
