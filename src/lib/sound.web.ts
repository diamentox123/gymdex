/**
 * Web/PWA: sygnał końca odpoczynku przez Web Audio (krótki dwutonowy „ding”
 * generowany oscylatorem — bez pliku, działa offline).
 *
 * Safari na iOS startuje AudioContext w stanie „suspended” i wznawia go
 * tylko w obsłudze gestu użytkownika, więc `warmUpSounds()` podpina
 * jednorazowe odblokowanie pod pierwsze dotknięcie ekranu. Przełącznik
 * wyciszenia w iPhonie wycisza Web Audio — tego nie da się obejść.
 */
import { useSoundPrefs } from '@/store/sound-prefs';

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
  } catch {
    ctx = null;
  }
  return ctx;
}

/** Wznawia kontekst w trakcie gestu — wymagane przez iOS Safari. */
function unlock() {
  const c = getCtx();
  if (!c) return;
  if (c.state === 'suspended') void c.resume().catch(() => {});
  // Cichy bufor „rozgrzewa” wyjście audio na starszych iOS.
  try {
    const src = c.createBufferSource();
    src.buffer = c.createBuffer(1, 1, 22050);
    src.connect(c.destination);
    src.start(0);
  } catch {
    /* noop */
  }
}

function tone(c: AudioContext, freq: number, start: number, dur: number, peak = 0.5) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain).connect(c.destination);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

export async function playRestDone() {
  try {
    const c = getCtx();
    if (!c) return;
    if (c.state === 'suspended') await c.resume();
    const peak = 0.6 * useSoundPrefs.getState().volume;
    const t = c.currentTime + 0.01;
    tone(c, 880, t, 0.25, peak);
    tone(c, 1320, t + 0.28, 0.35, peak);
  } catch {
    /* nie psuj treningu, gdy dźwięk zawiedzie */
  }
}

/** Krótkie piknięcie odliczania 3-2-1 (niższe niż sygnał końca). */
export async function playCountdownBeep() {
  try {
    const c = getCtx();
    if (!c) return;
    if (c.state === 'suspended') await c.resume();
    tone(c, 660, c.currentTime + 0.01, 0.12, 0.45 * useSoundPrefs.getState().volume);
  } catch {
    /* noop */
  }
}

let armed = false;

export function warmUpSounds() {
  if (armed || typeof window === 'undefined') return;
  armed = true;
  const events = ['pointerdown', 'touchend', 'keydown'] as const;
  const once = () => {
    unlock();
    if (ctx?.state === 'running') events.forEach((e) => window.removeEventListener(e, once, true));
  };
  events.forEach((e) => window.addEventListener(e, once, true));
}
