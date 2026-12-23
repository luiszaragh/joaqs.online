/**
 * Pointing at a block of a drawing (components/Diagram.astro).
 *
 * The block turns gold, its wires and the blocks they lead to stay bright, and
 * its note opens beside it. One popup serves every drawing, so going from block
 * to block slides it instead of closing one and opening another.
 *
 * Astro's ClientRouter runs this file once per visit, so everything listens on
 * document and nothing is attached to a page. The note is the block's own
 * description, already in the page.
 */

type Side = 'right' | 'left' | 'below' | 'above';
interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const GAP = 14; // between a block and its note, --gap in Diagram.astro
const EDGE = 8; // the least distance to the edge of the window

let current: HTMLElement | null = null; // the block whose note is open
let dismissed: HTMLElement | null = null; // closed with Escape, pointer still on it
let tip: HTMLElement | null = null;
let timer = 0;
let frame = 0;
let seen = false; // the open block has been in view, so losing it closes the note
let pointer = ''; // what touched the page last: mouse, touch or pen

const blockAt = (t: EventTarget | null) => (t as Element | null)?.closest?.<HTMLElement>('[data-block]') ?? null;
const onTip = (t: EventTarget | null) => !!tip && tip.contains(t as Node | null);

// ---- where the note goes ----------------------------------------------------

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(n, high));

interface Spot {
  x: number;
  y: number;
  side: Side;
}

/**
 * Tries every side of the block, slid along it in steps as long as the two
 * still face each other, and keeps the place that hides the least of the other
 * blocks. A place that does not fit in `room` is not considered, so the note
 * never covers its own block. Returns null when no place fits.
 */
function findPlace(block: Box, w: number, h: number, room: Box, others: { box: Box; weight: number }[]): Spot | null {
  const FACING = 28;
  const STEPS = 12;
  const slide = (from: number, to: number, size: number) =>
    Array.from({ length: STEPS + 1 }, (_, i) => from - size + FACING + ((to - from + size - 2 * FACING) * i) / STEPS);
  const xs = slide(block.left, block.right, w);
  const ys = slide(block.top, block.bottom, h);

  // In order of preference: when two places are equally good, the first wins.
  const spots: Spot[] = [
    ...ys.map((y) => ({ x: block.right + GAP, y, side: 'right' as const })),
    ...xs.map((x) => ({ x, y: block.bottom + GAP, side: 'below' as const })),
    ...xs.map((x) => ({ x, y: block.top - GAP - h, side: 'above' as const })),
    ...ys.map((y) => ({ x: block.left - GAP - w, y, side: 'left' as const })),
  ];

  let best: Spot | null = null;
  let least = Infinity;
  for (const spot of spots) {
    const box = { left: spot.x, top: spot.y, right: spot.x + w, bottom: spot.y + h };
    if (box.left < room.left || box.right > room.right || box.top < room.top || box.bottom > room.bottom) continue;
    const hidden = others.reduce((sum, o) => sum + overlap(box, o.box) * o.weight, 0);
    // Beside the middle of the block looks calmest, so sliding away costs a little.
    const off = Math.abs(box.left + box.right - block.left - block.right) + Math.abs(box.top + box.bottom - block.top - block.bottom);
    const cost = hidden + off;
    if (cost < least) {
      best = spot;
      least = cost;
    }
  }
  return best;
}

function bars() {
  const css = getComputedStyle(document.documentElement);
  return { top: parseFloat(css.getPropertyValue('--bar-h')) || 0, bottom: parseFloat(css.getPropertyValue('--nav-h')) || 0 };
}

/** The part of the window between the top bar and the section list. */
function clearRoom(): Box {
  const { top, bottom } = bars();
  // The assistant stands beside the page on a wide window. A note stays off it.
  const chat = window.matchMedia('(min-width: 1180px)').matches && document.querySelector('[data-chat][open]');
  return {
    left: EDGE,
    top: top + EDGE,
    right: (chat ? chat.getBoundingClientRect().left : document.documentElement.clientWidth) - EDGE,
    bottom: window.innerHeight - bottom - EDGE,
  };
}

/** Is the middle of the block visible, in the window and in its scroll box? */
function inView(block: HTMLElement) {
  const r = block.getBoundingClientRect();
  const box = block.closest('.scroll')!.getBoundingClientRect();
  const room = clearRoom();
  const x = (r.left + r.right) / 2;
  const y = (r.top + r.bottom) / 2;
  return y > room.top && y < room.bottom && x > box.left && x < box.right;
}

