import { cairn } from "@/components/pixel-art/sprites";
import { at, GardenScene, Lit } from "@/components/pixel-art/garden-scene";

/**
 * The garden across Home's head (garden-scene.tsx), standing on the window's top edge, with a
 * cairn that counts the day: its base stone, and one stone more for each of `stones`, the My Day
 * cards done today. A new stone drops into place as it comes.
 */
export function HomeGarden({ stones }: { stones: number }) {
  const [base, ...more] = cairn.stones ?? [];
  const stoneAt = ([from, to]: readonly [number, number]) => ({
    clipPath: `inset(${(from / 32) * 100}% 0 ${((32 - to) / 32) * 100}% 0)`,
  });

  return (
    <div aria-hidden="true" className="zs">
      <GardenScene>
        <span style={at(437, 41, 32, 32)}>
          {base && (
            <span className="absolute inset-0" style={stoneAt(base)}>
              <Lit name="cairn" day="cairn" width={32} height={32} className="relative block size-full" />
            </span>
          )}
          {more.slice(0, stones).map((stone) => (
            <span key={stone[0]} className="zs-stone-new absolute inset-0" style={stoneAt(stone)}>
              <Lit name="cairn" day="cairn" width={32} height={32} className="relative block size-full" />
            </span>
          ))}
        </span>
      </GardenScene>
    </div>
  );
}
