// Records the microphone, cuts the audio at natural pauses and sends each piece to AI transcription.
// In continuous mode it keeps listening until stopped, so a whole conversation needs one tap.

import {
  RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder,
} from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppError } from './claude';
import { Code, LangCode } from './langs';
import { Heard, SttKeys, transcribe } from './stt';

export type ListenState = 'idle' | 'listening' | 'transcribing';
type Opts = {
  continuous: boolean;
  /** Push-to-talk: record until stop() is called (the button is let go); never cut at pauses. */
  manual?: boolean;
  expect: Code | 'auto';
  lang: LangCode;
  keys: SttKeys;
  onHeard: (h: Heard) => void;
  onError: (e: Error) => void;
};

const TICK_MS = 100;
const PAUSE_ONE = 1300;   // silence that ends a single utterance
const PAUSE_LIVE = 900;   // silence that ends a sentence in continuous mode
const MAX_PIECE = 25000;  // never send pieces longer than this
const GIVE_UP = 9000;     // single mode: stop if nobody speaks

export function useListener() {
  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    numberOfChannels: 1,
    bitRate: 64000,
    isMeteringEnabled: true,
  });
  const [state, setState] = useState<ListenState>('idle');
  const r = useRef({
    active: false, recording: false, busy: false, muted: false,
    voice: false, voiceMs: 0, last: 0, t0: 0, floor: -60, pending: 0, gen: 0,
    timer: null as ReturnType<typeof setInterval> | null,
    queue: Promise.resolve() as Promise<void>,
    opts: null as Opts | null,
  }).current;

  const refresh = useCallback(() => {
    setState(r.active ? (r.pending > 0 && !r.voice ? 'transcribing' : 'listening') : r.pending > 0 ? 'transcribing' : 'idle');
  }, [r]);

  const beginPiece = useCallback(async () => {
    if (!r.active || r.muted || r.recording || r.busy) return;
    r.busy = true;
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, shouldRouteThroughEarpiece: false });
      await recorder.prepareToRecordAsync();
      if (!r.active || r.muted) return; // stopped while getting ready
      recorder.record();
      r.recording = true; r.voice = false; r.voiceMs = 0; r.t0 = Date.now(); r.last = r.t0;
    } catch (e: any) {
      r.opts?.onError(new AppError('Could not start the microphone.'));
      r.active = false;
    } finally { r.busy = false; refresh(); }
  }, [r, recorder, refresh]);

  const endPiece = useCallback(async (send: boolean) => {
    if (!r.recording || r.busy) return;
    r.busy = true; r.recording = false;
    const opts = r.opts;
    // push-to-talk: the person meant to speak, so send anything held long enough;
    // hands-free: only send pieces with a real stretch of speech, not a clink or a beat of music
    const hadVoice = opts?.manual ? Date.now() - r.t0 > 400 : r.voiceMs >= 250;
    try { await recorder.stop(); } catch {}
    const uri = recorder.uri;
    r.busy = false;
    if (send && hadVoice && uri && opts) {
      r.pending++; refresh();
      r.queue = r.queue.then(async () => {
        try {
          const heard = await transcribe(uri, opts.keys, opts.lang, opts.expect);
          if (heard.text) opts.onHeard(heard);
        } catch (e: any) { opts.onError(e); }
        r.pending--; refresh();
      });
    }
    if (r.active && (opts?.continuous || opts?.manual) && !r.muted) await beginPiece();
    refresh();
  }, [r, recorder, refresh, beginPiece]);

  const stop = useCallback(async (send = true) => {
    r.gen++;
    r.active = false;
    if (r.timer) { clearInterval(r.timer); r.timer = null; }
    await endPiece(send);
    refresh();
  }, [r, endPiece, refresh]);

  const tick = useCallback(() => {
    if (!r.active || !r.recording || r.busy) return;
    const m = recorder.getStatus().metering ?? -160; // decibels, 0 is loudest
    const now = Date.now();
    if (m > Math.max(-42, r.floor + 14)) { if (r.voice) r.voiceMs += TICK_MS; r.voice = true; r.last = now; }
    else r.floor = r.floor * 0.95 + m * 0.05;
    const quiet = now - r.last, len = now - r.t0, cont = r.opts?.continuous;
    if (r.opts?.manual) { if (len > MAX_PIECE) endPiece(true); return; }
    if (r.voice && (quiet > (cont ? PAUSE_LIVE : PAUSE_ONE) || len > MAX_PIECE)) {
      if (cont) endPiece(true); else stop(true);
    } else if (!r.voice && !cont && len > GIVE_UP) stop(false);
  }, [r, recorder, endPiece, stop]);

  const start = useCallback(async (opts: Opts) => {
    if (r.active) await stop(false);
    const g = ++r.gen;
    const perm = await requestRecordingPermissionsAsync();
    if (g !== r.gen) return; // let go before the mic was ready
    if (!perm.granted) {
      opts.onError(new AppError('Microphone access is off. Turn it on in iPhone Settings → Translator.'));
      return;
    }
    r.opts = opts; r.active = true; r.muted = false; r.floor = -60;
    await beginPiece();
    if (r.active) r.timer = setInterval(tick, TICK_MS);
  }, [r, stop, beginPiece, tick]);

  /** Ignore the microphone (e.g. while the app itself is speaking). */
  const setMuted = useCallback(async (muted: boolean) => {
    r.muted = muted;
    if (muted) await endPiece(false);
    else await beginPiece();
  }, [r, endPiece, beginPiece]);

  useEffect(() => () => { r.active = false; if (r.timer) clearInterval(r.timer); }, [r]);

  return { state, active: state !== 'idle' && r.active, start, stop, setMuted, isActive: () => r.active };
}
