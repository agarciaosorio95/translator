// App settings. API keys go in the iPhone Keychain (SecureStore); everything else in AsyncStorage.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Code, LangCode, LANGS, Who } from './langs';
import { SttKeys } from './stt';

export type HistoryItem = { src: string; text: string; from: Code; lang: LangCode };
export type Settings = {
  lang: LangCode;
  dialects: Record<LangCode, string>;
  who: Who;
  rate: number;
  autoSpeak: boolean;
  /** Turn the talk screen upside down to face whoever's turn it is. */
  rotate: boolean;
  dir: 'toX' | 'toEn';
  stt: SttKeys['prefer'];
  history: HistoryItem[];
  anthropicKey: string;
  openaiKey: string;
  elevenKey: string;
};

const DEFAULTS: Settings = {
  lang: 'vi',
  dialects: { vi: LANGS.vi.defaultDialect, es: LANGS.es.defaultDialect },
  who: 'auto', rate: 1, autoSpeak: true, rotate: true, dir: 'toX', stt: 'auto', history: [],
  anthropicKey: '', openaiKey: '', elevenKey: '',
};
const SECRET: (keyof Settings)[] = ['anthropicKey', 'openaiKey', 'elevenKey'];
const PREFS_KEY = 'translator.prefs.v1';

type Ctx = { s: Settings; ready: boolean; set: (p: Partial<Settings>) => void };
const SettingsCtx = createContext<Ctx>({ s: DEFAULTS, ready: false, set: () => {} });

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<Settings>(DEFAULTS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const next: Settings = { ...DEFAULTS };
      try { Object.assign(next, JSON.parse((await AsyncStorage.getItem(PREFS_KEY)) ?? '{}')); } catch {}
      for (const k of SECRET) {
        try { (next as any)[k] = (await SecureStore.getItemAsync(k)) ?? ''; } catch {}
      }
      setS(next);
      setReady(true);
    })();
  }, []);

  const set = useCallback((p: Partial<Settings>) => {
    setS(prev => {
      const next = { ...prev, ...p };
      const prefs: any = { ...next };
      for (const k of SECRET) delete prefs[k];
      AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs)).catch(() => {});
      for (const k of SECRET) {
        if (k in p) {
          const v = String(next[k] ?? '');
          (v ? SecureStore.setItemAsync(k, v) : SecureStore.deleteItemAsync(k)).catch(() => {});
        }
      }
      return next;
    });
  }, []);

  const value = useMemo(() => ({ s, ready, set }), [s, ready, set]);
  return <SettingsCtx.Provider value={value}>{children}</SettingsCtx.Provider>;
}

export const useSettings = () => useContext(SettingsCtx);

export const claudeCtx = (s: Settings) => ({ apiKey: s.anthropicKey, lang: s.lang, dialect: s.dialects[s.lang], who: s.who });
export const sttKeys = (s: Settings): SttKeys => ({ openai: s.openaiKey, eleven: s.elevenKey, prefer: s.stt });
