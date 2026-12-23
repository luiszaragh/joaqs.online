/**
 * Turns the wheel. DECISIONS.md #65.
 *
 * One handle is 45 degrees and one section. The easings are read off the sound
 * clip: teeth at its peaks, a hold in its silence, the lock on its clunk.
 */
import { play } from './sound';
import { calm } from './theme';

export interface Turn {
  /** seconds: the whole movement, and the moment it locks */
  d: number;
  lock: number;
  /** where in the clip to start */
  from: number;
  ease: string;
}

const teeth = (d: number, lock: number, at: number[], end: number) => {
  const p = ['0 0%'];
  const pc = (t: number) => `${((t / d) * 100).toFixed(1)}%`;
  let v = 0;
  at.forEach((t, i) => {
    const w = (end * (i + 1)) / at.length;
    p.push(`${(v + 0.15 * (w - v)).toFixed(3)} ${pc(t - 0.03)}`, `${(v + 0.9 * (w - v)).toFixed(3)} ${pc(t + 0.03)}`);
    v = w;
  });
  p.push(`${end + 0.02} ${pc(lock - 0.05)}`, `1 ${pc(lock)}`, `1.03 ${pc(lock + 0.04)}`, `.99 ${pc(lock + 0.09)}`, '1 100%');
  return `linear(${p.join(',')})`;
};

/** One section: half a second and a clunk. */
export const ONE: Turn = { d: 0.78, lock: 0.58, from: 1.1, ease: teeth(0.78, 0.58, [0.1, 0.22], 0.55) };
/** A full spin, on the whole clip. */
export const FULL: Turn = {
  d: 1.95,
  lock: 1.68,
  from: 0,
  ease: teeth(1.95, 1.68, [0.34, 0.5, 0.6, 0.72, 0.8, 0.88, 0.95, 1.05, 1.2, 1.33], 0.93),
};

const REST = { '--d': '420ms', '--e': 'cubic-bezier(.2,.8,.2,1)' };

let T = 0;
let timer = 0;
let rest = 0;
let locked = 0;
let spinning = 0;
let noise: ReturnType<typeof play> | null = null;

export const wheelEl = () => document.querySelector<HTMLElement>('.wheel')!;
/** The button over the wheel, always exactly where the wheel stands. */
export const hub = () => document.querySelector<HTMLElement>('.hub')!;
/** The parts that move together. Set here and not on <html>, which would restyle the whole page. */
const parts = () => document.querySelectorAll<HTMLElement>('.wheel, .stage, [data-nav]');

export function vars(o: Record<string, string | number>) {
  for (const el of parts()) for (const k in o) el.style.setProperty(k, String(o[k]));
}

export const mark = (add: string[], remove: string[] = []) => {
  for (const el of parts()) {
    el.classList.remove(...remove);
    void el.offsetWidth;
    el.classList.add(...add);
  }
};

export const busy = () => performance.now() < locked;
export const hold = (ms: number) => {
  locked = ms === 0 ? 0 : performance.now() + ms;
};
export const angle = () => T;
export const setAngle = (t: number) => {
  T = t;
  vars({ '--turn': T });
};

export function turn(n: number, how: Turn, level: number) {
  T += n;
  clearTimeout(timer);
  clearTimeout(rest);
  vars({
    '--strain': 0,
    '--d': `${how.d}s`,
    '--e': how.ease,
    '--turn': T,
    '--L': calm.matches ? '0ms' : `${how.lock * 1000}ms`,
  });
  mark(['turning'], ['locked']);
  spinning = how === FULL ? performance.now() + how.lock * 1000 : 0;
  if (level) noise = play('wheel', level, how.from);
  timer = window.setTimeout(() => mark(['locked'], ['turning']), how.lock * 1000);
  rest = window.setTimeout(() => vars({ ...REST, '--L': '700ms' }), how.d * 1000 + 40);
}

/** Returns milliseconds until it locks, which theme.ts uses to time the new light. */
export function spin(how: Turn = FULL, level = 1) {
  if (busy()) return 0;
  hold(how.lock * 1000 + 200);
  turn(how === FULL ? 8 : 1, how, level);
  return how.lock * 1000;
}

/**
 * Catches a full spin at the handle it is coming to, and its sound with it.
 * Returns how much of that handle is still to go, 0 when nothing was spinning.
 */
export function halt() {
  const time = spinning - performance.now();
  if (time <= 0) return 0;
  spinning = 0;
  void noise?.then((quiet) => quiet?.());
  const wheel = wheelEl();
  const seen = new DOMMatrix(getComputedStyle(wheel.querySelector('.w-gold svg')!).transform);
  const nudge = Number(getComputedStyle(wheel).getPropertyValue('--nudge')) || 0;
  const at = (Math.atan2(seen.b, seen.a) * 180) / Math.PI / 45 - nudge;
  let left = (((T - at) % 8) + 8) % 8;
  // A picture of the wheel cannot tell a spin that has barely begun from one
  // that is nearly over. The clock can.
  const early = time > FULL.lock * 500;
  if (early && left < 2) left += 8;
  if (!early && left > 6) left = 0;
  const whole = Math.floor(left);
  T -= whole;
  return left - whole;
}

/** The visitor pushing against it: -1 to 1. */
export function strain(s: number) {
  clearTimeout(rest);
  vars({ '--strain': s.toFixed(3), '--d': '140ms', '--e': 'cubic-bezier(.2,.7,.3,1)' });
}

export function release() {
  vars({ '--strain': 0, '--d': '520ms', '--e': 'linear(0,.6 22%,1.12 42%,.96 62%,1.01 80%,1)' });
  clearTimeout(rest);
  rest = window.setTimeout(() => vars(REST), 560);
}
