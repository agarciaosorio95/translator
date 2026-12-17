// AI speech-to-text: OpenAI gpt-transcribe or ElevenLabs Scribe.
// Both detect the spoken language, which is what lets one Talk button serve both people.

import { AppError } from './claude';
import { Code, LangCode } from './langs';

export type SttEngine = 'openai' | 'eleven';
export type SttKeys = { openai: string; eleven: string; prefer: 'auto' | SttEngine };
export type Heard = { text: string; lang: Code | '' };

export function sttEngine(k: SttKeys): SttEngine | null {
  if (k.prefer === 'openai' && k.openai) return 'openai';
  if (k.prefer === 'eleven' && k.eleven) return 'eleven';
  if (k.openai) return 'openai';
  if (k.eleven) return 'eleven';
  return null;
}

const normLang = (c: string): Code | '' => {
  c = c.toLowerCase();
  if (c.startsWith('en')) return 'en';
  if (c.startsWith('vi')) return 'vi';
  if (c.startsWith('es') || c === 'spa') return 'es';
  return '';
};

/** uri: a recorded .m4a file. expect: 'auto' for either language, or the one language to listen for. */
export async function transcribe(uri: string, keys: SttKeys, lang: LangCode, expect: Code | 'auto'): Promise<Heard> {
  const engine = sttEngine(keys);
  if (!engine) throw new AppError('Add an OpenAI or ElevenLabs key in Settings for voice.', 'nokey');
  const form = new FormData();
  // React Native uploads a local file from an object with uri, name and type.
  form.append('file', { uri, name: 'speech.m4a', type: 'audio/m4a' } as any);
  let res: Response;
  try {
    if (engine === 'openai') {
      form.append('model', 'gpt-transcribe');
      form.append('response_format', 'json');
      const order: Code[] = expect === lang ? [lang, 'en'] : ['en', lang];
      for (const l of order) form.append('languages[]', l);
      res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST', headers: { Authorization: `Bearer ${keys.openai}` }, body: form,
      });
    } else {
      form.append('model_id', 'scribe_v2');
      if (expect !== 'auto') form.append('language_code', expect);
      res = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
        method: 'POST', headers: { 'xi-api-key': keys.eleven }, body: form,
      });
    }
  } catch {
    throw new AppError('No internet connection, or the transcription service could not be reached.');
  }
  const j: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) throw new AppError('Your voice transcription key was rejected. Check it in Settings.', 'nokey');
    const m = j?.error?.message ?? j?.detail?.message ?? (typeof j?.detail === 'string' ? j.detail : '');
    throw new AppError(`Transcription error ${res.status}${m ? `: ${String(m).slice(0, 120)}` : ''}`);
  }
  const text = String(j.text ?? '')
    .replace(/\((?:[^)]{0,30})\)|\[(?:[^\]]{0,30})\]/g, '') // drop tags like (laughs) or [music]
    .trim();
  return { text, lang: normLang(String(j.languages?.[0]?.code ?? j.language_code ?? '')) };
}
