# Zen pixel art

A small set of hand-drawn 32×32 pixel-art sprites for the calm moments of the
interface: empty states, loading, sign-in, confirmations. They are plain SVGs
(one `<rect>` per run of pixels, `shape-rendering="crispEdges"`), so they stay
crisp at any size and scale like normal images.

## The set

| File | Sprite | Made for |
|---|---|---|
| `cairn.svg` | Balanced stones | Empty states, quiet loading moments |
| `enso.svg`, `enso-dark.svg` | Brush-drawn circle (light ink for dark mode) | The unfinished, open practice — reflections, drafts |
| `lotus.svg` | Lotus on its pad | Calm confirmations |
| `torii.svg` | Torii gate | A threshold — sign-in and first-run screens |
| `tea.svg` | Tea bowl with steam (steam in `<g class="steam">`) | A pause, or the done column |
| `bamboo.svg` | Two bamboo stalks | Boards, sidebars, dividers |
| `bonsai.svg` | Potted bonsai | A tended, living board |
| `cloud.svg` | Cream cloud with a sand underside | The sky, drifting |
| `bird.svg` | Small bird in flight (wing in `<g class="wing">`) | The sky, a flap of life |
| `koi.svg` | Koi from above, with ripples | Activity and gentle motion |

## The garden (`garden/`)

The scene across Home's head is bigger pixel art in the same palette, plus a few colours of its
own (capital letters in the generator's palette: far mountains, hills, blossom, pine, the sun and
the moon). Each file is drawn one character per pixel in a text grid under
[`scripts/pixel-art/garden/`](../../../../scripts/pixel-art/garden), and rendered as one `<path>`
per colour, `shape-rendering="crispEdges"`.

| File | Size | What it is |
|---|---|---|
| `garden/far.svg` | 480×80 | Far mountains with snow: the scene's back layer |
| `garden/hills.svg` | 480×80 | Green hills, in front of the mist |
| `garden/front.svg` | 480×80 | The ground: sand, the pond, pine, cherry, lantern and rocks (the landing page) |
| `garden/ground.svg` | 480×80 | The same ground without its cherry, for Home |
| `garden/tree-*.svg` | 68×53 | Home's tree: cherry in spring, pōhutukawa in summer, maple in autumn, bare in winter |
| `garden/frost.svg` | 480×80 | Frost over the ground, the pine and the shrubs, for a winter morning |
| `garden/sand.svg` | 480×80 | Where the ground is open sand: the mask a raked ripple is cut to |
| `garden/grove.svg` | 44×64 | The bamboo grove; Home clips it into three bands that lean in the wind |
| `garden/sun.svg` | 42×42 | The sun, morning and day (low at dusk) |
| `garden/moon.svg`, `-half`, `-gibbous`, `-full` | 16×16 | The moon, in the sun's place at night and in the dark theme; Home shows tonight's phase |
| `garden/tui*.svg`, `heron*.svg`, `hedgehog*.svg`, `dragonfly*.svg` | small | Home's visitors, two drawings or more each |
| `garden/lantern-row.svg`, `matariki.svg`, `pumpkin.svg`, `pohutukawa-small.svg` | small | What stands in Home's garden on a few days a year; `-lights` is laid over two of them after dark |
| `garden/path-ground.svg`, `path-stones.svg`, `path-stones-down.svg` | tiles | Look back's path: its ground, and its stones across and down |
| `garden/koi-a.svg`, `garden/koi-b.svg` | 6×3 | Two small koi that cross the pond |
| `garden/lantern.svg` | 10×17 | A stone lantern on its own: Tuesday, on Look back's path |
| `garden/vignette.svg` | 96×40 | Three stepping stones, for My Day with nothing picked |
| `garden/pond-water.svg` | 86×112 | The koi pond's water, fading out at its rim; the koi swim over it |
| `garden/pond-bank.svg` | 86×112 | The pond's banks, lily pads and blossom branch, drawn over the koi |

