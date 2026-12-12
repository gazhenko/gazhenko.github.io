# gazhenko.dev

My personal site. Built with [Astro](https://astro.build) and deployed to GitHub Pages by
`.github/workflows/deploy.yml` on every push to `master`.

```sh
pnpm install
pnpm dev       # http://localhost:4321
pnpm build     # static site in dist/
pnpm check     # type check
```

Needs Node 22.23.4 or newer (`.node-version` pins 24 for the deploy).

## The space

The whole site sits in front of one three.js scene, a cloud of points fixed behind every page. Each
featured project is a world: a shape the points take, the way they move, a sky, and the project's own
type and colors. The home page is a run of scenes, one per project, and as the edge between two scenes
passes the middle of the window the points fly from one world into the next while the words step back.
Moving to another page keeps the same canvas (Astro's client router), and the space flies to the new
page's world on its own.

Text, links and images are ordinary HTML on top. Without WebGL or JavaScript each part of the page
paints its world's flat background instead, and with reduced motion one world fades into the next
rather than flying.

- `src/data/worlds.ts`: each world's sky, the order the home page runs through, and `worldOf()`, which
  gives a project its world (its own id, or `world:` in its front matter).
- `src/styles/worlds.css`: each world's type, colors and shapes, written as `[data-world='<id>']`.
  The header, footer and every scene carry a `data-world`, and they never nest.
- `src/scripts/space/index.ts`: reads the scenes on the page and maps the scroll to the two worlds the
  space is between, and how far. Also handles page changes, the first assembly, and the pointer.
- `src/scripts/space/engine.ts`: the renderer, the sky and the points.
- `src/scripts/space/formations.ts`: where every point rests in each world, with its color, size and
  kind. `src/scripts/space/shaders.ts` moves each kind of point the way its world moves.

A scene is any element with `data-scene` and `data-world`. Optional: `data-space` shows a variant of
the world behind it (`pad` is home without the table, for full-width text), and `data-dim` sets how far
the space steps back behind long reading.

To give a project a world:

1. Add it to `worldMeta` in `src/data/worlds.ts`, and to `sequence` if it belongs on the home page.
2. Add a formation in `formations.ts` (a builder, plus its entries in `worldIndex`, `additive` and
   `fog`) and a branch with the same number in `move()` in `shaders.ts`.
3. Add a block to `worlds.css`: the tokens, the title, and whatever the stage needs. Copy the nearest
   world and change it.

Worlds are composed for a wide window with the words on the left, so keep the shape right of center.
On a phone the space raises each world into the top of the screen and the words follow below it; a
world taller than most sets its own `--lead` in `worlds.css`.

Game links go to [Clanker Studios](https://www.clankerstudios.com), not to GitHub.

## Adding things

- **A project:** add a Markdown file to `src/content/projects/` and its images to
  `src/assets/projects/<slug>/`. The frontmatter is checked by `src/content.config.ts`.
  `kind` picks the section on the home page (`game`, `handheld`, `app` or `tool`), and `weight` orders it.
- **A post:** add a Markdown file to `src/content/writing/`. It shows up on /writing and in `/feed.xml`.
- **A woodworking build:** add a Markdown file to `src/content/woodworking/`, images in
  `src/assets/woodworking/<slug>/`.
- **The "now" note** on the home page lives in `src/data/now.ts`.
