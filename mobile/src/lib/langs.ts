// Languages, regional styles and politeness rules that shape every translation.

export type LangCode = 'vi' | 'es';
export type Code = LangCode | 'en';
export type Who = 'auto' | 'olderM' | 'olderF' | 'peer' | 'younger' | 'child' | 'staff' | 'friend';

type Dialect = { name: string; sub: string; speech: string; guide: string };
/** Words on the talk screen, in the language of the person reading it. */
export type Ui = { you: string; them: string; turn: string; hold: string; listen: string; let: string; cancel: string; working: string; missed: string };
export const EN_UI: Ui = {
  you: 'You', them: 'Them', turn: 'Your turn', hold: 'Hold to speak', listen: 'Listening…',
  let: 'Let go when you’re done', cancel: 'Cancel', working: 'Translating…', missed: 'Didn’t catch that. Try again.',
};

type Lang = {
  ui: Ui;
  name: string; native: string; title: string; defaultDialect: string;
  welcome: string; listening: string; hold: string; holding: string;
  dialects: Record<string, Dialect>;
  who: Record<Who, string>;
};

export const LANGS: Record<LangCode, Lang> = {
  vi: {
    name: 'Vietnamese', native: 'Tiếng Việt', title: 'Viet ⇄ English', defaultDialect: 'central',
    welcome: 'Xin chào! Tôi sẽ dịch cho chúng ta. Bạn cứ nói tiếng Việt nhé.',
    listening: 'Đang nghe… cứ nói tiếng Việt',
    ui: { you: 'Bạn', them: 'Người kia', turn: 'Lượt của bạn', hold: 'Nhấn giữ để nói', listen: 'Đang nghe…',
      let: 'Thả ra khi nói xong', cancel: 'Hủy', working: 'Đang dịch…', missed: 'Chưa nghe rõ, thử lại nhé.' },
    hold: 'Nhấn giữ để nói', holding: 'Đang ghi… thả ra khi nói xong',
    dialects: {
      north: { name: 'Hà Nội', sub: 'Northern', speech: 'vi-VN',
        guide: 'Use natural Northern (Hà Nội) Vietnamese: e.g. "vâng/ạ", "bố/mẹ", "ô tô", "thìa", "bát", "không", "thế nào", "nhé".' },
      central: { name: 'Đà Nẵng', sub: 'Central', speech: 'vi-VN',
        guide: 'Use natural Central Vietnamese as spoken in Đà Nẵng / Quảng Nam. Write in clear standard Vietnamese that a Đà Nẵng local finds friendly and natural ("dạ", "nhé"/"hỉ" where fitting). When READING Vietnamese input, understand Central words such as mô (đâu), răng (sao), rứa (vậy), tê (kia), ni (này), chừ (bây giờ), nớ (đó), hỉ, chi (gì), mi/tau, and remember speech-to-text often mishears the Quảng accent, so infer the intended words from context.' },
      south: { name: 'Sài Gòn', sub: 'Southern', speech: 'vi-VN',
        guide: 'Use natural Southern (Sài Gòn) Vietnamese: e.g. "dạ", "ba/má", "xe hơi", "muỗng", "chén", "hông/không", "sao vậy", "nha/nhen".' },
    },
    who: {
      auto: 'Pick polite, natural pronouns for an adult stranger; if unsure use "anh/chị" for the listener and "tôi" or "em" appropriately, and "dạ" for politeness.',
      olderM: 'The listener is an older man: address him as "chú" (or "bác" if much older, "anh" if only a little older) and the speaker as "con"/"cháu"/"em" accordingly. Be respectful.',
      olderF: 'The listener is an older woman: address her as "cô" (or "bác"/"dì" if much older, "chị" if only a little older), the speaker as "con"/"cháu"/"em". Be respectful.',
      peer: 'The listener is about the same age: use "bạn" or "anh/chị" and "mình"/"tôi". Friendly, polite.',
      younger: 'The listener is younger: address them as "em"; the speaker (a woman) is "chị".',
      child: 'The listener is a child: address them as "con" or "cháu"; the speaker is "cô". Simple words.',
      staff: 'The listener is shop/café/restaurant staff: polite, short and practical; address as "em" (young staff) or "anh/chị"; the speaker is "chị"/"tôi".',
      friend: 'The listener is a close friend: casual and warm, "mình/bạn" or "tui/bà/ông" as natural.',
    },
  },
  es: {
    name: 'Spanish', native: 'Español', title: 'Español ⇄ English', defaultDialect: 'mx',
    welcome: '¡Hola! Voy a traducir para nosotros. Habla en español cuando quieras.',
    listening: 'Escuchando… habla en español',
    ui: { you: 'Tú', them: 'La otra persona', turn: 'Tu turno', hold: 'Mantén presionado para hablar', listen: 'Escuchando…',
      let: 'Suelta cuando termines', cancel: 'Cancelar', working: 'Traduciendo…', missed: 'No se escuchó bien. Intenta de nuevo.' },
    hold: 'Mantén presionado para hablar', holding: 'Grabando… suelta cuando termines',
    dialects: {
      mx: { name: 'México', sub: 'Mexican', speech: 'es-MX',
        guide: 'Use natural Mexican Spanish: "ustedes" (never vosotros), "carro", "celular", "computadora", "ahorita", "¿mande?", "platicar". Understand Mexican slang in input (chido, güey, neta, qué onda, órale).' },
      es: { name: 'España', sub: 'Spain', speech: 'es-ES',
        guide: 'Use natural Spanish from Spain (Castilian): "vosotros", "coche", "móvil", "ordenador", "vale", "conducir", "zumo". Understand Spain slang in input (tío, mola, curro).' },
      latam: { name: 'Latinoamérica', sub: 'Neutral', speech: 'es-US',
        guide: 'Use neutral, widely understood Latin American Spanish: "ustedes", avoid country-specific slang, "auto/carro", "celular", "computadora".' },
    },
    who: {
      auto: 'Use "usted" with adult strangers unless the context is clearly casual.',
      olderM: 'The listener is an older man: use "usted", and "señor" where natural. Respectful.',
      olderF: 'The listener is an older woman: use "usted", and "señora" where natural. Respectful.',
      peer: 'The listener is about the same age: use "tú", friendly.',
      younger: 'The listener is younger: use "tú".',
      child: 'The listener is a child: use "tú" and simple words.',
      staff: 'The listener is shop/café/restaurant staff: short, polite, practical; "usted" is safest unless the place is casual.',
      friend: 'The listener is a close friend: casual "tú", warm and natural.',
    },
  },
};

