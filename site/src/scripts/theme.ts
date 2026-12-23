/**
 * The one place theme state changes. DECISIONS.md #65.
 *
 * Four modes. Light, Dark and System are choices; Adaptive follows the
 * visitor's own clock and is what a first visit gets. localStorage 'theme'
 * holds the choice; nothing stored means Adaptive.
 *
 * <html data-mode> is the choice, <html data-palette> the colours it leads to
 * right now. The inline script in BaseLayout sets both before first paint with
 * the same table as below; keep the two in step.
 */

export type Mode = 'light' | 'dark' | 'system' | 'adaptive';
export type Palette = 'morning' | 'day' | 'evening' | 'night';

const root = document.documentElement;
const dark = window.matchMedia('(prefers-color-scheme: dark)');
export const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Hour each phase begins. All four sit on the wheel's three-hour marks. */
const PHASES: readonly [Palette, number][] = [
  ['morning', 6],
  ['day', 9],
  ['evening', 18],
  ['night', 21],
];

export const mode = (): Mode => (root.dataset.mode as Mode) || 'adaptive';

const phaseAt = (hour: number) => {
  let i = 3;
  PHASES.forEach(([, from], k) => {
    if (hour >= from) i = k;
  });
  return i;
};

export function palette(m: Mode = mode()): Palette {
  if (m === 'light') return 'day';
  if (m === 'dark') return 'night';
  if (m === 'system') return dark.matches ? 'night' : 'day';
  return PHASES[phaseAt(new Date().getHours())][0];
}

/** Buttons and the readout in the top bar. */
export function paint() {
  for (const b of document.querySelectorAll<HTMLElement>('[data-mode-set]')) {
    b.setAttribute('aria-pressed', String(b.dataset.modeSet === mode()));
  }
  const out = document.querySelector<HTMLElement>('[data-readout]');
  if (!out) return;
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const bold = document.createElement('b');
  const m = mode();
  if (m === 'adaptive') {
    const i = phaseAt(new Date().getHours());
    const [next, hour] = PHASES[(i + 1) % 4];
    const then = document.createElement('span');
    then.className = 'then';
    then.textContent = `, then ${next}`;
    bold.textContent = cap(PHASES[i][0]);
    out.replaceChildren(bold, ` until ${String(hour).padStart(2, '0')}:00`, then);
  } else {
    bold.textContent = cap(m);
    out.replaceChildren(bold, m === 'system' ? `, now ${palette() === 'night' ? 'dark' : 'light'}` : ' always');
  }
}

/**
 * Puts the current palette on the page. When the colours really change, `turn`
 * gives the wheel its turn and returns how long until it locks; the new
 * colours then spread out from the hub on that beat.
 */
export function refresh(turn?: () => number) {
  const next = palette();
  if (root.dataset.palette === next) return paint();

  const apply = () => {
    // Read again: another choice may have been made while the wheel was turning.
    root.dataset.palette = palette();
    paint();
  };
  const wait = turn ? turn() : 0;
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  };
  if (calm.matches || document.hidden || !turn || !doc.startViewTransition) {
    window.setTimeout(apply, calm.matches ? 0 : wait);
    return;
  }
  window.setTimeout(() => {
    const hub = document.querySelector('.wheel')!.getBoundingClientRect();
    root.style.setProperty('--ox', `${hub.x + hub.width / 2}px`);
    root.style.setProperty('--oy', `${hub.y + hub.height / 2}px`);
    root.dataset.relight = '';
    doc.startViewTransition!(apply).finished.finally(() => delete root.dataset.relight);
  }, Math.max(0, wait - 20));
}

export function choose(m: Mode, turn?: () => number) {
  root.dataset.mode = m;
  try {
    if (m === 'adaptive') localStorage.removeItem('theme');
    else localStorage.setItem('theme', m);
  } catch {
    /* private mode: works for this visit, just not remembered */
  }
  refresh(turn);
}

/**
 * Every third hour the wheel turns one handle, and four of those marks also
 * change the light. A laptop that slept through a mark catches up on waking.
 */
export function schedule(onMark: () => number) {
  let mark = Math.floor(new Date().getHours() / 3);
  let timer = 0;
  const check = () => {
    const now = new Date();
    const m = Math.floor(now.getHours() / 3);
    if (m !== mark && !document.hidden) {
      mark = m;
      if (palette() === root.dataset.palette) {
        onMark();
        paint();
      } else refresh(onMark);
    }
    const next = new Date(now);
    next.setHours((m + 1) * 3, 0, 1, 0);
    window.clearTimeout(timer);
    timer = window.setTimeout(check, next.getTime() - now.getTime());
  };
  check();
  document.addEventListener('visibilitychange', () => !document.hidden && check());
  dark.addEventListener('change', () => mode() === 'system' && refresh(onMark));
}