function move() {
  if (!current || !tip) return;
  const block = current.getBoundingClientRect();
  const w = tip.offsetWidth;
  const h = tip.offsetHeight;
  // What the note may hide, dearest first: the blocks it is about, then the ones
  // in the same row, where the pointer is likely to go next.
  const others = [...current.closest('.diagram')!.querySelectorAll<HTMLElement>('[data-block]')]
    .filter((b) => b !== current)
    .map((b) => {
      const box = b.getBoundingClientRect();
      const sameRow = box.top < block.bottom && box.bottom > block.top;
      return { box, weight: b.dataset.lit ? 10 : sameRow ? 4 : 1 };
    });

  const whole = { left: EDGE, top: EDGE, right: document.documentElement.clientWidth - EDGE, bottom: window.innerHeight - EDGE };
  const spot = findPlace(block, w, h, clearRoom(), others) ??
    findPlace(block, w, h, whole, others) ?? // a very low window: the bars may be covered
    { x: clamp(block.left, whole.left, whole.right - w), y: clamp(block.bottom + GAP, whole.top, whole.bottom - h), side: 'below' };

  const across = spot.side === 'right' || spot.side === 'left';
  const at = across ? (block.top + block.bottom) / 2 - spot.y : (block.left + block.right) / 2 - spot.x;
  tip.dataset.side = spot.side;
  tip.style.setProperty('--x', `${Math.round(spot.x)}px`);
  tip.style.setProperty('--y', `${Math.round(spot.y)}px`);
  tip.style.setProperty('--at', `${Math.round(clamp(at, 14, (across ? h : w) - 16))}px`);
}

// ---- what lights up ----------------------------------------------------------

function unlight() {
  for (const el of document.querySelectorAll<HTMLElement>('.diagram [data-lit]')) delete el.dataset.lit;
  for (const el of document.querySelectorAll<HTMLElement>('.diagram[data-on]')) {
    delete el.dataset.on;
    delete el.dataset.arrives;
  }
}

function light(block: HTMLElement) {
  unlight();
  const diagram = block.closest<HTMLElement>('.diagram')!;
  void diagram.offsetWidth; // puts the marks back at their start before they run again
  const name = block.dataset.block!;
  const blocks = new Map([...diagram.querySelectorAll<HTMLElement>('[data-block]')].map((b) => [b.dataset.block!, b]));

  if (block.dataset.watches) for (const b of blocks.values()) b.dataset.lit = 'near';
  for (const wire of diagram.querySelectorAll<SVGElement>('.wire')) {
    const { from, to } = wire.dataset;
    if (from !== name && to !== name) continue;
    wire.dataset.lit = from === name ? 'out' : 'in';
    if (to === name) diagram.dataset.arrives = '';
    blocks.get(from === name ? to! : from!)!.dataset.lit = 'near';
  }
  block.dataset.lit = 'self';
  diagram.dataset.on = '';
}

// ---- opening and closing -------------------------------------------------------

function popup() {
  if (!tip?.isConnected) {
    // Changing page replaces the body, and the popup with it.
    tip = document.createElement('div');
    tip.className = 'diagram-tip';
    tip.popover = 'manual';
    // The block already has this text as its description.
    tip.setAttribute('aria-hidden', 'true');
    document.body.append(tip);
  }
  return tip;
}

function open(block: HTMLElement) {
  clearTimeout(timer);
  dismissed = null;
  if (block === current) return;
  const slides = current?.closest('.diagram') === block.closest('.diagram');
  current = block;
  seen = inView(block); // focus can open a block that is still being scrolled to
  light(block);

  const el = popup();
  el.textContent = document.getElementById(block.getAttribute('aria-describedby')!)!.textContent!.trim();
  el.toggleAttribute('data-still', !slides);
  if (!el.matches(':popover-open')) el.showPopover();
  move();
}

function close() {
  clearTimeout(timer);
  if (!current) return;
  current = null;
  unlight();
  if (tip?.isConnected && tip.matches(':popover-open')) tip.hidePopover();
}

function later(what: () => void, ms: number) {
  clearTimeout(timer);
  timer = window.setTimeout(what, ms);
}

// ---- pointer -----------------------------------------------------------------------

document.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return; // a finger or a pen taps, see click
  const block = blockAt(e.target);
  if (block !== dismissed) dismissed = null;
  if (onTip(e.target) || (block && block === current)) clearTimeout(timer);
  // A short wait: crossing a block on the way to somewhere else opens nothing.
  else if (block && !dismissed) later(() => open(block), current ? 90 : 50);
  // Focus holds its note open; a pointer passing by does not take it away.
  else if (current && !current.matches(':focus-visible')) later(close, 160);
  else clearTimeout(timer);
});

document.addEventListener('pointerout', (e) => {
  if (e.pointerType === 'mouse' && !e.relatedTarget && current) later(close, 160); // left the window
});

document.addEventListener('pointerdown', (e) => {
  pointer = e.pointerType;
  if (!blockAt(e.target) && !onTip(e.target)) close();
});

document.addEventListener('click', (e) => {
  const block = blockAt(e.target);
  if (!block) return;
  const byKey = e.detail === 0;
  if (block === current && (byKey || pointer !== 'mouse')) return close();
  open(block);
  if (!byKey && pointer !== 'mouse') block.scrollIntoView({ block: 'nearest', inline: 'nearest' });
});

// ---- keyboard ------------------------------------------------------------------------

document.addEventListener('focusin', (e) => {
  const block = blockAt(e.target);
  if (block?.matches(':focus-visible')) open(block);
  else if (!block) close();
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !current) return;
  dismissed = current;
  close();
});

// ---- the page moves ----------------------------------------------------------------------

document.addEventListener('scroll', () => {
  if (!current || frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    if (!current || !tip) return;
    if (inView(current)) seen = true;
    else if (seen) return close();
    tip.dataset.still = '';
    move();
  });
}, { capture: true, passive: true }); // capture: the box a drawing scrolls in does not bubble

window.addEventListener('resize', close);
document.addEventListener('astro:before-swap', close);