export const WHO_LABELS: [Who, string][] = [
  ['auto', 'Let the app decide (polite default)'],
  ['olderM', 'An older man'],
  ['olderF', 'An older woman'],
  ['peer', 'Someone about my age'],
  ['younger', 'Someone younger than me'],
  ['child', 'A child'],
  ['staff', 'Shop, café or restaurant staff'],
  ['friend', 'A close friend (casual)'],
];

export const langName = (c: Code) => (c === 'en' ? 'English' : LANGS[c].name);

export function dialectOf(lang: LangCode, key?: string): Dialect {
  const l = LANGS[lang];
  return l.dialects[key ?? ''] ?? l.dialects[l.defaultDialect];
}

export function systemPrompt(lang: LangCode, dialect: string, who: Who) {
  const l = LANGS[lang];
  return `You are an expert ${l.name}⇄English interpreter helping an English-speaking woman who lives abroad talk with local people face to face. Translate meaning, tone and intent naturally, the way a fluent bilingual local would say it, not word-for-word.${lang === 'vi' ? ' Vietnamese output must have full, correct diacritics.' : ' Spanish output must have correct accents and ¿ ¡ punctuation.'}
Regional style: ${dialectOf(lang, dialect).guide}
Pronouns and politeness: ${l.who[who] ?? l.who.auto}
English output: natural, everyday spoken English.
Input often comes from speech recognition and may be missing punctuation or accents, or have misheard words: silently fix obvious errors from context.
Never add commentary inside the translation itself.`;
}
