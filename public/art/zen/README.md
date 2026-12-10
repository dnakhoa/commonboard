# Zen pixel art

A small set of hand-drawn 32×32 pixel-art sprites for the calm moments of the
interface: empty states, loading, sign-in, confirmations. They are plain SVGs
(one `<rect>` per run of pixels, `shape-rendering="crispEdges"`), so they stay
crisp at any size and scale like normal images.

## The set

| File | Sprite | Made for |
|---|---|---|
| `cairn.svg` | Balanced stones | Empty states, quiet loading moments |
| `enso.svg` | Brush-drawn circle | The unfinished, open practice — reflections, drafts |
| `lotus.svg` | Lotus and lily pads | Calm confirmations |
| `torii.svg` | Torii gate | A threshold — sign-in and first-run screens |
| `tea.svg` | Tea bowl with steam | A pause, or the done column |
| `bamboo.svg` | Two bamboo stalks | Boards, sidebars, dividers |
| `bonsai.svg` | Potted bonsai | A tended, living board |
| `koi.svg` | Koi with ripples | Activity and gentle motion |

## Usage

```html
<img src="/art/zen/cairn.svg" alt="" width="128" height="128" />
```

In React, import the path directly or reference it from `public`. Scale with
CSS; the crisp pixel edges hold at any size. The sprites share one muted
palette (stone, moss, water, clay, ink) defined in the generator, so anything
drawn later will match.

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
palette, so a typo fails loudly instead of shipping a bent sprite.
