// Runs the space behind the site. Each page is a run of scenes, and each scene carries a world. As the
// edge between two scenes passes the middle of the window, the space rebuilds itself from the first
// world into the second, and the words of both scenes step back while it does.
//
// The canvas survives moving between pages (Astro's client router keeps it), so this module runs once
// per visit and picks up each new page on astro:page-load. Arriving on a page in a different world,
// the space flies from the old world into the new one on its own.
import { HOME, homeDarkSky, worldMeta } from '../../data/worlds';
import type { Space } from './engine';

interface Box {
  el: HTMLElement;
  /** The scene's world, for its colors and the browser chrome. */
  world: string;
  /** What the space shows behind it: its world, or a variant named in data-space. */
  space: string;
  top: number;
  bottom: number;
  dim: number;
  vis: number;
  scene: boolean;
}

const canvas = document.getElementById('space') as HTMLCanvasElement | null;
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const darkScheme = matchMedia('(prefers-color-scheme: dark)');
const finePointer = matchMedia('(pointer: fine)');

let space: Space | null = null;
let boxes: Box[] = [];
let vh = window.innerHeight;
let raf = 0;
let clock = 0;
let last = 0;
let dirty = true;
let shown = '';
/** A move the space makes on its own: assembling on arrival, or flying to a new page's world. */
let tween: { from: string; to: string; start: number; dur: number; arrive: boolean } | null = null;
/** After a move, the last stretch into wherever the scroll has put the space, eased instead of snapped. */
let settle: { from: string; to: string; mix: number } | null = null;
let arrived = 1;
const pointer: [number, number] = [9, 9];

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* ---------- Reading the page ---------- */

function measure() {
  const y = window.scrollY;
  vh = window.innerHeight;
  const scenes = [...document.querySelectorAll<HTMLElement>('[data-scene]')];
  const prev = new Map(boxes.map((b) => [b.el, b.vis]));
  boxes = scenes.map((el) => {
    const r = el.getBoundingClientRect();
    const world = el.dataset.world && el.dataset.world in worldMeta ? el.dataset.world : HOME;
    return {
      el,
      world,
      space: el.dataset.space ?? world,
      top: r.top + y,
      bottom: r.bottom + y,
      dim: Number(el.dataset.dim ?? 0),
      vis: prev.get(el) ?? 1,
      scene: true,
    };
  });
  if (!boxes.length) {
    // A page without scenes is one world from top to bottom.
    const body = document.body;
    const world = body.dataset.pageWorld && body.dataset.pageWorld in worldMeta ? body.dataset.pageWorld : HOME;
    boxes = [
      {
        el: body,
        world,
        space: body.dataset.pageSpace ?? world,
        top: 0,
        bottom: document.documentElement.scrollHeight,
        dim: Number(body.dataset.pageDim ?? 0.5),
        vis: 1,
        scene: false,
      },
    ];
  }
  dirty = true;
}

/** Where the scroll puts the space: between scene a and scene b, `mix` of the way across. */
function sample(y: number) {
  const mid = y + vh / 2;
  const half = vh * 0.3;
  const last = boxes.length - 1;
  for (let k = 0; k < last; k++) {
    const edge = boxes[k + 1].top;
    if (mid < edge - half) return { a: k, b: k, mix: 0, mid };
    if (mid <= edge + half) return { a: k, b: k + 1, mix: (mid - (edge - half)) / (2 * half), mid };
  }
  return { a: last, b: last, mix: 0, mid };
}

/** The space dims behind long reading, once you're past the top of a scene that asks for it. */
const dimOf = (b: Box, mid: number) => b.dim * smooth(b.top + vh * 0.2, b.top + vh * 0.9, mid);
/**
 * A gentle vertical drift, so the space moves with the page, slower than the words. It's zero when a
 * scene's top is at the top of the window, where each world is composed to sit, and rises as you read on.
 */
const driftOf = (b: Box, mid: number) => Math.max(-0.6, Math.min(1.2, (mid - (b.top + vh / 2)) / vh)) * 0.9;

function setVisibility(mid: number) {
  const gl = root.classList.contains('gl');
  const half = vh * 0.3;
  boxes.forEach((b, k) => {
    if (!b.scene) return;
    let v = 1;
    if (gl) {
      if (k > 0) v *= smooth(b.top, b.top + half, mid);
      if (k < boxes.length - 1) v *= 1 - smooth(boxes[k + 1].top - half, boxes[k + 1].top, mid);
    }
    if (Math.abs(v - b.vis) > 0.003 || (v === 1 && b.vis !== 1)) {
      b.vis = v;
      b.el.style.setProperty('--vis', v.toFixed(3));
    }
  });
}

