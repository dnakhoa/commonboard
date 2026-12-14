/**
 * The koi pond at the foot of Home's rail: four koi that swim on their own, drawn one art pixel
 * per cell so they stay pixel art however they turn. Nothing here touches the page: the pond
 * keeps its fish, moves them a step at a time and paints them into `pixels` (RGBA, clear where
 * the water shows through), and koi-pond.tsx copies that onto a canvas between the water and the
 * banks (public/art/zen/garden/pond-water.svg and pond-bank.svg).
 */

/** The pond's size in art pixels, the same as its two drawn layers. */
export const POND_WIDTH = 86;
export const POND_HEIGHT = 112;

const W = POND_WIDTH;
const H = POND_HEIGHT;

// The water is a rounded rectangle (a superellipse) about this centre, as the art draws it.
const CX = 43;
const CY = 58;
const REACH_X = 40;
const REACH_Y = 52;
const ROUNDING = 2.4;

type Rgb = readonly [number, number, number];
type Point = [x: number, y: number];
/** A point on a koi's spine with the unit vector across its body there. */
type Joint = [x: number, y: number, acrossX: number, acrossY: number];

const OUTLINE: Rgb = [92, 110, 128];
const EYE: Rgb = [58, 63, 74];
const SHADOW: Rgb = [70, 105, 130];

/** Half the body's width at each joint from nose to tail, for the longest koi. */
const PROFILE = [1.5, 2.2, 2.7, 3.0, 3.0, 2.8, 2.5, 2.1, 1.7, 1.3, 1.0, 0.8, 0.8, 0.9];
const LONGEST = 27;

/**
 * Each koi: its length in art pixels, its two colours, where its patches sit (the joint, and
 * which side: -1, 0 for across the back, or 1) and how fast it swims.
 */
const KINDS: { length: number; body: Rgb; patch: Rgb; marks: Record<number, -1 | 0 | 1>; speed: number }[] = [
  { length: 27, body: [248, 245, 236], patch: [229, 143, 99], marks: { 1: 0, 2: 0, 5: 1, 6: 0, 9: -1, 10: 0 }, speed: 0.95 },
  { length: 23, body: [248, 245, 236], patch: [210, 96, 79], marks: { 0: 0, 1: 1, 4: -1, 5: 0, 8: 0 }, speed: 1.05 },
  { length: 20, body: [235, 160, 110], patch: [248, 245, 236], marks: { 3: 1, 6: 0, 7: -1 }, speed: 1.1 },
  { length: 15, body: [221, 122, 90], patch: [248, 245, 236], marks: { 2: 1, 6: -1 }, speed: 1.25 },
];

type Koi = {
  kind: (typeof KINDS)[number];
  x: number;
  y: number;
  /** Where it is heading, in radians. */
  heading: number;
  turn: number;
  /** Its wandering, and where its tail is in its beat. */
  wander: number;
  beat: number;
  /** Where its head has been, newest first: its body lies back along this. */
  trail: Point[];
  /** Steps left of the dart a ripple gives it. */
  dart: number;
  /** A slight lean to one side, so the koi circle rather than pace. */
  lean: number;
};

type Ring = { x: number; y: number; radius: number; life: number };

export type KoiPond = {
  /** The koi, their shadows and the ripples as RGBA, POND_WIDTH × POND_HEIGHT. */
  readonly pixels: Uint8ClampedArray;
  /** Where each koi's head is, in art pixels. */
  heads(): Point[];
  /** Move everything on by one step (the page takes a step every 80 ms). */
  step(): void;
  /** Paint the pond as it stands into `pixels`. */
  draw(): void;
  /**
   * Touch the water at a point, in art pixels: a ripple spreads, and the koi dart and come over
   * for a while. False, and nothing happens, when the point is not on the water.
   */
  touch(x: number, y: number): boolean;
};

/** Whether a point is on the water, `margin` art pixels or more in from its edge. */
export function onWater(x: number, y: number, margin = 0): boolean {
  return (
    Math.abs((x - CX) / (REACH_X - margin)) ** ROUNDING + Math.abs((y - CY) / (REACH_Y - margin)) ** ROUNDING < 1
  );
}

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

