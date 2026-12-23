/**
 * The home page: one section at a time, locked in place. DECISIONS.md #65.
 *
 * Scrolling pushes against the wheel. Let go early and it springs back; push
 * past the limit and it turns one handle and the next section arrives. Arrow
 * and Page keys, a swipe and the section list do the same. A section taller
 * than the screen scrolls normally first.
 *
 * Nothing here runs without scripts: the page is then an ordinary document.
 */
import * as badges from './badges';
import { calm } from './theme';
import { ONE, busy, hold, release, spin, strain, turn, vars } from './wheel';

const root = document.documentElement;
const LAST = 7;
/** How far a visitor has to push: about two notches of a mouse wheel. */
const PUSH = 190;

let stage: HTMLElement | null = null;
let k = 0;
let force = 0;
let lastSize = 0;
let lastTime = 0;
let letGo = 0;

export const mounted = () => stage !== null;
export const current = () => k;

const remember = () => {
  try {
    sessionStorage.setItem('section', String(k));
  } catch {
    /* coming back then starts at the top */
  }
};

/** From the first scroll on, the wheel stands at the side and stays there. */
export const aside = () => {
  if (root.dataset.aside === undefined) root.dataset.aside = '';
};

/** Fits the name into the text column for when the wheel has moved aside. */
export function measure() {
  if (!stage) return;
  const [l, r] = stage.querySelectorAll<HTMLElement>('.w');
  const sec = stage.querySelector<HTMLElement>('.sec')!;
  const col = sec.querySelector<HTMLElement>('.in')!.offsetWidth;
  const left = parseFloat(getComputedStyle(sec).paddingLeft);
  if (!l.offsetWidth) return;
  const gap = l.offsetHeight * 0.2;
  const f = Math.min(1, col / (l.offsetWidth + r.offsetWidth + gap));
  stage.style.setProperty('--f', f.toFixed(4));
  stage.style.setProperty('--tl', `${left - l.offsetLeft}px`);
  stage.style.setProperty('--tr', `${left + (l.offsetWidth + gap) * f - r.offsetLeft}px`);
}

function paint(smooth = true) {
  root.dataset.at = String(k);
  const nav = document.querySelector<HTMLElement>('[data-nav]')!;
  for (const a of nav.querySelectorAll<HTMLElement>('[data-k]')) {
    if (Number(a.dataset.k) === k) {
      a.setAttribute('aria-current', 'true');
      nav.scrollTo({
        left: a.offsetLeft - nav.clientWidth / 2 + a.offsetWidth / 2,
        behavior: smooth && !calm.matches ? 'smooth' : 'instant',
      });
    } else a.removeAttribute('aria-current');
  }
  stage!.querySelector<HTMLElement>('.home')!.inert = k !== 0;
  for (const s of stage!.querySelectorAll<HTMLElement>('.sec')) s.inert = Number(s.dataset.s) !== k;
}

/** Shows a section at once, without the entrance. Used when arriving from another page. */
export function mount(at: number) {
  stage = document.querySelector<HTMLElement>('.stage');
  if (!stage) return;
  k = at;
  force = 0;
  hold(0);
  if (k > 0) {
    aside();
    stage.querySelector(`[data-s="${k}"]`)?.classList.add('on');
  }
  stage.querySelector('.home')?.classList.add('cut-name');
  paint(false);
  measure();
  remember();
  badges.mount();
  badges.arrive(false);
}

export function unmount() {
  stage = null;
}

/** The part of the page that is open right now, when it is taller than the screen. */
function scrollable(dir: number) {
  const s = k > 0 ? stage!.querySelector<HTMLElement>('.sec.on') : null;
  if (!s || s.scrollHeight <= s.clientHeight + 2) return null;
  const more = dir > 0 ? s.scrollTop + s.clientHeight < s.scrollHeight - 2 : s.scrollTop > 2;
  return more ? s : null;
}