/* ---------- Browser chrome ---------- */

let themed = '';
function setTheme(world: string) {
  if (world === themed) return;
  themed = world;
  const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
  for (const m of metas) {
    const dark = m.media.includes('dark') || (!m.media && darkScheme.matches);
    m.content = world === HOME && dark ? homeDarkSky[0] : (worldMeta[world] ?? worldMeta.home).sky[0];
  }
}

/* ---------- The loop ---------- */

function step(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const still = reduced.matches;
  if (!still) clock += dt;

  const y = window.scrollY;
  const s = sample(y);
  setVisibility(s.mid);

  const A = boxes[s.a];
  const B = boxes[s.b];
  const lead = s.mix < 0.5 ? A : B;
  let from = A.space;
  let to = B.space;
  let mix = s.mix;
  let arrive = 1;
  setTheme(lead.world);
  if (tween) {
    const p = Math.min(1, (now - tween.start) / tween.dur);
    // Scrolled away early in the first assembly: the points are still mostly scattered, so they can
    // simply head for the new world instead.
    if (tween.from === 'scatter' && p < 0.45 && lead.space !== tween.to) tween.to = lead.space;
    from = tween.from;
    to = tween.to;
    mix = p;
    // Arriving on a page in another world, its words wait for the world, as they do on the scroll.
    // So do the words of a scene the space hasn't caught up with yet.
    if (tween.to !== lead.space) arrive = 0;
    else if (tween.arrive) arrive = smooth(0.35, 0.75, p);
    if (p >= 1) {
      // Scrolled somewhere else on the way: carry on there rather than jump.
      if (lead.space !== tween.to) tween = { from: tween.to, to: lead.space, start: now, dur: 1000, arrive: true };
      else {
        tween = null;
        settle = { from: A.space, to: B.space, mix: lead === A ? 0 : 1 };
      }
    }
    dirty = true;
  } else if (settle) {
    if (settle.from !== A.space || settle.to !== B.space) settle = null;
    else {
      settle.mix += (s.mix - settle.mix) * (1 - Math.exp(-dt * 6));
      if (Math.abs(settle.mix - s.mix) < 0.004) settle = null;
      else {
        mix = settle.mix;
        dirty = true;
      }
    }
  }
  shown = mix < 0.5 ? from : to;
  // Words step back quickly rather than vanish; they come back on the move's own curve.
  if (arrive < arrived) arrive = Math.max(arrive, arrived - dt * 6);
  if (Math.abs(arrive - arrived) > 0.002 || (arrive === 1 && arrived !== 1)) {
    arrived = arrive;
    root.style.setProperty('--arrive', arrive.toFixed(3));
  }

  if (!space) return;
  // With reduced motion, only draw when something changed.
  if (still && !dirty) return;
  dirty = false;
  space.frame({
    from,
    to,
    mix,
    time: still ? 12 : clock,
    dim: dimOf(A, s.mid) * (1 - s.mix) + dimOf(B, s.mid) * s.mix,
    pointer,
    // Before the first move, and after the pointer leaves the window, it's parked far off screen.
    pointerAmt: finePointer.matches && !still && pointer[0] < 2 ? 1 : 0,
    drift: driftOf(A, s.mid) * (1 - s.mix) + driftOf(B, s.mid) * s.mix,
    reduce: still,
  });
}

function tick(now: number) {
  raf = requestAnimationFrame(tick);
  step(now);
}

function start() {
  if (raf) return;
  last = performance.now();
  raf = requestAnimationFrame(tick);
}

function stop() {
  cancelAnimationFrame(raf);
  raf = 0;
}

/* ---------- Starting the space ---------- */

// Base.astro's head checks for WebGL2 before the first paint and marks <html class="space">, so a
// phone can lay out each scene's window onto its world from the start.
const spaceOk = root.classList.contains('space');

function resize() {
  measure();
  if (space && canvas) space.resize(canvas.clientWidth, canvas.clientHeight);
}