/** An angle brought into -π..π. */
function wrap(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

/**
 * A pond with its koi already swimming. The same `seed` gives the same swim, so a test can say
 * what it expects; the page seeds it from the clock so no two visits open on the same pond.
 */
export function createKoiPond(seed = 20261214): KoiPond {
  let state = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  const random = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };

  const pixels = new Uint8ClampedArray(W * H * 4);
  // Who owns each pixel: 0 water, a koi's number from 1, -1 its outline, -2 a fin.
  const owner = new Int8Array(W * H);
  const rings: Ring[] = [];
  let lure: { x: number; y: number; steps: number } | null = null;
  let tick = 0;

  const kois: Koi[] = KINDS.map((kind, n) => {
    const around = n * 1.7 + 0.6;
    return {
      kind,
      x: CX + Math.cos(around) * 18,
      y: CY + Math.sin(around) * 26,
      heading: around + 1.6,
      turn: 0,
      wander: random() * 6,
      beat: random() * 6,
      trail: [],
      dart: 0,
      lean: (n % 2 ? -1 : 1) * 0.012,
    };
  });

  function swim(koi: Koi, n: number) {
    koi.wander += (random() - 0.5) * 0.6;
    let want = Math.sin(koi.wander) * 0.07 + koi.lean;

    // Looking a body's length ahead: turn for the middle before the bank comes.
    const aheadX = koi.x + Math.cos(koi.heading) * 11;
    const aheadY = koi.y + Math.sin(koi.heading) * 11;
    if (!onWater(aheadX, aheadY, 9)) {
      const home = Math.atan2(
        CY + Math.sin(tick / 40 + n) * 14 - koi.y,
        CX + Math.cos(tick / 55 + n * 2) * 10 - koi.x,
      );
      want += clamp(wrap(home - koi.heading), 0.2) * 0.9;
    }

    // Keep apart: away from a koi that is close, and around one that is in the way.
    for (const other of kois) {
      if (other === koi) continue;
      const dx = koi.x - other.x;
      const dy = koi.y - other.y;
      const gap = Math.hypot(dx, dy);
      if (gap < 20) want += clamp(wrap(Math.atan2(dy, dx) - koi.heading), 0.2) * 0.45 * (1 - gap / 20);
      const inWayX = other.x - aheadX;
      const inWayY = other.y - aheadY;
      if (inWayX * inWayX + inWayY * inWayY < 90) {
        want -= clamp(wrap(Math.atan2(inWayY, inWayX) - koi.heading), 0.14) * 0.5;
      }
    }

    if (lure) {
      const dx = lure.x - koi.x;
      const dy = lure.y - koi.y;
      const far = Math.hypot(dx, dy);
      if (far > 5 && far < 60) want += clamp(wrap(Math.atan2(dy, dx) - koi.heading), 0.16) * 0.8;
    }

    // A koi turns smoothly, beats its tail faster through a turn, and glides between beats.
    koi.turn = clamp(koi.turn * 0.72 + want * 0.28, 0.2);
    koi.heading += koi.turn;
    koi.beat += 0.55 + Math.abs(koi.turn) * 2;
    if (koi.dart > 0) koi.dart -= 1;
    const pace = koi.kind.speed * (0.78 + 0.3 * Math.max(0, Math.sin(koi.beat * 0.5))) * (koi.dart > 0 ? 1.7 : 1);
    const nextX = koi.x + Math.cos(koi.heading) * pace;
    const nextY = koi.y + Math.sin(koi.heading) * pace;
    // The bank outranks everything else: a koi crowded toward the rim holds its place there
    // and turns hard for the middle, so no koi ever swims out from under the bank.
    if (onWater(nextX, nextY, 2)) {
      koi.x = nextX;
      koi.y = nextY;
    }
    if (!onWater(nextX, nextY, 5)) {
      koi.heading += clamp(wrap(Math.atan2(CY - koi.y, CX - koi.x) - koi.heading), 0.3);
    }
    koi.trail.unshift([koi.x, koi.y]);
    if (koi.trail.length > 60) koi.trail.pop();
  }

  /** The koi's joints from nose to tail, laid back along its trail, with the tail's wave. */
  function spine(koi: Koi): Joint[] {
    const count = PROFILE.length;
    const spacing = koi.kind.length / (count - 1);
    const points: Point[] = [[koi.x, koi.y]];
    let x = koi.x;
    let y = koi.y;
    let i = 1;
    let need = spacing;
    while (points.length < count) {
      const next = koi.trail[i];
      if (!next) {
        // No trail yet (the first steps): the rest of the body lies straight behind.
        x -= Math.cos(koi.heading) * spacing;
        y -= Math.sin(koi.heading) * spacing;
        points.push([x, y]);
        continue;
      }
      const dx = next[0] - x;
      const dy = next[1] - y;
      const length = Math.hypot(dx, dy);
      if (length >= need && length > 0) {
        x += (dx / length) * need;
        y += (dy / length) * need;
        points.push([x, y]);
        need = spacing;
      } else {
        need -= length;
        [x, y] = next;
        i += 1;
      }
    }

    const sway = ((0.9 + Math.abs(koi.turn) * 7) * koi.kind.length) / LONGEST;
    const joints: Joint[] = [[koi.x, koi.y, -Math.sin(koi.heading), Math.cos(koi.heading)]];
    for (let s = 1; s < count; s++) {
      // The body's direction here runs from the joint behind to the one ahead (the one ahead
      // already carries its wave, which is what lets the wave travel down the body).
      const ahead = joints[s - 1];
      const behind = points[Math.min(s + 1, count - 1)];
      const alongX = ahead[0] - behind[0];
      const alongY = ahead[1] - behind[1];
      const length = Math.hypot(alongX, alongY) || 1;
      const acrossX = -alongY / length;
      const acrossY = alongX / length;
      const wave = sway * (s / (count - 1)) ** 1.6 * Math.sin(koi.beat - s * 0.6);
      joints.push([points[s][0] + acrossX * wave, points[s][1] + acrossY * wave, acrossX, acrossY]);
    }
    return joints;
  }

  /** A filled disc of one colour, owned by `id` (a fin, -2, lets a little water through). */
  function disc(cx: number, cy: number, radius: number, colour: Rgb, id: number) {
    for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
      for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        if (dx * dx + dy * dy > radius * radius) continue;
        const at = (y * W + x) * 4;
        pixels[at] = colour[0];
        pixels[at + 1] = colour[1];
        pixels[at + 2] = colour[2];
        pixels[at + 3] = id < 0 ? 205 : 255;
        owner[y * W + x] = id;
      }
    }
  }

  function draw() {
    pixels.fill(0);
    owner.fill(0);
    const spines = kois.map(spine);
    const count = PROFILE.length;

    // Each koi's shadow on the pond floor, a little down and to the right.
    kois.forEach((koi, n) => {
      const scale = koi.kind.length / LONGEST;
      for (let s = 0; s < count; s++) {
        const radius = PROFILE[s] * scale;
        const cx = spines[n][s][0] + 2;
        const cy = spines[n][s][1] + 3;
        for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
          for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
            if (x < 0 || y < 0 || x >= W || y >= H || !onWater(x, y, 1)) continue;
            const dx = x + 0.5 - cx;
            const dy = y + 0.5 - cy;
            if (dx * dx + dy * dy > radius * radius) continue;
            const at = (y * W + x) * 4;
            pixels[at] = SHADOW[0];
            pixels[at + 1] = SHADOW[1];
            pixels[at + 2] = SHADOW[2];
            pixels[at + 3] = 46;
          }
        }
      }
    });

    kois.forEach((koi, n) => {
      const { kind } = koi;
      const joints = spines[n];
      const scale = kind.length / LONGEST;
      const id = n + 1;
      // Fins are the body's colour washed out, so they read as thin.
      const fin: Rgb = [
        Math.round((kind.body[0] + 510) / 3),
        Math.round((kind.body[1] + 510) / 3),
        Math.round((kind.body[2] + 510) / 3),
      ];

      // The tail: two lobes that open as they leave the body.
      const tail = joints[count - 1];
      const beforeTail = joints[count - 2];
      const tailLength = Math.hypot(tail[0] - beforeTail[0], tail[1] - beforeTail[1]) || 1;
      const outX = (tail[0] - beforeTail[0]) / tailLength;
      const outY = (tail[1] - beforeTail[1]) / tailLength;
      for (let t = 0; t < 3; t++) {
        const open = (0.5 + t * 0.85) * scale;
        const along = t * 1.3 * scale;
        for (const side of [-1, 1]) {
          disc(
            tail[0] + outX * along + tail[2] * open * side,
            tail[1] + outY * along + tail[3] * open * side,
            1.05 * scale,
            fin,
            -2,
          );
        }
      }

      // A fin on each side, behind the shoulder.
      const shoulder = joints[4];
      const back = joints[5];
      const reach = (PROFILE[4] + 0.5) * scale;
      for (const side of [-1, 1]) {
        disc(
          (shoulder[0] + back[0]) / 2 + shoulder[2] * reach * side,
          (shoulder[1] + back[1]) / 2 + shoulder[3] * reach * side,
          1.15 * scale,
          fin,
          -2,
        );
      }

      // The body from the tail forward, so the head lies on top, with its patches.
      for (let s = count - 3; s >= 0; s--) {
        const joint = joints[s];
        const radius = PROFILE[s] * scale;
        disc(joint[0], joint[1], radius, kind.body, id);
        const mark = kind.marks[s];
        if (mark !== undefined) {
          disc(
            joint[0] + joint[2] * mark * radius * 0.6,
            joint[1] + joint[3] * mark * radius * 0.6,
            mark === 0 ? radius * 0.92 : radius * 0.7,
            kind.patch,
            id,
          );
        }
      }

      const head = joints[0];
      for (const side of [-1, 1]) {
        const x = Math.floor(head[0] + Math.cos(koi.heading) * 0.4 + head[2] * side * 1.3 * scale);
        const y = Math.floor(head[1] + Math.sin(koi.heading) * 0.4 + head[3] * side * 1.3 * scale);
        if (x >= 0 && y >= 0 && x < W && y < H && owner[y * W + x] === id) {
          const at = (y * W + x) * 4;
          pixels[at] = EYE[0];
          pixels[at + 1] = EYE[1];
          pixels[at + 2] = EYE[2];
        }
      }
    });

    // A soft outline wherever a koi's body meets the water.
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const cell = y * W + x;
        if (owner[cell]) continue;
        const beside =
          (x > 0 && owner[cell - 1] > 0) ||
          (x < W - 1 && owner[cell + 1] > 0) ||
          (y > 0 && owner[cell - W] > 0) ||
          (y < H - 1 && owner[cell + W] > 0);
        if (!beside) continue;
        const at = cell * 4;
        pixels[at] = OUTLINE[0];
        pixels[at + 1] = OUTLINE[1];
        pixels[at + 2] = OUTLINE[2];
        pixels[at + 3] = 235;
        owner[cell] = -1;
      }
    }

    // Ripples: rings that widen and fade, drawn only on open water.
    for (const ring of rings) {
      const dots = Math.max(8, Math.round(ring.radius * 5));
      for (let d = 0; d < dots; d++) {
        const angle = (d / dots) * 2 * Math.PI;
        const x = Math.round(ring.x + Math.cos(angle) * ring.radius);
        const y = Math.round(ring.y + Math.sin(angle) * ring.radius * 0.72);
        if (x < 0 || y < 0 || x >= W || y >= H || owner[y * W + x] || !onWater(x, y, 3)) continue;
        const at = (y * W + x) * 4;
        pixels[at] = 255;
        pixels[at + 1] = 255;
        pixels[at + 2] = 255;
        pixels[at + 3] = Math.round(230 * ring.life);
      }
    }
  }

  function step() {
    tick += 1;
    kois.forEach(swim);
    for (let i = rings.length - 1; i >= 0; i--) {
      rings[i].radius += 0.32;
      rings[i].life -= 0.035;
      if (rings[i].life <= 0) rings.splice(i, 1);
    }
    // Now and then a koi breaks the surface.
    if (tick % 34 === 0) {
      const koi = kois[Math.floor(random() * kois.length)];
      rings.push({ x: koi.x, y: koi.y, radius: 1.5, life: 1 });
    }
    if (lure && --lure.steps <= 0) lure = null;
  }

  function touch(x: number, y: number): boolean {
    if (!onWater(x, y, 2)) return false;
    rings.push({ x, y, radius: 1, life: 1 }, { x, y, radius: 3.5, life: 0.8 });
    lure = { x, y, steps: 60 };
    for (const koi of kois) koi.dart = 10;
    return true;
  }

  // Let the koi find their places and lay their trails before anyone sees them.
  for (let i = 0; i < 80; i++) step();
  draw();

  return { pixels, heads: () => kois.map((koi) => [koi.x, koi.y]), step, draw, touch };
}
