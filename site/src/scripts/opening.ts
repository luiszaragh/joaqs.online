/**
 * The opening, once per visit. DECISIONS.md #65.
 *
 * The wheel rolls in, waits for Enter, spins through the spoken clip and holds
 * in its silence. On the bell it locks and the camera pulls back until the
 * whole home page is in the frame. Without the clip the wheel's own sound is
 * timed so its clunk falls on the same beat.
 *
 * The inline script in BaseLayout decides before first paint whether it plays
 * (html[data-opening]); styles for every state are in pages/index.astro.
 */
import * as sound from './sound';
import { type Turn, angle, hold, mark, setAngle, turn, vars } from './wheel';

const root = document.documentElement;
const BELL = 3.02;

/** Three turns drawn from a speed curve: gathers, rushes, dies away, snaps on the bell. */
const OPEN: Turn = (() => {
  const d = 3.3;
  const speed = (t: number) =>
    t < 0.25 ? 0 : t < 1 ? ((t - 0.25) / 0.75) ** 1.6 : t < 1.75 ? 1 : t < 2.35 ? Math.max(0, 1 - (t - 1.75) / 0.6) ** 1.5 : 0.012;
  const points: [number, number][] = [];
  let x = 0;
  for (let t = 0; t < 2.96; t += 0.02) {
    x += speed(t) * 0.02;
    points.push([t + 0.02, x]);
  }
  const pc = (t: number) => `${((t / d) * 100).toFixed(1)}%`;
  const curve = points.filter((_, i) => i % 4 === 3).map(([t, y]) => `${((y / x) * 0.972).toFixed(4)} ${pc(t)}`);
  return {
    d,
    lock: BELL,
    from: 0,
    ease: `linear(0 0%,${curve.join(',')},1 ${pc(BELL)},1.006 ${pc(BELL + 0.05)},.998 ${pc(BELL + 0.13)},1 100%)`,
  };
})();

let timers: number[] = [];
let hush: (() => void) | null = null;
let entered = 0;
let y = 0;
let onDone = () => {};

const after = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));
const phase = () => root.dataset.opening;
export const playing = () => phase() !== undefined;

const shut = (on: boolean) => {
  for (const el of document.querySelectorAll<HTMLElement>('[data-bar], [data-nav], .hub, .home, [data-chat]')) el.inert = on;
};

export function begin(done: () => void) {
  onDone = done;
  shut(true);
  document.querySelector('.home')?.classList.remove('cut-name'); // whole until the blade passes
  void sound.load('voice').catch(() => {});
  void sound.load('wheel').catch(() => {});
  // Rolls in like a real wheel: the turn matches the distance along the ground.
  const hub = document.querySelector<HTMLElement>('.hub')!;
  const close = parseFloat(getComputedStyle(root).getPropertyValue('--c1'));
  const radius = (hub.offsetWidth / 2) * close;
  const handles = (window.innerWidth / 2 + radius + 20) / ((radius * Math.PI) / 4);
  const ease = 'linear(0,.23 12%,.44 25%,.62 38%,.77 50%,.885 62%,.965 74%,1.012 84%,1.008 90%,1)';
  const rest = Math.ceil(angle());
  vars({ '--cd': '0s', '--d': '0s', '--rx': `${-radius - 20}px` });
  setAngle(rest - handles);
  void hub.offsetWidth;
  vars({ '--cd': '1500ms', '--ce': ease, '--d': '1500ms', '--e': ease, '--rx': '50vw' });
  setAngle(rest);
  mark(['turning']);
  after(1300, () => mark([], ['turning']));
}

async function enter(on: boolean) {
  if (phase() !== 'gate') return;
  root.dataset.opening = 'ready';
  sound.setSound(on, false);
  sound.prime();
  entered = performance.now();
  hush = sound.state.hasVoice
    ? await sound.play('voice', 0.75)
    : await sound.play('wheel', 1, 0, BELL - 1.68);
  root.dataset.opening = 'spin';
  vars({ '--cd': '2300ms', '--ce': 'cubic-bezier(.45,0,.2,1)' });
  turn(25, OPEN, 0);
  after(BELL * 1000, pull);
}

function pull() {
  root.dataset.opening = 'pull';
  vars({ '--cd': '1900ms', '--ce': 'cubic-bezier(.42,.1,.12,1)' });
  after(1450, () => {
    document.querySelector('.home')?.classList.add('cut-name', 'cutting');
    if (sound.state.on) sound.music(true, 1.02);
  });
  after(1960, () => {
    delete root.dataset.opening;
    document.querySelector('.home')?.classList.remove('cutting');
    try {
      sessionStorage.setItem('entered', '1');
    } catch {
      /* it will simply play again */
    }
    hold(0);
    shut(false);
    onDone();
  });
}

function skip(atGate = false) {
  if (phase() === 'gate' && atGate) sound.setSound(sound.state.on, false);
  else if (phase() !== 'spin' || performance.now() - entered < 350) return;
  timers.forEach(clearTimeout);
  timers = [];
  hush?.();
  turn(1, { d: 0.7, lock: 0.3, from: 0, ease: 'cubic-bezier(.2,.7,.2,1)' }, 0);
  pull();
}

/** Any scroll or swipe carries on, so nobody is held at the door. */
const push = () => (phase() === 'gate' ? void enter(sound.state.on) : skip());

export function onClick(t: Element) {
  if (t.closest('.enter')) void enter(true);
  else if (t.closest('.hush')) void enter(false);
  else skip(Boolean(t.closest('.skip')));
}

export function onWheel(e: WheelEvent) {
  e.preventDefault();
  if (Math.abs(e.deltaY) > 3) push();
}

export function onTouchStart(e: TouchEvent) {
  y = e.touches[0].clientY;
}

export function onTouchMove(e: TouchEvent) {
  if (e.cancelable) e.preventDefault();
  if (Math.abs(y - e.touches[0].clientY) > 40) push();
}

export function onKey(e: KeyboardEvent): boolean {
  // Enter means enter, even with nothing focused.
  if (e.key === 'Enter' && phase() === 'gate' && e.target === document.body) return void enter(true), true;
  if (e.key === 'ArrowDown' || e.key === 'PageDown') return push(), true;
  if (e.key === 'Escape') return skip(true), true;
  return false;
}
