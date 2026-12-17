// Read-aloud with the phone's own voices (iOS has Vietnamese and Spanish voices built in).

import * as Speech from 'expo-speech';
import { Code, dialectOf, LangCode } from './langs';

export function say(text: string, code: Code, lang: LangCode, dialect: string, rate = 1): Promise<void> {
  if (!text) return Promise.resolve();
  Speech.stop();
  return new Promise(resolve => {
    Speech.speak(text, {
      language: code === 'en' ? 'en-US' : dialectOf(lang, dialect).speech,
      rate,
      useApplicationAudioSession: false,
      onDone: () => resolve(),
      onStopped: () => resolve(),
      onError: () => resolve(),
    });
  });
}

export const stopSpeaking = () => { Speech.stop(); };
