import { cairn } from "@/components/pixel-art/sprites";
import { at, Lit } from "@/components/pixel-art/garden-scene";
import { LivingGarden } from "./living-garden";
import { readMyClosing } from "./my-closing";
import { readSignedIn } from "./signed-in";

/**
 * The garden across Home's head (garden-scene.tsx), standing on the window's top edge, living
 * through the year where the workspace is (living-garden.tsx), with a cairn that counts the day:
 * its base stone, and one stone more for each of `stones`, the My Day cards done today. A new
 * stone drops into place as it comes.
 */
export async function HomeGarden({ stones, blooms = 0 }: { stones: number; blooms?: number }) {
  // Both are read once per request, and Home's head has already asked for them.
  const [{ now }, { workspace }] = await Promise.all([readMyClosing(), readSignedIn()]);
  const [base, ...more] = cairn.stones ?? [];
  const stoneAt = ([from, to]: readonly [number, number]) => ({
    clipPath: `inset(${(from / 32) * 100}% 0 ${((32 - to) / 32) * 100}% 0)`,
  });

  return (
    <LivingGarden served={now.getTime()} timeZone={workspace.timeZone} blooms={blooms}>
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
    </LivingGarden>
  );
}
