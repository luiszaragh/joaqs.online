/**
 * Everything that can be heard. DECISIONS.md #65.
 *
 * Sound is off until the visitor asks for it, with Enter on the opening or the
 * speaker button. Browsers refuse audio before a click anyway. The choice and
 * the music volume are remembered.
 *
 *   short clips -> ALL -> speakers      ALL is the speaker button
 *   music -> MUS -> ALL                 MUS is the volume slider
 *
 * wheel.mp3   grinds from 0.12 s, one clean tooth at 1.32 s, silent, clunks at 1.68 s
 * the voice   words from 0.65 to 2.2 s, silence, a bell at 3.02 s
 * the music   its first hit is at 1.04 s
 */

type Clip = 'wheel' | 'voice';

const store = {
  get(key: string) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* not remembered, still works */
    }
  },
};

const bar = () => document.querySelector<HTMLElement>('[data-bar]');
const files: Record<Clip, string | undefined> = { wheel: '/audio/wheel.mp3', voice: undefined };
let track: string | undefined;

export const state = {
  on: store.get('sound') === 'on',
  volume: Number(store.get('volume') ?? 40),
  hasVoice: false,
};

let ctx: AudioContext | null = null;
let ALL: GainNode;
let MUS: GainNode;
let song: HTMLAudioElement | null = null;
let wanted = false;
const buffers: Partial<Record<Clip, Promise<AudioBuffer>>> = {};

const active = () => navigator.userActivation?.hasBeenActive ?? true;

function slide(p: AudioParam, to: number, seconds: number) {
  const now = ctx!.currentTime;
  p.cancelScheduledValues(now);
  p.setValueAtTime(p.value, now);
  p.linearRampToValueAtTime(to, now + seconds);
}

function wake() {
  if (!active()) return false;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return false; // some phones switch web audio off, and the site works without
    }
    ALL = ctx.createGain();
    ALL.gain.value = state.on ? 1 : 0;
    ALL.connect(ctx.destination);
    MUS = ctx.createGain();
    MUS.gain.value = 0;
    MUS.connect(ALL);
  }
  if (ctx.state !== 'running') void ctx.resume();
  return true;
}

export function load(clip: Clip) {
  const url = files[clip];
  if (!url) return Promise.reject(new Error('no file'));
  return (buffers[clip] ??= fetch(url)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((b) => new OfflineAudioContext(2, 1, 44100).decodeAudioData(b)));
}

/** Plays a clip, or `length` seconds of it, and returns a function that fades it out. */
export async function play(clip: Clip, level: number, from = 0, delay = 0, rate = 1, length?: number) {
  if (!state.on || !wake()) return null;
  try {
    const asked = performance.now();
    // A stalled download must not hold up what is on screen: go on silently.
    const buffer = await Promise.race([
      load(clip),
      new Promise<never>((_, no) => setTimeout(() => no(new Error('too slow')), 1200)),
    ]);
    await Promise.race([ctx!.resume(), new Promise((r) => setTimeout(r, 250))]);
    // If decoding took a moment, start that much further in, so the clunk
    // still lands with the wheel.
    const late = clip === 'wheel' && !delay && !length ? Math.min((performance.now() - asked) / 1000, 0.2) : 0;
    const node = ctx!.createBufferSource();
    const gain = ctx!.createGain();
    const at = ctx!.currentTime + delay;
    node.buffer = buffer;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + (length ? 0.004 : 0.015));
    node.playbackRate.value = rate;
    node.connect(gain).connect(ALL);
    if (length) {
      gain.gain.setValueAtTime(level, at + (length / rate) * 0.6);
      gain.gain.linearRampToValueAtTime(0, at + length / rate);
      node.start(at, from, length);
    } else node.start(at, from + late);
    return () => {
      slide(gain.gain, 0, 0.18);
      setTimeout(() => {
        try {
          node.stop();
        } catch {
          /* already over */
        }
      }, 260);
    };
  } catch {
    return null; // a missing file is silence, not an error
  }
}

/** One tooth of the wheel, higher as `pitch` goes up. */
export const tick = (pitch: number, level: number) => play('wheel', level, 1.3, 0, pitch, 0.12);
/** Only the heavy lock at the end of the clip, `seconds` from now. */
export const clunk = (seconds: number) => play('wheel', 1, 1.62, Math.max(0, seconds - 0.06));

const loud = () => (state.volume / 100) ** 2 * 1.1;

/** Holds the music's breath without stopping it. */
export function duck(on: boolean) {
  if (ctx && wanted) slide(MUS.gain, on ? 0 : loud(), on ? 0.08 : 0.7);
}

/** Streams, so nothing is downloaded until the visitor has asked for sound. */
export function music(on: boolean, at?: number) {
  wanted = on;
  if (!track) return;
  if (!on) {
    if (!song || !ctx) return;
    slide(MUS.gain, 0, 0.5);
    setTimeout(() => !wanted && song?.pause(), 520);
    return;
  }
  if (!state.on || document.hidden || !wake()) return;
  if (!song) {
    song = new Audio(track);
    song.loop = true;
    ctx!.createMediaElementSource(song).connect(MUS);
  } else if (at === undefined && !song.paused) return;
  if (at !== undefined) song.currentTime = at;
  slide(MUS.gain, loud(), at === undefined ? 0.9 : 0.05);
  song.play().catch(() => {});
}

/** Some phones only let a tap start music, so the Enter tap starts it unheard. */
export function prime() {
  if (!state.on || !track || !wake()) return;
  music(true);
  wanted = false;
  slide(MUS.gain, 0, 0);
  MUS.gain.value = 0;
  song?.pause();
}

export function setSound(on: boolean, startMusic = true) {
  state.on = on;
  store.set('sound', on ? 'on' : 'off');
  if (on) {
    wake();
    if (ctx) slide(ALL.gain, 1, 0.15);
    if (startMusic) music(true);
  } else if (ctx) {
    slide(ALL.gain, 0, 0.15);
    wanted = false;
    setTimeout(() => !wanted && song?.pause(), 200);
  }
  paint();
}

function setVolume(v: number) {
  state.volume = v;
  store.set('volume', String(v));
  if (ctx && wanted) slide(MUS.gain, loud(), 0.05);
  if (v > 0 && !state.on) return setSound(true);
  paint();
}

function paint() {
  bar()?.querySelector('[data-speaker]')?.setAttribute('aria-pressed', String(state.on));
  const slider = bar()?.querySelector<HTMLInputElement>('[data-volume]');
  if (!slider) return;
  slider.value = String(state.volume);
  slider.style.setProperty('--v', `${state.volume}%`);
  slider.setAttribute('aria-valuetext', `${state.volume} percent${state.on ? '' : ', sound is off'}`);
}

export function start() {
  const el = bar();
  if (!el) return;
  track = el.dataset.music;
  files.voice = el.dataset.openingVoice;
  state.hasVoice = Boolean(files.voice);
  el.querySelector('[data-speaker]')?.addEventListener('click', () => setSound(!state.on));
  el.querySelector('[data-volume]')?.addEventListener('input', (e) =>
    setVolume(Number((e.target as HTMLInputElement).value)),
  );
  // A returning visitor who had sound on hears it again from the first click.
  for (const type of ['pointerup', 'keyup']) {
    document.addEventListener(type, () => {
      setTimeout(() => {
        // `wanted` is the wish. Without a song it was not granted yet.
        if (state.on && (!wanted || !song) && !document.documentElement.dataset.opening) music(true);
      });
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (!wanted) return;
    if (document.hidden) song?.pause();
    else music(true);
  });
  paint();
}
