import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Who, WHO_LABELS } from '../lib/langs';
import { useSettings } from '../lib/settings';
import { Palette, usePalette } from '../theme';

type Props = { visible: boolean; onClose: () => void };

function Choice<T extends string | number>({ items, value, onPick, p }: { items: [T, string][]; value: T; onPick: (v: T) => void; p: Palette }) {
  return (
    <View style={{ gap: 6 }}>
      {items.map(([v, label]) => (
        <Pressable key={String(v)} onPress={() => onPick(v)} accessibilityRole="radio" accessibilityState={{ selected: v === value }}
          style={[st.choice, { borderColor: v === value ? p.red : p.line, backgroundColor: p.card }]}>
          <Text style={{ color: p.ink, fontSize: 16, fontWeight: v === value ? '700' : '400' }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export default function SettingsSheet({ visible, onClose }: Props) {
  const { s, set } = useSettings();
  const p = usePalette();
  const [keys, setKeys] = useState({ a: '', o: '', e: '' });
  useEffect(() => { if (visible) setKeys({ a: s.anthropicKey, o: s.openaiKey, e: s.elevenKey }); }, [visible]);

  const done = () => {
    set({ anthropicKey: keys.a.trim(), openaiKey: keys.o.trim(), elevenKey: keys.e.trim() });
    onClose();
  };
  const keyField = (label: string, k: 'a' | 'o' | 'e', ph: string) => (
    <>
      <Text style={[st.label, { color: p.ink }]}>{label}</Text>
      <TextInput value={keys[k]} onChangeText={v => setKeys({ ...keys, [k]: v })} placeholder={ph} placeholderTextColor={p.mute}
        secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="none"
        style={[st.input, { color: p.ink, borderColor: p.line, backgroundColor: p.card }]} />
    </>
  );

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={done}>
      <SafeAreaView style={{ flex: 1, backgroundColor: p.bg }} edges={['bottom']}>
        <View style={[st.head, { borderColor: p.line }]}>
          <Text style={[st.title, { color: p.ink }]}>Settings</Text>
          <Pressable onPress={done} style={[st.done, { backgroundColor: p.ink }]}><Text style={{ color: p.bg, fontWeight: '700', fontSize: 16 }}>Done</Text></Pressable>
        </View>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
            <Text style={[st.label, { color: p.ink }]}>Who you're talking to</Text>
            <Choice<Who> items={WHO_LABELS} value={s.who} onPick={who => set({ who })} p={p} />

            <Text style={[st.label, { color: p.ink }]}>Speaking speed</Text>
            <Choice<number> items={[[0.8, 'Slow'], [1, 'Normal'], [1.15, 'Fast']]} value={s.rate} onPick={rate => set({ rate })} p={p} />

            <Text style={[st.label, { color: p.ink }]}>Voice transcription</Text>
            <Choice<typeof s.stt> items={[['auto', 'Automatic (whichever key is set)'], ['openai', 'OpenAI gpt-transcribe'], ['eleven', 'ElevenLabs Scribe']]}
              value={s.stt} onPick={stt => set({ stt })} p={p} />

            {keyField('Anthropic API key (translation)', 'a', 'sk-ant-…')}
            {keyField('OpenAI API key (voice)', 'o', 'sk-…')}
            {keyField('ElevenLabs API key (voice, optional)', 'e', 'Optional')}
            <Text style={{ color: p.mute, fontSize: 13, marginTop: 10, lineHeight: 18 }}>
              Keys are stored in this iPhone's Keychain and are only sent to their own company's API.
            </Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 24, fontWeight: '700', flex: 1 },
  done: { paddingHorizontal: 20, height: 44, borderRadius: 22, justifyContent: 'center' },
  label: { fontSize: 14, fontWeight: '700', marginTop: 22, marginBottom: 8 },
  choice: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, minHeight: 48, justifyContent: 'center' },
  input: { borderWidth: 1, borderRadius: 12, height: 48, paddingHorizontal: 14, fontSize: 16 },
});
