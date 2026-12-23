/**
 * Joins the parts that stay on screen: wheel, top bar, section list, sound.
 *
 * Astro's ClientRouter swaps pages without a reload, so this runs once per
 * visit. What belongs to one page is attached in `arrive`.
 */
import { sections } from '../data/sections';
import * as adapt from './adapt';
import * as opening from './opening';
import * as sound from './sound';
import * as stage from './stage';
import * as theme from './theme';
import { ONE, hold, spin, turn } from './wheel';

const root = document.documentElement;
const home = () => root.dataset.page === 'home';
const turnOnce = () => {
  adapt.stop();
  hold(0);
  return spin(ONE, 0.8);
};

/** Where to land on the home page: a fragment, the place left behind, or the top. */
function landing(returning: boolean) {
  const slug = location.hash.slice(1);
  if (slug) {
    // Honoured, then tidied away (DECISIONS.md #56). The router keeps its own
    // notes in history.state, so that is passed through.
    history.replaceState(history.state, '', location.pathname + location.search);
    return Math.max(0, sections.findIndex((s) => s.slug === slug));
  }
  if (!returning) return 0;
  try {
    return Number(sessionStorage.getItem('section') ?? 0) || 0;
  } catch {
    return 0;
  }
}

function arrive(returning: boolean) {
  theme.paint();
  if (home()) {
    stage.mount(landing(returning));
    return;
  }
  stage.unmount();
  root.dataset.aside = ''; // it stands at the side here, so Home keeps it there
  delete root.dataset.at;
  for (const a of document.querySelectorAll<HTMLElement>('[data-nav] a')) {
    if (a.dataset.slug === root.dataset.section) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  }
  try {
    sessionStorage.setItem('entered', '1'); // the opening is for arriving, not for coming back
  } catch {
    /* nothing to remember it with */
  }
}

// ---- first load ----------------------------------------------------------

root.dataset.js = '';
sound.start();
const how = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
arrive(how?.type === 'reload' || how?.type === 'back_forward');
theme.schedule(turnOnce);
if (opening.playing()) opening.begin(() => stage.measure());
root.dataset.ready = ''; // last, so the inline script in BaseLayout steps in if any of this failed

// ---- moving between pages --------------------------------------------------

let back = false;
let moved = false;

document.addEventListener('astro:before-preparation', (e) => {
  adapt.stop();
  back = (e as Event & { navigationType?: string }).navigationType === 'traverse';
});

// A title travels only between places the visitor can see. One that is off
// screen would fly in from far away, so it just changes with the page.
document.addEventListener('astro:after-preparation', () => {
  for (const el of document.querySelectorAll<HTMLElement>('main [data-astro-transition-scope]')) {
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) el.style.viewTransitionName = 'none';
  }
});

/** The next page came with another security policy, so it needs a real load. */
let stale = false;
const policy = (page: Document) =>
  page.querySelector('meta[http-equiv="content-security-policy" i]')?.getAttribute('content');

document.addEventListener('astro:before-swap', (e) => {
  const change = e as Event & { newDocument: Document; to: URL; swap: () => void };
  // The browser keeps the policy of the page the visit began on. After a deploy
  // that changed it, the new page's scripts would be blocked in here.
  stale = policy(change.newDocument) !== policy(document);
  if (stale) {
    change.swap = () => {};
    return;
  }

  // The router replaces <html>'s attributes. These belong to the visit.
  const next = change.newDocument.documentElement;
  for (const name of ['mode', 'palette', 'js', 'ready', 'aside', 'asking'] as const) {
    if (root.dataset[name] !== undefined) next.dataset[name] = root.dataset[name];
  }
});

document.addEventListener('astro:after-swap', () => {
  if (stale) {
    // The router has set the address by now. With a fragment, replace() would
    // only scroll.
    if (back || location.hash) location.reload();
    else location.replace(location.href);
    return;
  }
  moved = true;
  arrive(back);
});

document.addEventListener('astro:page-load', () => {
  if (stale) return;
  countView();
  stage.measure();
  if (moved) turn(back ? -1 : 1, ONE, 0.62);
  moved = false;
});

// ---- input -------------------------------------------------------------------

/** Zoomed in with two fingers: moving around is then the browser's job. */
const zoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;

const elsewhere = (t: EventTarget | null) => (t as Element | null)?.closest?.('[data-chat], input, textarea, select');

document.addEventListener('wheel', (e) => {
  if (adapt.cutting() && !e.ctrlKey) return e.preventDefault();
  if (!home() || elsewhere(e.target)) return;
  if (opening.playing()) opening.onWheel(e);
  else stage.onWheel(e);
}, { passive: false });

