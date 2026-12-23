/**
 * Spamming the wheel. DECISIONS.md #67.
 *
 * Eight fast clicks, one for each handle. From the third on every click is a
 * tick, shorter and harder than the last. On the eighth the wheel locks, the
 * sound stops, and one red line runs out of it across the page, which slips
 * apart and closes again. The wheel has adapted by then: until a reload it
 * only pushes back.
 *
 * The page is split with a view transition that changes nothing: the browser
 * hands over two pictures of the same page, and each keeps its own side of the
 * line. The styles are in global.css (html[data-rift]). With reduced motion, or
 * in a browser without view transitions, the line fades in and out instead.
 */
import * as sound from './sound';
import { calm } from './theme';
import { FULL, type Turn, angle, halt, hold, hub, mark, release, setAngle, spin, strain, turn } from './wheel';

const CLICKS = 8;
/** The first click that is answered with a tick instead of a spin. */
const FIRST = 3;
/** A longer pause than this and the count starts over. */
const PAUSE = 1000;
/** Milliseconds: dead still after the last tick, the line running out, the page open. */
const STILL = 430;
const LINE = 170;
const OPEN = 1150;

type View = { ready: Promise<void>; finished: Promise<void>; skipTransition(): void };

const root = document.documentElement;
let count = 0;
let last = 0;
let adapted = false;
/** Set while the page is being cut. Calling it puts everything back at once. */
let end: (() => void) | null = null;

export const cutting = () => end !== null;
export const stop = () => end?.();

/**
 * Every click on the wheel. `now` is when it was made, not when a slow device
 * got round to it. `held` is a key kept down, which is not spam.
 */
export function hit(now: number, held = false) {
  if (end) {
    last = now;
    return;
  }
  if (held) return void spin(FULL, 1);
  count = now - last < PAUSE ? count + 1 : 1;
  last = now;
  if (count < FIRST) return void spin(FULL, 1);
  if (adapted) return resist();
  tick(count - FIRST);
  if (count >= CLICKS) cut();
}

/** 0 to 5: quicker, further past the mark, higher and louder each time. */
function tick(i: number) {
  const final = i === CLICKS - FIRST;
  const d = 0.36 - i * 0.032;
  const kick = 0.08 + i * 0.045;
  const how: Turn = final
    ? { d: 0.15, lock: 0.14, from: 0, ease: 'cubic-bezier(.3,0,.2,1)' }
    : { d, lock: d * 0.5, from: 0, ease: `linear(0,${1 + kick} 50%,${1 - kick * 0.4} 74%,1)` };
  // The spin of the first click is caught at the handle it was coming to.
  turn(halt() > 0.4 ? 0 : 1, how, 0);
  hold(700);
  void sound.tick(1 + i * 0.13, 0.55 + i * 0.09);
}

/** It has seen this before. */
function resist() {
  halt();
  setAngle(angle());
  hold(400);
  if (calm.matches) return;
  strain(-0.55);
  void sound.tick(0.62, 0.4);
  window.setTimeout(release, 110);
}

function cut() {
  adapted = true;
  const line = document.createElement('div');
  line.className = 'rift';
  let view: View | null = null;
  const timers: number[] = [];
  const after = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));

  const over = () => {
    if (end !== over) return;
    end = null;
    timers.forEach(clearTimeout);
    view?.skipTransition();
    delete root.dataset.rift;
    line.remove();
    sound.duck(false);
    hold(0);
  };
  end = over;
  hold(STILL + LINE + OPEN + 1000);
  sound.duck(true);

  const doc = document as Document & { startViewTransition?: (f: () => void) => View };

  after(STILL, () => {
    aim();
    document.body.append(line);
    if (calm.matches || !doc.startViewTransition) {
      const fade = line.animate({ opacity: [0, 1, 1, 0], offset: [0, 0.18, 0.72, 1] }, { duration: 1400, fill: 'both' });
      void sound.clunk(1);
      fade.finished.then(over, over);
      return;
    }
    line.classList.add('out');
    after(LINE, () => {
      root.dataset.rift = '';
      line.classList.add('whole');
      root.style.setProperty('--rift-t', `${OPEN}ms`);
      view = doc.startViewTransition!(() => {});
      // The clunk falls on the moment the halves meet.
      view.ready.then(() => end === over && sound.clunk(OPEN / 1000), () => {});
      view.finished.then(shut, shut);
    });
  });

  /** The halves have met: the wheel rings and the line runs off the screen. */
  function shut() {
    if (end !== over) return;
    delete root.dataset.rift;
    sound.duck(false);
    mark(['locked'], ['turning']);
    line.classList.remove('whole');
    line.classList.add('gone');
    after(LINE + 80, over);
  }
}

/**
 * Lays the line through the wheel's centre and works out the two halves. Nearly
 * flat, like the cut in the name; where the wheel stands in a bottom corner, it
 * climbs to the middle of the far edge.
 */
function aim() {
  const box = hub().getBoundingClientRect();
  const w = window.innerWidth;
  const h = window.innerHeight;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const a = y > h * 0.75 ? Math.atan2(y - h / 2, x) : (-3.2 * Math.PI) / 180;
  const [ux, uy] = [Math.cos(a), Math.sin(a)]; // along the line
  const [nx, ny] = [uy, -ux]; // up from it
  const far = 3 * Math.max(w, h);
  const half = (side: number) => {
    const at = (s: number, n: number) => `${(x + ux * far * s + nx * far * n).toFixed(1)}px ${(y + uy * far * s + ny * far * n).toFixed(1)}px`;
    return `polygon(${at(-1, 0)},${at(1, 0)},${at(1, side)},${at(-1, side)})`;
  };
  const gap = Math.min(h * 0.035, 34);
  const slip = Math.min(w * 0.012, 16);
  const vars: Record<string, string> = {
    '--rift-x': `${x}px`,
    '--rift-y': `${y}px`,
    '--rift-r': `${box.width / 2}px`,
    '--rift-a': `${a}rad`,
    '--rift-up': half(1),
    '--rift-down': half(-1),
    '--rift-dx': `${(nx * gap + ux * slip).toFixed(1)}px`,
    '--rift-dy': `${(ny * gap + uy * slip).toFixed(1)}px`,
  };
  for (const k in vars) root.style.setProperty(k, vars[k]);
}
