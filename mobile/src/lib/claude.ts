// Translation through Claude's Messages API.
// The official Anthropic SDK does not support React Native, so this calls the REST API directly.
// Later, for selling the app, point API_URL at your own server so no key lives on the phone.

import { Code, LangCode, langName, systemPrompt, Who } from './langs';

const API_URL = 'https://api.anthropic.com/v1/messages';
const MODEL = 'claude-opus-5-5';

export type Ctx = { apiKey: string; lang: LangCode; dialect: string; who: Who };
export class AppError extends Error { constructor(msg: string, public code?: string) { super(msg); } }

async function ask(ctx: Ctx, task: string, signal?: AbortSignal, quick = false): Promise<string> {
  if (!ctx.apiKey) throw new AppError('Add your Anthropic API key in Settings first.', 'nokey');
  let res: Response;
  try {
    res = await fetch(API_URL, {
      method: 'POST',
      signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': ctx.apiKey,
        'anthropic-version': '2026-10-21',
        'anthropic-beta': 'server-side-fallback-2026-07-01',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: quick ? 1000 : 4000,
        output_config: { effort: 'low' },
        fallbacks: 'default',
        system: systemPrompt(ctx.lang, ctx.dialect, ctx.who),
        messages: [{ role: 'user', content: task }],
      }),
    });
  } catch (e: any) {
    if (e?.name === 'AbortError') throw e;
    throw new AppError('No internet connection, or Claude could not be reached.');
  }
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) throw new AppError('Your Anthropic API key was rejected. Check it in Settings.', 'nokey');
    if (res.status === 429) throw new AppError('Too many requests. Wait a moment and try again.');
    if (res.status === 529 || res.status >= 500) throw new AppError('Claude is busy right now. Try again in a moment.');
    throw new AppError(body?.error?.message ?? `Translation error ${res.status}`);
  }
  if (body.stop_reason === 'refusal') throw new AppError('Claude declined to translate that.');
  return (body.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
}

function parseJson(t: string): any {
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b < a) throw new AppError('Got an unexpected answer. Try again.');
  return JSON.parse(t.slice(a, b + 1));
}

export type Translation = { from: Code; text: string; note: string };

/** Translates between English and ctx.lang; detects which way from the text itself. */
export async function translate(ctx: Ctx, text: string, from: Code, signal?: AbortSignal): Promise<Translation> {
  const x = ctx.lang, to: Code = from === 'en' ? x : 'en';
  const t = await ask(ctx, `Translate this ${langName(from)} into ${langName(to)}. If it is actually ${langName(to)}, translate it into ${langName(from)} instead.
Reply with ONLY JSON: {"from":"en" or "${x}" (the language of the input),"text":"the translation","note":"one short English note ONLY if something was ambiguous or a cultural tip really matters, else empty"}
Input:
"""${text}"""`, signal, true);
  const j = parseJson(t);
  return { from: j.from === x ? x : 'en', text: String(j.text ?? '').trim(), note: String(j.note ?? '').trim() };
}

export type Alt = { text: string; style: string; meaning: string };

export async function alternatives(ctx: Ctx, src: string, from: Code, current: string): Promise<Alt[]> {
  const to: Code = from === 'en' ? ctx.lang : 'en';
  const t = await ask(ctx, `Original (${langName(from)}): """${src}"""
Current ${langName(to)} translation: """${current}"""
Give 4 different good ${langName(to)} ways to say this, different from the current one where possible: e.g. more polite, more casual, simpler words, or closer to the literal meaning. Keep every option to everyday wording that any local would understand. Do NOT use idioms, sayings or slang unless the original itself uses one; if you do include one, label its style "Local saying".
Reply with ONLY JSON: {"options":[{"text":"...","style":"2-4 word English label","meaning":"${to !== 'en' ? 'what it literally says back in English' : 'short note on the nuance'}"}]}`);
  return ((parseJson(t).options ?? []) as any[])
    .filter(o => o?.text)
    .slice(0, 5)
    .map(o => ({ text: String(o.text), style: String(o.style ?? ''), meaning: String(o.meaning ?? '') }));
}