export function go(to: number, level = 0.62) {
  if (!stage) return;
  aside();
  if (to === k) {
    spin();
    return;
  }
  const dir = to > k ? 1 : -1;
  const old = stage.querySelector<HTMLElement>('.sec.on');
  const next = stage.querySelector<HTMLElement>(`[data-s="${to}"]`);
  let n = (((to - k) % 8) + 8) % 8;
  if (n > 4) n -= 8;
  if (Math.abs(to - k) === 1) n = dir;
  k = to;
  force = 0;
  clearTimeout(letGo);
  hold(calm.matches ? 120 : 860);
  vars({ '--dir': dir });
  if (old) {
    old.classList.remove('on', 'go');
    old.classList.add('out');
    setTimeout(() => old.classList.remove('out'), 260);
  }
  turn(n, ONE, level);
  if (next) {
    next.scrollTop = 0;
    next.classList.remove('out', 'go');
    // The title lands halfway down the screen first, then moves up to make room.
    const title = next.querySelector<HTMLElement>('h2')!;
    let y = title.offsetHeight / 2;
    for (let e: HTMLElement | null = title; e && e !== stage; e = e.offsetParent as HTMLElement | null) y += e.offsetTop;
    next.style.setProperty('--mid', `${stage.clientHeight / 2 - y}px`);
    void next.offsetWidth;
    next.classList.add('on', 'go');
  }
  paint();
  remember();
  settle(next);
  setTimeout(() => badges.arrive(true), calm.matches ? 0 : 700);
}

/**
 * Moves focus with the section, so a screen reader announces it and Tab goes on
 * from there. Left alone when the visitor is busy in the assistant.
 */
function settle(next: HTMLElement | null) {
  if (document.activeElement?.closest('[data-chat]')) return;
  const to = next?.querySelector<HTMLElement>('h2') ?? stage;
  if (next) to?.setAttribute('tabindex', '-1');
  to?.focus({ preventScroll: true });
}

/** `s` is how far the visitor has pushed, 1 being enough. True when it gave way. */
function shove(s: number) {
  const dir = Math.sign(s);
  if (dir > 0) aside();
  if (k + dir < 0 || k + dir > LAST) {
    if (!calm.matches) strain(dir * Math.min(0.35, Math.abs(s) * 0.4));
    return false;
  }
  if (Math.abs(s) >= 1) {
    go(k + dir);
    return true;
  }
  if (!calm.matches) strain(dir * (1 - (1 - Math.abs(s)) ** 1.6));
  return false;
}

const relax = () => {
  force = 0;
  release();
};

export function onWheel(e: WheelEvent) {
  if (e.ctrlKey) return;
  const d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 300 : 1);
  if (!d) return;
  if (scrollable(Math.sign(d)) && !busy()) return;
  e.preventDefault();
  // A trackpad keeps sending ever smaller pushes after the fingers have left.
  const now = performance.now();
  const size = Math.abs(d);
  const tail = now - lastTime < 140 && size < lastSize * 0.985;
  lastTime = now;
  lastSize = size;
  if (busy() || (tail && !force)) return;
  if (Math.sign(d) !== Math.sign(force)) force = 0;
  force += d;
  clearTimeout(letGo);
  if (!shove(force / PUSH)) letGo = window.setTimeout(relax, 240);
}

let startX = 0;
let startY = 0;
let spent = true;

export function onTouchStart(e: TouchEvent) {
  // The section list scrolls sideways by itself, and a slider is not a swipe.
  spent = Boolean((e.target as Element).closest('[data-nav], [data-bar]')) || e.touches.length > 1;
  startX = e.touches[0].clientX;
  startY = e.touches[0].clientY;
}

export function onTouchMove(e: TouchEvent) {
  const y = e.touches[0].clientY;
  const d = startY - y;
  if (spent || Math.abs(e.touches[0].clientX - startX) > Math.abs(d)) return;
  if (scrollable(Math.sign(d))) {
    startY = y;
    return;
  }
  if (e.cancelable) e.preventDefault();
  if (busy()) return;
  if (shove(d / (window.innerHeight * 0.2))) spent = true;
}

export function onTouchEnd() {
  if (!spent) relax();
  spent = true;
}

export function onKey(e: KeyboardEvent): boolean {
  if (e.key === 'Home') return go(0, 1), true;
  if (e.key === 'End') return go(LAST, 1), true;
  const dir = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1, ' ': e.shiftKey ? -1 : 1 }[e.key];
  if (!dir) return false;
  if (e.key === ' ' && (e.target as Element).closest('button, a')) return false;
  const s = scrollable(dir);
  if (s) {
    s.scrollBy({ top: dir * (e.key.startsWith('Arrow') ? 60 : s.clientHeight * 0.8), behavior: calm.matches ? 'instant' : 'smooth' });
    return true;
  }
  if (!busy() && k + dir >= 0 && k + dir <= LAST) go(k + dir);
  return true;
}
