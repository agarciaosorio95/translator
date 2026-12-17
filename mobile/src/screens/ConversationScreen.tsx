// The talk screen: black, one blue mic. Hold to speak, let go, and the translation appears like song lyrics.
// After each turn the whole screen turns to face the person who should answer (can be switched off).

import { Ionicons } from '@expo/vector-icons';
import { AudioPlayer, useAudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Animated, Easing, LayoutAnimation, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alt, alternatives, translate } from '../lib/claude';
import { Code, EN_UI, LANGS, LangCode } from '../lib/langs';
import { claudeCtx, sttKeys, useSettings } from '../lib/settings';
import { say, stopSpeaking } from '../lib/speech';
import { Heard, sttEngine } from '../lib/stt';
import { useListener } from '../lib/useListener';

export const BLUE = '#3D8BFF';
const BLUE_HI = '#6AA8FF';
const DIM = 'rgba(255,255,255,0.5)';

type Who = 'me' | 'them';
/** orig: what was said; tr: its translation. 'me' speaks English. */
type Line = { id: number; who: Who; orig: string; tr: string };
type Props = { onType: () => void; onSettings: () => void };

const TAP_MS = 350; // shorter than this is a tap, not a hold
let nextId = 1;

export default function ConversationScreen({ onType, onSettings }: Props) {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const { s, set } = useSettings();
  const sRef = useRef(s); sRef.current = s;
  const listener = useListener();
  const startSound = useAudioPlayer(require('../../assets/sounds/start.wav'));
  const stopSound = useAudioPlayer(require('../../assets/sounds/stop.wav'));

  const [lines, setLines] = useState<Line[]>([]);
  const [phase, setPhase] = useState<'mid' | 'turn'>('mid'); // mic in the middle, or at the reader's bottom
  const [viewer, setViewer] = useState<Who>('me');           // who the screen faces
  const [mode, setMode] = useState<'idle' | 'hold' | 'busy'>('idle');
  const [heard, setHeard] = useState('');                    // transcript shown while translating
  const [toast, setToast] = useState('');
  const [sheet, setSheet] = useState<{ line: Line; alts: Alt[] | null } | null>(null);

  const attempt = useRef(0);            // bumped by Cancel so late results are ignored
  const translating = useRef(false);
  const abort = useRef<AbortController | null>(null);
  const downAt = useRef(0);

  const ui = (w: Who) => (w === 'me' ? EN_UI : LANGS[s.lang].ui);
  const canVoice = !!sttEngine(sttKeys(s));

  // ---------- animation ----------
  const flipped = s.rotate && viewer === 'them';
  const rot = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(rot, { toValue: flipped ? 1 : 0, duration: 750, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start();
  }, [flipped, rot]);
  const spin = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = mode === 'busy'
      ? Animated.loop(Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }))
      : mode === 'hold'
        ? Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1200, easing: Easing.out(Easing.quad), useNativeDriver: true }))
        : null;
    spin.setValue(0); pulse.setValue(0);
    a?.start();
    return () => a?.stop();
  }, [mode, spin, pulse]);
  const fadeIn = useRef(new Animated.Value(1)).current;
  // Fade the newest line in once it is on screen (starting earlier gets stopped when the old line's wrapper unmounts).
  const lastId = lines[lines.length - 1]?.id;
  useEffect(() => {
    if (lastId === undefined) return;
    fadeIn.setValue(0);
    Animated.timing(fadeIn, { toValue: 1, duration: 500, delay: 250, useNativeDriver: true }).start();
  }, [lastId, fadeIn]);

  useEffect(() => () => { listener.stop(false); stopSpeaking(); abort.current?.abort(); }, []);

  // A transcription that came back empty (or too short) never calls onHeard: go back to waiting.
  useEffect(() => {
    if (mode === 'busy' && listener.state === 'idle' && !translating.current) {
      setMode('idle'); setHeard(''); flash(ui(viewer).missed);
    }
  }, [listener.state, mode]);

  function flash(m: string) { setToast(m); setTimeout(() => setToast(t => (t === m ? '' : t)), 2400); }
  function chime(p: AudioPlayer) { try { p.seekTo(0).catch(() => {}); p.play(); } catch {} }
  function fail(e: any) {
    if (e?.name === 'AbortError') return;
    Alert.alert('Something went wrong', e?.message ?? 'Try again.', e?.code === 'nokey'
      ? [{ text: 'Later' }, { text: 'Open Settings', onPress: onSettings }] : undefined);
  }
  const move = () => LayoutAnimation.configureNext(LayoutAnimation.create(450, 'easeInEaseOut', 'opacity'));

  // ---------- press and hold ----------
  function pressIn() {
    if (mode !== 'idle') return;
    if (!canVoice) {
      fail({ message: 'Add an OpenAI or ElevenLabs key in Settings to talk. You can still type with the keyboard button.', code: 'nokey' });
      return;
    }
    stopSpeaking();
    downAt.current = Date.now();
    const my = ++attempt.current;
    chime(startSound);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setMode('hold');
    // On a turn, the person the screen faces is expected to answer, which helps the transcriber.
    const expect: Code | 'auto' = phase === 'turn' ? (viewer === 'me' ? 'en' : s.lang) : 'auto';
    listener.start({
      continuous: false, manual: true, expect, lang: s.lang, keys: sttKeys(s),
      onHeard: h => { if (my === attempt.current) handle(h, my); },
      onError: e => { if (my !== attempt.current) return; setMode('idle'); fail(e); },
    });
  }

  function pressOut() {
    if (mode !== 'hold') return;
    if (Date.now() - downAt.current < TAP_MS) {
      attempt.current++;
      listener.stop(false);
      setMode('idle');
      flash(phase === 'mid' ? `${EN_UI.hold} · ${LANGS[s.lang].ui.hold}` : ui(viewer).hold);
      return;
    }
    chime(stopSound);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    translating.current = false;
    setHeard('');
    setMode('busy');
    listener.stop(true);
  }

  async function handle(h: Heard, my: number) {
    translating.current = true;
    setHeard(h.text);
    const cur = sRef.current, x = cur.lang;
    const guess: Who = h.lang === x ? 'them' : h.lang === 'en' ? 'me' : phase === 'turn' ? viewer : 'me';
    abort.current = new AbortController();
    try {
      const r = await translate(claudeCtx(cur), h.text, guess === 'me' ? 'en' : x, abort.current.signal);
      if (my !== attempt.current) return;
      const who: Who = r.from === 'en' ? 'me' : 'them';
      move();
      setLines(ls => [...ls, { id: nextId++, who, orig: h.text, tr: r.text }].slice(-30));
      setViewer(who === 'me' ? 'them' : 'me'); // face the listener
      setPhase('turn');
      setMode('idle');
      setHeard('');
      if (cur.autoSpeak) say(r.text, who === 'me' ? x : 'en', x, cur.dialects[x], cur.rate);
    } catch (e) {
      if (my !== attempt.current) return;
      setMode('idle'); setHeard('');
      fail(e);
    } finally { translating.current = false; }
  }

  /** Throw away this attempt and put the mic back in the middle for either person. */
  function cancel() {
    attempt.current++;
    abort.current?.abort();
    listener.stop(false);
    translating.current = false;
    move();
    setMode('idle'); setHeard(''); setPhase('mid');
  }

  function startOver() {
    cancel(); stopSpeaking();
    setLines([]); setViewer('me');
  }

  function switchLang() {
    const lang: LangCode = s.lang === 'vi' ? 'es' : 'vi';
    startOver(); set({ lang });
    flash(`English ⇄ ${LANGS[lang].native}`);
  }

  async function openAlts(line: Line) {
    setSheet({ line, alts: null });
    try { setSheet({ line, alts: await alternatives(claudeCtx(s), line.orig, 'en', line.tr) }); }
    catch (e) { setSheet(null); fail(e); }
  }

  // ---------- render ----------
  const t = ui(viewer);
  const mid = phase === 'mid';
  const label = mode === 'hold'
    ? (mid ? [`${EN_UI.listen} · ${LANGS[s.lang].ui.listen}`, EN_UI.let] : [t.listen, t.let])
    : mode === 'busy' ? [mid ? EN_UI.working : t.working, '']
    : mid ? [EN_UI.hold, LANGS[s.lang].ui.hold] : [t.turn, t.hold];
  const shown = lines.slice(-6);
  // the rotated stage's top edge is the phone's bottom edge, so swap the safe-area padding
  const padTop = flipped ? insets.bottom : insets.top, padBottom = flipped ? insets.top : insets.bottom;

  return (
    <View style={st.root}>
      <Animated.View style={[st.stage, { paddingTop: padTop, paddingBottom: padBottom },
        { transform: [{ rotate: rot.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }]}>
        <View style={st.top}>
          {lines.length > 0 && <Icon name="refresh" label="Start over" onPress={startOver} />}
          <Icon name="keypad-outline" label="Type instead" onPress={() => { cancel(); onType(); }} />
          <View style={{ flex: 1 }} />
          <Pressable onPress={switchLang} style={st.langB} accessibilityLabel="Change language">
            <Text style={st.langT}>EN ⇄ {s.lang.toUpperCase()}</Text>
          </Pressable>
          <Icon name="sync" label={s.rotate ? 'Screen turns to face each speaker' : 'Screen rotation off'} on={s.rotate}
            onPress={() => { set({ rotate: !s.rotate }); flash(s.rotate ? 'Rotation off' : 'Screen turns to face each speaker'); }} />
          <Icon name={s.autoSpeak ? 'volume-high' : 'volume-mute'} label={s.autoSpeak ? 'Read aloud on' : 'Read aloud muted'} on={s.autoSpeak}
            onPress={() => { set({ autoSpeak: !s.autoSpeak }); if (s.autoSpeak) stopSpeaking(); flash(s.autoSpeak ? 'Muted: text only' : 'Translations read aloud'); }} />
          <Icon name="settings-outline" label="Settings" onPress={onSettings} />
        </View>

        {/* lyrics */}
        <View style={[st.lyrics, mid && { paddingBottom: 80 }]} accessibilityLiveRegion="polite">
          {shown.map((l, i) => {
            const last = i === shown.length - 1;
            const mine = l.who === viewer;
            const big = mine ? l.orig : l.tr, small = mine ? l.tr : l.orig;
            const body = (
              <View key={l.id} style={[st.line, !last && { opacity: mode === 'idle' ? 0.35 : 0.2 }]}>
                <Text style={st.who}>{mine ? t.you : t.them}</Text>
                <Text style={[st.big, !last && st.bigOld]}>{big}</Text>
                <Text style={st.small}>{small}</Text>
                {last && l.who === 'me' && mode === 'idle' && (
                  <Pressable onPress={() => openAlts(l)} style={st.altB} accessibilityLabel="Other ways to say it">
                    <Text style={st.altT}>Other ways to say it</Text>
                  </Pressable>
                )}
              </View>
            );
            return last
              ? <Animated.View key={l.id} style={{ opacity: fadeIn, transform: [{ translateY: fadeIn.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>{body}</Animated.View>
              : body;
          })}
          {mode !== 'idle' && (
            <View style={st.line}><Text style={st.heard}>{heard || (mode === 'hold' ? '' : '…')}</Text></View>
          )}
        </View>

        {/* mic dock: centered at the start or after Cancel, at the reader's bottom during turns */}
        <View style={[st.dock, mid && st.dockMid]}>
          <View style={st.micWrap}>
            {mode === 'hold' && (
              <Animated.View pointerEvents="none" style={[st.ring, {
                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
                transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.3] }) }],
              }]} />
            )}
            {mode === 'busy' && (
              <Animated.View pointerEvents="none" style={[st.spinner, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]} />
            )}
            <Pressable onPressIn={pressIn} onPressOut={pressOut} disabled={mode === 'busy'}
              accessibilityLabel={label[0]} accessibilityHint="Hold while you speak and let go when you are done"
              style={[st.mic, mid && mode === 'idle' && st.micGlow, mode === 'hold' && st.micHold, mode === 'busy' && st.micBusy]}>
              <Ionicons name="mic" size={42} color={mode === 'busy' ? BLUE : '#000'} />
            </Pressable>
          </View>
          {mode === 'busy' ? (
            <Pressable onPress={cancel} style={st.cancel} accessibilityLabel="Cancel">
              <Ionicons name="close" size={20} color="#fff" />
              <Text style={st.cancelT}>{mid ? `${EN_UI.cancel} · ${LANGS[s.lang].ui.cancel}` : t.cancel}</Text>
            </Pressable>
          ) : (
            <View style={{ alignItems: 'center', minHeight: 44 }}>
              <Text style={st.labelB}>{label[0]}</Text>
              {!!label[1] && <Text style={st.labelS}>{label[1]}</Text>}
            </View>
          )}
        </View>

        {!!toast && <View style={[st.toast, { top: padTop + 60 }]} pointerEvents="none"><Text style={st.toastT}>{toast}</Text></View>}
      </Animated.View>

      {sheet && (
        <View style={[st.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: '#fff' }}>Other ways to say it</Text>
            <Pressable onPress={() => setSheet(null)} style={st.closeB}><Text style={{ color: '#fff', fontWeight: '600' }}>Close</Text></Pressable>
          </View>
          <Text style={{ color: DIM, marginVertical: 6 }}>“{sheet.line.orig}”</Text>
          <ScrollView style={{ maxHeight: 380 }}>
            {!sheet.alts && <ActivityIndicator style={{ padding: 20 }} color={BLUE} />}
            {sheet.alts?.map((a, i) => (
              <Pressable key={i} style={st.alt} onPress={() => {
                const id = sheet.line.id;
                setLines(ls => ls.map(l => (l.id === id ? { ...l, tr: a.text } : l)));
                setSheet(null);
                if (s.autoSpeak) say(a.text, s.lang, s.lang, s.dialects[s.lang], s.rate);
              }}>
                <Text style={{ color: BLUE, fontWeight: '700', fontSize: 13 }}>{a.style}</Text>
                <Text style={{ color: '#fff', fontWeight: '600', fontSize: 19 }}>{a.text}</Text>
                {!!a.meaning && <Text style={{ color: DIM, fontSize: 13 }}>{a.meaning}</Text>}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

function Icon({ name, label, onPress, on }: { name: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; on?: boolean }) {
  return (
    <Pressable onPress={onPress} style={st.icon} accessibilityLabel={label} accessibilityState={on === undefined ? undefined : { selected: on }}>
      <Ionicons name={name} size={22} color={on ? BLUE : DIM} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  stage: { flex: 1, backgroundColor: '#000' },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingTop: 4, zIndex: 2 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  langB: { height: 44, paddingHorizontal: 8, justifyContent: 'center' },
  langT: { color: DIM, fontWeight: '600', fontSize: 14 },
  lyrics: { flex: 1, justifyContent: 'flex-end', overflow: 'hidden', paddingHorizontal: 24, gap: 26, paddingBottom: 16 },
  line: { alignItems: 'center' },
  who: { color: BLUE, fontSize: 12, fontWeight: '600', marginBottom: 4 },
  big: { color: '#fff', fontSize: 32, lineHeight: 38, fontWeight: '700', textAlign: 'center' },
  bigOld: { fontSize: 21, lineHeight: 27 },
  small: { color: DIM, fontSize: 16, lineHeight: 22, textAlign: 'center', marginTop: 8 },
  heard: { color: '#fff', fontSize: 20, lineHeight: 27, textAlign: 'center' },
  altB: { marginTop: 10, paddingHorizontal: 14, height: 36, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', justifyContent: 'center' },
  altT: { color: DIM, fontSize: 13, fontWeight: '600' },
  dock: { alignItems: 'center', gap: 12, paddingTop: 8, paddingBottom: 14 },
  dockMid: { flex: 1, justifyContent: 'flex-start', marginTop: -60 },
  micWrap: { width: 130, height: 130, alignItems: 'center', justifyContent: 'center' },
  mic: { width: 96, height: 96, borderRadius: 48, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center' },
  micGlow: { shadowColor: BLUE, shadowOpacity: 0.6, shadowRadius: 24, shadowOffset: { width: 0, height: 0 } },
  micHold: { backgroundColor: BLUE_HI, transform: [{ scale: 1.12 }] },
  micBusy: { backgroundColor: '#0C1A33' },
  ring: { position: 'absolute', width: 124, height: 124, borderRadius: 62, borderWidth: 2, borderColor: BLUE },
  spinner: { position: 'absolute', width: 116, height: 116, borderRadius: 58, borderWidth: 3, borderColor: 'transparent', borderTopColor: BLUE, borderRightColor: BLUE },
  labelB: { color: '#fff', fontSize: 15, fontWeight: '600', textAlign: 'center' },
  labelS: { color: DIM, fontSize: 15, textAlign: 'center' },
  cancel: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 18, borderRadius: 22, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.2)' },
  cancelT: { color: '#fff', fontSize: 15, fontWeight: '600' },
  toast: { position: 'absolute', alignSelf: 'center', backgroundColor: BLUE, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  toastT: { color: '#000', fontWeight: '700', fontSize: 14 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: '#14171C', borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  closeB: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', borderRadius: 12, paddingHorizontal: 16, height: 44, justifyContent: 'center' },
  alt: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', backgroundColor: '#1C2027', borderRadius: 14, padding: 12, marginBottom: 8 },
});