async function boot() {
  if (!canvas || !spaceOk) return;
  const { Space } = await import('./engine');
  const small = window.innerWidth < 700 || (navigator.hardwareConcurrency ?? 8) <= 4;
  try {
    space = new Space(canvas, small ? 12000 : 24000, darkScheme.matches);
  } catch {
    return;
  }
  resize();
  // The first world assembles out of scattered points.
  measure();
  const s = sample(window.scrollY);
  const lead = s.mix < 0.5 ? boxes[s.a] : boxes[s.b];
  tween = { from: 'scatter', to: lead.space, start: performance.now(), dur: reduced.matches ? 500 : 2400, arrive: false };
  step(performance.now());
  root.classList.add('gl');
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    stop();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    dirty = true;
    start();
  });
}

/* ---------- Pages ---------- */

let counter: HTMLElement | null = null;

function onPage() {
  measure();
  counterObserver.disconnect();
  stopCounter();
  shownTokens = '';
  counter = document.querySelector<HTMLElement>('[data-token-counter]');
  if (counter) counterObserver.observe(counter);
  dirty = true;
}

// The new page is in place. The router has copied its <html> attributes over ours, so put the space's
// classes back; then, if the page lives in another world, fly there, holding the words back until the
// world has arrived.
function onSwap() {
  if (spaceOk) root.classList.add('space');
  if (!space) return;
  root.classList.add('gl');
  measure();
  settle = null;
  const s = sample(window.scrollY);
  const target = (s.mix < 0.5 ? boxes[s.a] : boxes[s.b]).space;
  if (shown === 'scatter') {
    tween = { from: 'scatter', to: target, start: performance.now(), dur: reduced.matches ? 400 : 1800, arrive: false };
  } else if (shown && shown !== target) {
    tween = { from: shown, to: target, start: performance.now(), dur: reduced.matches ? 400 : 1300, arrive: true };
    arrived = 0;
    root.style.setProperty('--arrive', '0');
  } else {
    tween = null;
    arrived = 1;
    root.style.removeProperty('--arrive');
  }
  dirty = true;
}

document.addEventListener('astro:page-load', onPage);
document.addEventListener('astro:after-swap', onSwap);

window.addEventListener('scroll', () => (dirty = true), { passive: true });
window.addEventListener('resize', () => {
  resize();
  dirty = true;
});
new ResizeObserver(() => measure()).observe(document.body);
window.addEventListener(
  'pointermove',
  (e) => {
    pointer[0] = (e.clientX / window.innerWidth) * 2 - 1;
    pointer[1] = 1 - (e.clientY / window.innerHeight) * 2;
  },
  { passive: true },
);
document.documentElement.addEventListener('pointerleave', () => {
  pointer[0] = 9;
  pointer[1] = 9;
});
darkScheme.addEventListener('change', () => {
  space?.setDark(darkScheme.matches);
  themed = '';
  dirty = true;
});
reduced.addEventListener('change', () => (dirty = true));
document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

/* ---------- Slop Shop's counter: a big number that measures nothing ---------- */

const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'];
const short = (n: number) => {
  let u = 0;
  while (n >= 1000 && u < UNITS.length - 1) {
    n /= 1000;
    u++;
  }
  if (u === 0) return String(Math.floor(n));
  return n.toFixed(n < 10 ? 2 : n < 100 ? 1 : 0) + UNITS[u];
};

let tokens = 0;
let rate = 1420;
let tokenClock = 0;
let shownTokens = '';
let counterFrame: number | null = null;

function stopCounter() {
  if (counterFrame !== null) cancelAnimationFrame(counterFrame);
  counterFrame = null;
  tokenClock = 0;
}

// Only animate the counter while it's on screen. A layout read on every
// frame can otherwise force the browser to flush the scene's style changes.
const counterObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (entry.target !== counter) continue;
    if (!entry.isIntersecting) stopCounter();
    else if (counterFrame === null) counterFrame = requestAnimationFrame(burn);
  }
});

function burn(now: number) {
  if (!counter?.isConnected) return stopCounter();
  counterFrame = requestAnimationFrame(burn);
  const dt = tokenClock ? Math.min(0.2, (now - tokenClock) / 1000) : 0;
  tokenClock = now;
  tokens += rate * dt;
  rate *= 1 + 0.015 * dt;
  const text = short(tokens);
  if (text !== shownTokens) counter.textContent = shownTokens = text;
}
document.addEventListener('pointerdown', (e) => {
  if (!(e.target as Element).closest?.("[data-world='slop-shop']")) return;
  tokens += rate * (2 + Math.random() * 3);
  rate *= 1.07;
});

/* ---------- Go ---------- */

measure();
start();
const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
if (idle) idle(() => void boot(), { timeout: 800 });
else setTimeout(() => void boot(), 120);
