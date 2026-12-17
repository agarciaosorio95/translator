import { Ionicons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import type { ScrollViewInstance } from 'react-native';
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alt, alternatives, translate } from '../lib/claude';
import { Code, dialectOf, LANGS } from '../lib/langs';
import { claudeCtx, sttKeys, useSettings } from '../lib/settings';
import { say, stopSpeaking } from '../lib/speech';
import { sttEngine } from '../lib/stt';
import { useListener } from '../lib/useListener';
import { BAR, RIVER, RIVER_INK, SUN, SUN_INK, usePalette } from '../theme';

/** who: 'me' speaks English, 'them' speaks the other language. x = their language, en = English. */
type Msg = { id: number; who: 'me' | 'them'; orig: string; x?: string; en?: string; failed?: boolean };
type Props = { onExit: () => void; onSettings: () => void };

let nextId = 1;

export default function ConversationScreen({ onExit, onSettings }: Props) {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const { s, set } = useSettings();
  const p = usePalette();
  const L = LANGS[s.lang];
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [flip, setFlip] = useState(false);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState('');
  const [sheet, setSheet] = useState<{ msg: Msg; alts: Alt[] | null } | null>(null);
  const listener = useListener();
  const live = useRef(false);
  const topRef = useRef<ScrollViewInstance>(null), botRef = useRef<ScrollViewInstance>(null);
  const canVoice = !!sttEngine(sttKeys(s));
  const sRef = useRef(s); sRef.current = s;

  useEffect(() => () => { listener.stop(false); stopSpeaking(); }, []);

  const fail = (e: any) => {
    if (e?.name === 'AbortError') return;
    Alert.alert('Something went wrong', e?.message ?? 'Try again.', e?.code === 'nokey'
      ? [{ text: 'Later' }, { text: 'Open Settings', onPress: onSettings }] : undefined);
  };
  const update = (id: number, p: Partial<Msg>) => setMsgs(ms => ms.map(m => (m.id === id ? { ...m, ...p } : m)));

  /** Read a translation aloud without the microphone hearing it. */
  async function speakNew(text: string, code: Code) {
    const cur = sRef.current;
    if (!cur.autoSpeak || !text) return;
    const wasOn = listener.isActive();
    if (wasOn) await listener.setMuted(true);
    await say(text, code, cur.lang, cur.dialects[cur.lang], cur.rate);
    if (wasOn && listener.isActive()) await listener.setMuted(false);
  }

  async function add(text: string, guess: 'me' | 'them') {
    text = text.trim();
    if (!text) return;
    const cur = sRef.current, x = cur.lang;
    const id = nextId++;
    setMsgs(ms => [...ms, { id, who: guess, orig: text }]);
    try {
      const r = await translate(claudeCtx(cur), text, guess === 'me' ? 'en' : x);
      if (r.from === 'en') { update(id, { who: 'me', x: r.text }); speakNew(r.text, x); }
      else { update(id, { who: 'them', en: r.text }); speakNew(r.text, 'en'); }
    } catch (e) { update(id, { failed: true }); fail(e); }
  }

  const noVoice = () => fail({ message: 'Add an OpenAI key in Settings to talk. You can still type with the keyboard button.', code: 'nokey' });
  const press = useRef({ t: 0, armed: false });
  const [holding, setHolding] = useState<'me' | 'them' | null>(null);
  const [themHint, setThemHint] = useState(false);

  /** Press and hold to talk: records only while the button is held, sends on release. */
  function pressIn(who: 'me' | 'them') {
    Keyboard.dismiss(); setTyping(false);
    press.current = { t: Date.now(), armed: false };
    if (!canVoice || live.current) return; // a tap while hands-free is on stops it (see pressOut)
    stopSpeaking();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    press.current.armed = true;
    setHolding(who);
    listener.start({
      continuous: false, manual: true, expect: who === 'them' ? s.lang : 'auto', lang: s.lang, keys: sttKeys(s),
      onHeard: h => add(h.text, who === 'them' || h.lang === sRef.current.lang ? 'them' : 'me'),
      onError: fail,
    });
  }
  function pressOut(who: 'me' | 'them') {
    const held = Date.now() - press.current.t;
    setHolding(null);
    if (!canVoice) { noVoice(); return; }
    if (live.current) { live.current = false; listener.stop(true); return; }
    if (!press.current.armed) return;
    if (held < 450) { // a quick tap, not a hold
      listener.stop(false);
      if (who === 'me') handsFree();
      else { setThemHint(true); setTimeout(() => setThemHint(false), 2500); }
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    listener.stop(true);
  }

  /** Tap: hands-free mode, keeps listening and cuts at pauses (best in quiet places). */
  function handsFree() {
    if (!canVoice) { noVoice(); return; }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    live.current = true;
    listener.start({
      continuous: true, expect: 'auto', lang: s.lang, keys: sttKeys(s),
      onHeard: h => add(h.text, h.lang === sRef.current.lang ? 'them' : 'me'),
      onError: e => { fail(e); if ((e as any)?.code === 'nokey') { live.current = false; listener.stop(false); } },
    });
  }

  function send() {
    const t = draft; setDraft(''); setTyping(false); Keyboard.dismiss();
    add(t, 'me'); // Claude detects the language and moves it to the right side
  }

  async function openAlts() {
    const m = [...msgs].reverse().find(m => m.who === 'me' && m.x);
    if (!m) { Alert.alert('Say something first', 'Alternatives are for your most recent line.'); return; }
    setSheet({ msg: m, alts: null });
    try { setSheet({ msg: m, alts: await alternatives(claudeCtx(s), m.orig, 'en', m.x ?? '') }); }
    catch (e) { setSheet(null); fail(e); }
  }

  const last = msgs.slice(-14);
  const listening = listener.state !== 'idle';
  const status = holding === 'me' ? 'Recording… let go when you’re done'
    : holding === 'them' ? 'They’re talking…'
    : listener.state === 'listening' ? 'Hands-free: listening to both of you. Tap Talk to stop.'
    : listener.state === 'transcribing' ? 'Transcribing…' : '';
  const statusThem = holding === 'them' ? L.holding : themHint ? L.hold
    : listener.state === 'listening' && !holding ? L.listening : listener.state === 'transcribing' ? '…' : '';

  return (
    <View style={{ flex: 1, backgroundColor: BAR }}>
      {/* Their half: upside down so the person across can read it */}
      {/* rotated 180°, the status-bar gap sits at this view's bottom edge */}
      <View style={[st.half, { backgroundColor: SUN }, flip ? { paddingTop: insets.top } : [st.ud, { paddingBottom: insets.top }]]}>
        <View style={{ flex: 1 }}>
          <ScrollView ref={topRef} style={{ flex: 1 }} contentContainerStyle={st.feed} onContentSizeChange={() => topRef.current?.scrollToEnd({ animated: true })}>
            {last.length === 0 && <Text style={[st.msg, st.lastMsg, { color: SUN_INK }]}>{L.welcome}</Text>}
            {last.map((m, i) => {
              const text = m.who === 'me' ? (m.x ?? (m.failed ? '⚠︎' : '…')) : m.orig;
              return <Text key={m.id} style={[st.msg, { color: SUN_INK }, m.who === 'them' && st.mine, i === last.length - 1 && st.lastMsg, m.who === 'me' && !m.x && st.pend]}>{text}</Text>;
            })}
          </ScrollView>
          <View style={st.themCtl}>
            {canVoice && (
              <Pressable onPressIn={() => pressIn('them')} onPressOut={() => pressOut('them')} accessibilityLabel={L.hold}
                style={[st.themMic, holding === 'them' && st.talkOn]}>
                <Ionicons name="mic" size={30} color={SUN} />
              </Pressable>
            )}
            <Text style={[st.status, { color: SUN_INK, flex: 1 }]} numberOfLines={2}>{statusThem || (canVoice ? L.hold : '')}</Text>
            <Pressable onPress={() => { const m = [...msgs].reverse().find(m => m.who === 'me' && m.x); if (m) say(m.x!, s.lang, s.lang, s.dialects[s.lang], s.rate); }}
              style={st.iconBtn} accessibilityLabel="Read aloud"><Ionicons name="volume-high" size={26} color={SUN_INK} /></Pressable>
          </View>
        </View>
      </View>

      {/* Middle bar */}
      <View style={st.bar}>
        <Pressable onPress={() => { live.current = false; listener.stop(false); stopSpeaking(); onExit(); }} style={st.barB} accessibilityLabel="Exit face to face">
          <Ionicons name="close" size={24} color="#F1ECE4" />
        </Pressable>
        <Pressable onPress={() => setFlip(f => !f)} style={[st.barB, flip && st.barOn]}>
          <Ionicons name="swap-vertical" size={20} color="#F1ECE4" /><Text style={st.barT}>Flip</Text>
        </Pressable>
        <Pressable onPress={() => { set({ autoSpeak: !s.autoSpeak }); if (s.autoSpeak) stopSpeaking(); }} style={[st.barB, s.autoSpeak && st.barOn]}>
          <Ionicons name={s.autoSpeak ? 'volume-high' : 'volume-mute'} size={20} color="#F1ECE4" /><Text style={st.barT}>{s.autoSpeak ? 'On' : 'Muted'}</Text>
        </Pressable>
        <Pressable onPress={openAlts} style={st.barB}><Text style={st.barT}>Alternatives</Text></Pressable>
      </View>

      {/* My half */}
      <KeyboardAvoidingView behavior="padding" style={[st.half, { backgroundColor: RIVER }]}>
        <SafeAreaView edges={['bottom']} style={{ flex: 1 }}>
          <ScrollView ref={botRef} style={{ flex: 1 }} contentContainerStyle={st.feed} onContentSizeChange={() => botRef.current?.scrollToEnd({ animated: true })}>
            {last.length === 0 && (
              <Text style={[st.msg, st.lastMsg, { color: RIVER_INK }]}>
                {canVoice ? 'Hold Talk while you speak and let go when you’re done. They hold the button on their side.' : 'Add an OpenAI key in Settings to talk, or tap the keyboard to type.'}
              </Text>
            )}
            {last.map((m, i) => {
              const isMe = m.who === 'me';
              const main = isMe ? m.orig : (m.en ?? (m.failed ? '⚠︎ couldn’t translate' : '…'));
              const sub = isMe ? m.x : m.orig;
              return (
                <View key={m.id} style={[isMe && st.mineV, { maxWidth: '92%' }]}>
                  <Text style={[st.msg, { color: RIVER_INK }, isMe && st.mine, i === last.length - 1 && st.lastMsg, !isMe && !m.en && st.pend]}>{main}</Text>
                  {!!sub && <Text style={[st.sub, isMe && st.mine]}>{sub}</Text>}
                </View>
              );
            })}
          </ScrollView>
          <Text style={[st.status, { color: RIVER_INK, paddingHorizontal: 16 }]} numberOfLines={1}>{status}</Text>
          {typing && (
            <View style={st.typeRow}>
              <TextInput value={draft} onChangeText={setDraft} autoFocus placeholder={`Type in English or ${L.name}…`} placeholderTextColor="rgba(244,241,234,0.6)"
                style={st.typeIn} returnKeyType="send" submitBehavior="blurAndSubmit" onSubmitEditing={send} />
              <Pressable onPress={send} style={st.iconBtn} accessibilityLabel="Send"><Ionicons name="send" size={22} color={RIVER_INK} /></Pressable>
            </View>
          )}
          <View style={st.meCtl}>
            <Pressable onPress={() => { setTyping(t => !t); if (typing) Keyboard.dismiss(); }} style={st.iconBtn} accessibilityLabel="Type instead">
              <Ionicons name="keypad-outline" size={26} color={RIVER_INK} />
            </Pressable>
            <View style={{ alignItems: 'center' }}>
              <Pressable onPressIn={() => pressIn('me')} onPressOut={() => pressOut('me')}
                style={[st.talk, { backgroundColor: p.red }, (holding === 'me' || live.current) && st.talkOn, holding === 'me' && { transform: [{ scale: 1.1 }] }]}
                accessibilityLabel="Hold to talk, or tap for hands-free" accessibilityHint="Hold while you speak and let go when you are done">
                <Ionicons name={live.current && listening ? 'stop' : 'mic'} size={36} color="#fff" />
              </Pressable>
              <Text style={st.talkL}>{holding === 'me' ? 'Let go to send' : live.current && listening ? 'Hands-free on' : 'Hold to talk'}</Text>
              {!holding && !live.current && <Text style={st.talkS}>tap for hands-free</Text>}
            </View>
            <Pressable onPress={() => { const m = [...msgs].reverse().find(m => m.who === 'them' && m.en); if (m) say(m.en!, 'en', s.lang, s.dialects[s.lang], s.rate); }}
              style={st.iconBtn} accessibilityLabel="Read the last English line aloud"><Ionicons name="volume-high" size={26} color={RIVER_INK} /></Pressable>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>

      {sheet && (
        <View style={[st.sheet, { backgroundColor: p.bg }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: p.ink }}>Other ways to say it</Text>
            <Pressable onPress={() => setSheet(null)} style={[st.closeB, { borderColor: p.line }]}><Text style={{ color: p.ink, fontWeight: '600' }}>Close</Text></Pressable>
          </View>
          <Text style={{ color: p.mute, marginVertical: 6 }}>“{sheet.msg.orig}”</Text>
          <ScrollView style={{ maxHeight: 360 }}>
            {!sheet.alts && <ActivityIndicator style={{ padding: 20 }} color={p.mute} />}
            {sheet.alts?.map((a, i) => (
              <Pressable key={i} onPress={() => { update(sheet.msg.id, { x: a.text }); setSheet(null); speakNew(a.text, s.lang); }}
                style={{ borderWidth: 1, borderColor: p.line, backgroundColor: p.card, borderRadius: 14, padding: 12, marginBottom: 8 }}>
                <Text style={{ color: p.red, fontWeight: '700', fontSize: 13 }}>{a.style}</Text>
                <Text style={{ color: p.ink, fontWeight: '600', fontSize: 18 }}>{a.text}</Text>
                {!!a.meaning && <Text style={{ color: p.mute, fontSize: 13 }}>{a.meaning}</Text>}
              </Pressable>
            ))}
          </ScrollView>
          <Text style={{ color: p.mute, fontSize: 12, marginTop: 4 }}>Style: {dialectOf(s.lang, s.dialects[s.lang]).name}</Text>
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  half: { flex: 1 },
  ud: { transform: [{ rotate: '180deg' }] },
  feed: { flexGrow: 1, justifyContent: 'flex-end', padding: 16, gap: 10 },
  msg: { fontSize: 17, lineHeight: 23, opacity: 0.62 },
  lastMsg: { fontSize: 30, lineHeight: 37, fontWeight: '700', opacity: 1 },
  mine: { textAlign: 'right' },
  mineV: { alignSelf: 'flex-end' },
  pend: { opacity: 0.5, fontStyle: 'italic' },
  sub: { color: RIVER_INK, opacity: 0.7, fontSize: 13, marginTop: 2 },
  status: { fontSize: 15, fontStyle: 'italic', opacity: 0.85, minHeight: 20 },
  themCtl: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
  iconBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingVertical: 6, backgroundColor: BAR },
  barB: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 44, borderRadius: 12 },
  barOn: { backgroundColor: 'rgba(255,255,255,0.16)' },
  barT: { color: '#F1ECE4', fontWeight: '700', fontSize: 14 },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, marginTop: 6 },
  typeIn: { flex: 1, height: 48, borderRadius: 24, paddingHorizontal: 16, fontSize: 16, color: RIVER_INK, backgroundColor: 'rgba(255,255,255,0.16)' },
  meCtl: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 6, paddingBottom: 8 },
  talk: { width: 78, height: 78, borderRadius: 39, alignItems: 'center', justifyContent: 'center' },
  talkOn: { borderWidth: 4, borderColor: 'rgba(255,255,255,0.7)' },
  talkL: { color: RIVER_INK, fontWeight: '700', fontSize: 14, marginTop: 4 },
  talkS: { color: RIVER_INK, opacity: 0.7, fontSize: 12 },
  themMic: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: SUN_INK },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: 36, borderTopLeftRadius: 20, borderTopRightRadius: 20, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 20, elevation: 12 },
  closeB: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, height: 44, justifyContent: 'center' },
});
