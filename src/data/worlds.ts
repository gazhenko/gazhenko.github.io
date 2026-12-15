// Every featured project is a world, and so are the experience and education scenes that follow them. The site is one three.js space behind the page, and scrolling
// from one project to the next rebuilds that space from one world into the next.
// A world's type and colors live in src/styles/worlds.css, and its shape in the space lives in
// src/scripts/space/formations.ts. A project's world is its own id, or the `world` in its front matter.

export interface WorldMeta {
  /** The sky behind the space, top and bottom. The top is also the browser chrome color on phones. */
  sky: [string, string];
  /** How far the space steps back behind the reading on the project's page. Defaults to 0.55. */
  readDim?: number;
}

export const HOME = 'home';

export const worldMeta: Record<string, WorldMeta> = {
  home: { sky: ['#f1f5ea', '#e5ebdb'] },
  haze: { sky: ['#27323c', '#11161b'] },
  'ink-drift-tokyo': { sky: ['#ffffff', '#ffffff'] },
  'saltmoss-harbor': { sky: ['#2b7cae', '#1a5880'] },
  'slop-shop': { sky: ['#141c48', '#070a22'] },
  'game-dev-library': { sky: ['#11403a', '#081613'] },
  handheld: { sky: ['#1d1a2a', '#0c0b12'] },
  sower: { sky: ['#f4efe3', '#ebe3d0'] },
  betterdollar: { sky: ['#eef0e7', '#e1e5d6'] },
  // The book is drawn in lines of text, which compete with real paragraphs, so it steps further back.
  prosody: { sky: ['#171b28', '#0b0d14'], readDim: 0.8 },
  // Not projects: the scenes after them on the home page (src/components/Career.astro).
  experience: { sky: ['#1d4a7e', '#133660'] },
  education: { sky: ['#2f3a34', '#1c2420'] },
};

/** The home world after dark. */
export const homeDarkSky: [string, string] = ['#18211b', '#101712'];

/** The projects the home page scrolls through, in order. Each project page links to the next one. */
export const sequence = [
  'haze',
  'ink-drift-tokyo',
  'saltmoss-harbor',
  'slop-shop',
  'game-dev-library',
  'rp4-switch-tuning',
  'sower',
  'betterdollar',
  'prosody',
];

/** The world a project lives in: its own, a shared one named in its front matter, or home. */
export const worldOf = (id: string, world?: string) => {
  const w = world ?? id;
  return w in worldMeta ? w : HOME;
};
