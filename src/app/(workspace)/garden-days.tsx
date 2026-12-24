import { Art, at, Lit } from "@/components/pixel-art/garden-scene";
import type { GardenDay } from "@/lib/home/garden-days";
import { Fireworks } from "./garden-fireworks";

/**
 * What stands in Home's garden on a few days a year (lib/home/garden-days.ts has the dates): paper
 * lanterns strung from the pine to the gate, with fireworks after dark, Matariki's stars, a pumpkin by the stone lantern, and
 * a small pōhutukawa in a pot, dressed. What gives light does so from dusk, as the lantern does.
 */
export const GARDEN_DAYS: Record<GardenDay, React.ReactNode> = {
  "new-year": (
    <>
      <Fireworks />
      <Lit name="lantern-row" width={72} height={15} style={at(301, 36, 72, 15)} />
      <Art name="garden/lantern-row-lights" width={72} height={15} className="zs-glow-lamp" style={at(301, 36, 72, 15)} />
    </>
  ),
  matariki: <Art name="garden/matariki" width={26} height={16} className="lg-matariki" style={at(336, 4, 26, 16)} />,
  pumpkin: <Lit name="pumpkin" width={11} height={10} style={at(355, 58, 11, 10)} />,
  pohutukawa: (
    <>
      <Lit name="pohutukawa-small" width={15} height={21} style={at(406, 47, 15, 21)} />
      <Art
        name="garden/pohutukawa-small-lights"
        width={15}
        height={21}
        className="zs-glow-lamp"
        style={at(406, 47, 15, 21)}
      />
    </>
  ),
};