The three 480×80 layers stack into one scene; everything else is placed on it in art pixels by
[`garden-scene.tsx`](../../../../src/components/pixel-art/garden-scene.tsx) and, on Home,
[`living-garden.tsx`](../../../../src/app/(workspace)/living-garden.tsx). One art pixel is 2px on a
phone and 3px from `md` up, so every edge stays sharp. The scene is static files, so it stays out
of the page's HTML and the JavaScript bundle.

## The icons (`icons/`)

The small pictures across the app, in the same palette, drawn in text grids under
[`scripts/pixel-art/icons/`](../../../../scripts/pixel-art/icons) and rendered like the garden.
They replaced the 3D emoji, so the app has one art style. Show them with `<PixelIcon>`
([`pixel-icon.tsx`](../../../../src/components/pixel-art/pixel-icon.tsx)), which sizes them at a
whole number of pixels per art pixel: 2 inside the window, 3 on the sky.

| File | Size | Where |
|---|---|---|
| `icons/tea.svg` | 16×16 | Close the day, the evening nudge, This evening |
| `icons/box.svg` | 16×16 | Someday, and a board's Not doing |
| `icons/sprout.svg` | 16×16 | A card in Someday, in its panel |
| `icons/leaf.svg` | 16×16 | A year ago today |
| `icons/feel-*.svg` | 16×16 | The five feelings: calm, good, tired, meh, stressed |
| `icons/lantern-small.svg`, `-lit.svg` | 7×8 | My Day's lanterns, one per card picked |
| `icons/raked-sand.svg` | 40×12 | Nothing in progress and nothing waiting |
| `icons/search.svg` | 16×16 | A magnifying glass: Search |
| `icons/calendar.svg` | 16×16 | A desk calendar: Calendar |
| `icons/list.svg` | 16×16 | Three rows: List |
| `icons/plus.svg` | 16×16 | Adding a card |
| `icons/logo.svg` | 16×16 | A red torii: the CommonBoard mark, on its accent tile (`LogoMark`) |
| `icons/frog.svg`, `icons/turtle.svg` | 16×16 | The pond's visitors |
| `icons/cat.svg` | 16×16 | A napping cat |
| `icons/wind-chime.svg` | 16×16 | A glass wind chime |
| `icons/mushrooms.svg` | 16×16 | Two mushrooms |
| `icons/snowflake.svg`, `icons/raindrop.svg` | 16×16 | Winter and rainy weather |
| `icons/star.svg` | 16×16 | A four-point star, for the night sky |
| `icons/checkbox.svg`, `icons/checkbox-checked.svg` | 16×16 | An empty and a ticked checkbox |
| `icons/drag-handle.svg` | 16×16 | Six dots, for dragging a card |
| `icons/paper-boat.svg` | 16×16 | A paper boat: copying a day as text |
| `icons/plus-light.svg` | 16×16 | A cream plus, for the accent button |
| `icons/boards.svg` | 16×16 | Four panes: Boards |
| `icons/dots.svg` | 16×16 | Three dots: a menu |
| `icons/x.svg`, `icons/check.svg`, `icons/minus.svg` | 16×16 | Close, confirm, remove |
| `icons/chevron-*.svg`, `icons/arrow-*.svg` | 16×16 | Section and direction arrows |
| `icons/play.svg`, `icons/pause.svg`, `icons/stop.svg` | 16×16 | The focus timer |
| `icons/sun.svg`, `icons/moon.svg`, `icons/timer.svg` | 16×16 | Morning, evening, a duration |
| `icons/file*.svg`, `icons/copy.svg`, `icons/upload.svg`, `icons/printer.svg` | 16×16 | Files and attachments |
| `icons/trash.svg`, `icons/archive.svg` | 16×16 | Deleting, archiving |
| `icons/external-link.svg`, `icons/link.svg`, `icons/eye.svg` | 16×16 | Links and viewing |
| `icons/repeat.svg`, `icons/settings.svg`, `icons/filter.svg` | 16×16 | Repeating, settings, filtering |
| `icons/list-checks.svg`, `icons/template.svg` | 16×16 | Checklists, card templates |
| `icons/circle-dot.svg`, `icons/hash.svg`, `icons/type.svg` | 16×16 | Choice, number and text fields |
| `icons/bold.svg`, `icons/italic.svg` | 16×16 | Note formatting |
| `icons/person.svg`, `icons/people.svg` | 16×16 | Assigning, sharing |
| `icons/tag.svg`, `icons/bookmark.svg`, `icons/pencil.svg` | 16×16 | Labels, saved for later, editing |
| `icons/calendar-x.svg`, `icons/maximize.svg` | 16×16 | Clearing a date, expanding the focus room |
| `icons/volume.svg`, `icons/volume-x.svg` | 16×16 | Sound on and off |
| `icons/enter.svg`, `icons/clipboard.svg` | 16×16 | The enter key, copying a list |
| `icons/x-light.svg`, `icons/check-light.svg`, `icons/plus-light.svg` | 16×16 | Cream glyphs for statically dark surfaces (accent buttons, the night card) |
| `icons/bloom-*.svg` | 12×12 | The week's blooms in Home's garden bed, one for each My Day card finished |
| `icons/bamboo-small.svg`, `pine-small.svg`, `cairn-small.svg` | 16×16 | Thursday, Saturday and Sunday on Look back's path |
| `icons/spout-up/-mid/-down.svg` | 40×28 | The bamboo spout that tips on Close the day |