document.addEventListener('touchstart', (e) => {
  if (!home() || elsewhere(e.target)) return;
  if (opening.playing()) opening.onTouchStart(e);
  else stage.onTouchStart(e);
}, { passive: true });

document.addEventListener('touchmove', (e) => {
  if (adapt.cutting() && e.touches.length === 1) return void (e.cancelable && e.preventDefault());
  if (!home() || elsewhere(e.target) || zoomed()) return;
  if (opening.playing()) opening.onTouchMove(e);
  else stage.onTouchMove(e);
}, { passive: false });

document.addEventListener('touchend', () => home() && !opening.playing() && stage.onTouchEnd());

/** A key kept down on the wheel clicks it again and again. */
let held = false;
const SCROLLS = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'];

document.addEventListener('keydown', (e) => {
  held = e.repeat;
  if (adapt.cutting() && SCROLLS.includes(e.key)) return e.preventDefault();
  if (!home() || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || elsewhere(e.target)) return;
  if (opening.playing() ? opening.onKey(e) : stage.onKey(e)) e.preventDefault();
});

// Capture, so a section link is handled here before the router sees it.
document.addEventListener('click', (e) => {
  const t = e.target as Element;
  if (home() && opening.playing()) return opening.onClick(t);
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

  const set = t.closest<HTMLElement>('[data-mode-set]');
  if (set) return theme.choose(set.dataset.modeSet as theme.Mode, turnOnce);

  if (t.closest('.hub')) return adapt.hit(e.timeStamp, held && e.detail === 0);
  if (t.closest('a, button')) adapt.stop();

  const link = t.closest<HTMLAnchorElement>('[data-nav] a, a[href^="/#"]');
  if (link && home() && stage.mounted()) {
    const slug = new URL(link.href).hash.slice(1) || 'top';
    const k = sections.findIndex((s) => s.slug === slug);
    if (k >= 0) {
      e.preventDefault();
      stage.go(k, 1);
    }
    return;
  }

  const copy = t.closest<HTMLButtonElement>('[data-copy]');
  if (copy) void copyText(copy);
}, true);

// The assistant takes the wheel's place, so on the first screen the name makes
// room as it does for the first scroll.
document.addEventListener('chat:toggle', () => {
  adapt.stop();
  if (home() && root.dataset.asking !== undefined) stage.aside();
});

let waiting = 0;
document.addEventListener('chat:wait', (e) => {
  clearInterval(waiting);
  if (!(e as CustomEvent<boolean>).detail) return;
  turn(1, ONE, 0);
  waiting = window.setInterval(() => {
    if (root.dataset.asking !== undefined) turn(1, ONE, 0);
  }, 860);
});

window.addEventListener('resize', () => stage.measure());
void document.fonts?.ready.then(() => stage.measure());

async function copyText(button: HTMLButtonElement) {
  const note = document.querySelector<HTMLElement>('[data-copy-note]');
  try {
    await navigator.clipboard.writeText(button.dataset.copy ?? '');
    if (!note) return;
    const before = note.dataset.before ?? note.textContent ?? '';
    note.dataset.before = before;
    note.textContent = 'Copied.';
    setTimeout(() => (note.textContent = before), 1800);
  } catch {
    // Refused. The address is on screen and can still be selected.
  }
}

// ---- the view counter (DECISIONS.md #62) -------------------------------------
//
// One GET per page that counts the view, then a heartbeat that only says "I am
// still here". If every heartbeat counted, a tab left open overnight would
// read as two thousand visits.

let beat = 0;
let numbers: { total: number; live: number } | null = null;

function showNumbers() {
  const box = document.querySelector<HTMLElement>('[data-viewcount]');
  if (!box || !numbers) return; // stays hidden until there is something true to show
  box.querySelector('[data-views-total]')!.textContent = numbers.total.toLocaleString('en');
  box.querySelector('[data-views-live]')!.textContent = String(numbers.live);
  box.hidden = false;
}

async function ping(counted: boolean) {
  try {
    const r = await fetch(`/api/views${counted ? '?count=1' : ''}`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    const data = await r.json();
    if (typeof data.total !== 'number' || typeof data.live !== 'number') return;
    numbers = data;
    showNumbers();
  } catch {
    // Offline, blocked, or the endpoint is unhappy: the page does not mention it.
  }
}

function schedule() {
  clearInterval(beat);
  if (!document.hidden) beat = window.setInterval(() => ping(false), 30_000);
}

function countView() {
  showNumbers();
  void ping(true);
  schedule();
}

document.addEventListener('visibilitychange', () => {
  schedule();
  if (!document.hidden) void ping(false);
});
