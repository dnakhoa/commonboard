import { cairn, type PixelRun, type PixelSprite as Sprite } from "./sprites";

/**
 * A sprite from scripts/pixel-art.mjs drawn inline, so CSS can move its parts: a layer's runs sit
 * in <g class="pixel-<layer>"> (the tea's steam is .pixel-steam). Size it at a whole multiple of
 * 32px, or its pixel edges blur.
 */
export function PixelSprite({ sprite, className }: { sprite: Sprite; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" shapeRendering="crispEdges" aria-hidden="true" focusable="false" className={className}>
      <Runs runs={sprite.runs} />
      {Object.entries(sprite.layers).map(([layer, runs]) => (
        <g key={layer} className={`pixel-${layer}`}>
          <Runs runs={runs} />
        </g>
      ))}
    </svg>
  );
}

function Runs({ runs }: { runs: readonly PixelRun[] }) {
  return runs.map(([x, y, width, fill]) => <rect key={`${x}-${y}`} x={x} y={y} width={width} height={1} fill={fill} />);
}

/**
 * The cairn, its stones set down one at a time, bottom first, when it first shows: one copy of
 * the sprite per stone, each cut to that stone's rows and dropped two pixels on its own delay.
 */
export function SettlingCairn({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`relative block flex-none ${className}`}>
      {(cairn.stones ?? []).map(([from, to], i) => (
        <span
          key={from}
          className="pixel-stone absolute inset-0"
          style={{
            clipPath: `inset(${(from / 32) * 100}% 0 ${((32 - to) / 32) * 100}% 0)`,
            animationDelay: `${i * 0.45}s`,
          }}
        >
          <PixelSprite sprite={cairn} className="block size-full" />
        </span>
      ))}
    </span>
  );
}