Day closed draws the 32×32 `tea.svg` at 3px, and Close the day the garden's `moon.svg`.

## Usage

```html
<img src="/art/zen/cairn.svg" alt="" width="128" height="128" />
```

In React, import the path directly or reference it from `public`. Scale with
CSS; the crisp pixel edges hold at any size. The sprites share one muted
palette (stone, moss, water, clay, ink) defined in the generator, so anything
drawn later will match.

## Dark mode and motion

Filled sprites read on a dark background as they are: their ink outline sinks into it. The ensō
is all ink, so it has a twin, `enso-dark.svg`, with light ink; a sprite opts in with `darkInk`.
Solid-ink glyph icons (PixelIcon's `SOLID_INK` set) instead carry a `glyph-ink` class that
inverts their ink where the surface turns dark: the dark theme everywhere, and the dusk and night
sky via the `sky` prop (see `globals.css`).

A sprite's `layers` put chosen pixels in a named `<g>` so CSS can move that part alone: the tea's
steam is `g.steam`. Pixel art keeps its edges only when it moves in whole pixels: animate with
`steps()` timing and integer `translate` values, never a smooth rotate or a fractional scale.

## Editing and regenerating

The source of truth is [`scripts/pixel-art.mjs`](../../../../scripts/pixel-art.mjs):
each sprite is an ASCII grid, one character per pixel, over a shared palette.
Symmetric sprites (cairn, lotus, torii) define only their left half and are
mirrored; the ensō is drawn parametrically (a circle with a gap whose stroke
thickens like a brush). Edit the grid, then regenerate:

```bash
node scripts/pixel-art.mjs
```

To eyeball a change before committing, render a contact sheet PNG anywhere:

```bash
node scripts/pixel-art.mjs --preview /tmp/zen-sheet.png
```

The generator validates every row's width and every character against the
palette, so a typo fails loudly instead of shipping a bent sprite. The garden's
grids are edited the same way, in their text files; the generator checks each
one's width and height too.

Sprites marked `inline` are also written to
`src/components/pixel-art/sprites.ts`, the module the app draws them from
without a network fetch (an all-ink `darkInk` sprite adds its light-ink twin,
`ensoDark`). Never edit that module or an SVG here by hand: `npm test` checks
that every committed file is exactly what the generator writes, and that every
SVG here comes from a grid in it.
