/**
 * The certification badges ride a ring that keeps turning. DECISIONS.md #66.
 *
 * One number, --r, is the ring's angle; home.css works out every badge's place,
 * size and strength from it. The ring slows as a badge reaches the front, so
 * each can be read. Pointing at a certification brings its badge forward,
 * dragging turns the ring by hand, and a button stops it for good, because
 * something that moves by itself has to be stoppable.
 */
import { calm } from './theme';

const SECTION = '2';

let ring: HTMLElement | null = null;
let count = 3;
let gap = 120; // degrees between two badges
let r = 0;
let fling = 0;
let target: number | null = null;
let held = false;
let stopped = false;
let drag: { x: number; r: number; t: number } | null = null;
let dragged = 0;
let frame = 0;
let last = 0;

const open = () => document.documentElement.dataset.at === SECTION;
const place = () => ring?.style.setProperty('--r', r.toFixed(2));
/** The shortest way round from here to `to`. */
const way = (to: number) => ((((to - r) % 360) + 540) % 360) - 180;

function step(now: number) {
  frame = 0;
  if (!ring?.isConnected || !open() || document.hidden) return;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!drag) {
    const still = held || stopped || calm.matches;
    if (target !== null || (still && Math.abs(fling) < 8)) {
      const to = target ?? Math.round(r / gap) * gap;
      if (stopped && Math.abs(way(to)) < 0.05) return place(); // stopped and in place: rest
      r += way(to) * (1 - Math.exp(-dt * 8));
      fling = 0;
    } else {
      const front = Math.cos((r * count * Math.PI) / 180);
      r += dt * (still ? fling : 35 - 23 * front + fling);
      fling *= Math.exp(-dt * 2.6);
    }
  }
  place();
  run();
}

function run() {
  if (frame || !open()) return;
  if (calm.matches && !drag) {
    if (target !== null) r += way(target);
    return place();
  }
  frame = requestAnimationFrame(step);
}

function drop() {
  if (!drag) return;
  drag = null;
  run();
}

export function mount() {
  const el = document.querySelector<HTMLElement>('[data-ring]');
  if (!el || el === ring) return;
  ring = el;
  const items = [...el.children] as HTMLElement[];
  count = items.length;
  gap = 360 / count;
  const face = (li: HTMLElement | undefined) => {
    target = li ? -items.indexOf(li) * gap : null;
    run();
  };
  const li = (e: Event) => items.find((x) => x.contains(e.target as Node));

  el.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    // Over a badge the ring only waits; it would slide away from the pointer.
    held = true;
    face((e.target as Element).tagName === 'IMG' ? undefined : li(e));
  });
  el.addEventListener('pointerleave', () => {
    held = false;
    face(undefined);
  });
  el.addEventListener('focusin', (e) => (e.target as Element).matches(':focus-visible') && face(li(e)));
  el.addEventListener('focusout', () => face(undefined));

  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    drag = { x: e.clientX, r, t: performance.now() };
    dragged = 0;
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!e.buttons) return drop(); // let go somewhere this could not see
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) < 6 && !dragged) return;
    if (!dragged) el.setPointerCapture(e.pointerId);
    dragged = dx;
    const now = performance.now();
    const next = drag.r + dx * 0.45;
    fling = Math.max(-420, Math.min(420, ((next - r) / Math.max(8, now - drag.t)) * 1000));
    drag.t = now;
    r = next;
    place();
  });
  // The end of a drag is not a click on a badge. A key press (detail 0) always is.
  el.addEventListener(
    'click',
    (e) => {
      if (dragged && e.detail) e.preventDefault();
      dragged = 0;
    },
    true,
  );
  el.addEventListener('dragstart', (e) => e.preventDefault());

  const button = document.querySelector<HTMLButtonElement>('[data-ring-stop]');
  const label = () => {
    if (button) button.textContent = stopped ? 'Turn again' : 'Stop turning';
  };
  button?.addEventListener('click', () => {
    stopped = !stopped;
    label();
    run();
  });
  label();
  place();
}

/** Called whenever a section arrives. The ring spins in, then settles into its pace. */
export function arrive(moving: boolean) {
  if (!open()) return;
  last = performance.now();
  target = null;
  held = false;
  drag = null;
  if (moving && !calm.matches && !stopped) {
    r = -200;
    fling = 420;
  }
  run();
}

// On the document: the pointer can leave the ring before the button is let go.
document.addEventListener('pointerup', drop);
document.addEventListener('pointercancel', drop);

document.addEventListener('visibilitychange', () => {
  last = performance.now();
  if (!document.hidden) run();
});
