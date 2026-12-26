"use client";

import { useEffect, useRef, useState } from "react";
import { Art, at, GardenScene, Lit } from "@/components/pixel-art/garden-scene";
import { useShowing } from "@/components/use-showing";
import { type Falling, gardenAt, nextQuarter } from "@/lib/home/garden-life";
import { type Moon, moonFace } from "@/lib/home/moon";
import { GARDEN_DAYS } from "./garden-days";
import { Kotuku, VISITORS } from "./garden-visitors";
import { Mist, Shower } from "./garden-weather";
import { RakedSand } from "./raked-sand";
import "./living-garden.css";

const FALLING: Falling[] = ["rain", "snow"];

/** Where the week's blooms stand in the bed, in art pixels on the stage. */
const BLOOM_SPOTS: [x: number, y: number][] = [
  [30, 58], [52, 64], [74, 58], [96, 64], [118, 59], [140, 65],
  [162, 60], [184, 66], [286, 64], [308, 59], [328, 65], [350, 60],
];
const BLOOMS = ["bloom-pink", "bloom-cream", "bloom-gold"] as const;

/** On a summer night more fireflies join the scene's own four: where each starts, and its delay. */
const FIREFLIES: [x: number, y: number, delay: string][] = [
  [280, 54, "-3.1s"],
  [312, 45, "-7.4s"],
  [350, 55, "-1.3s"],
  [388, 50, "-5.6s"],
  [431, 52, "-8.7s"],
];

/**
 * Home's garden through the year: its tree is the season's, somebody may be visiting, and the day
 * has its weather (lib/home/garden-life.ts decides all of it from the clock). The server says what
 * time it is for the first paint; after that the garden looks at the clock once every quarter hour,
 * which is as often as anything in it changes. While nobody can see it, it holds its breath: no
 * timer, and every animation in it paused (`data-resting`, living-garden.css).
 */
export function LivingGarden({
  served,
  timeZone,
  blooms = 0,
  children,
}: {
  /** When the server drew it, in milliseconds. */
  served: number;
  timeZone: string;
  /** How many of the week's finished cards are blooming in the bed. */
  blooms?: number;
  children?: React.ReactNode;
}) {
  const [now, setNow] = useState(served);
  // A fresh render from the server brings its own time.
  const [lastServed, setLastServed] = useState(served);
  if (served !== lastServed) {
    setLastServed(served);
    setNow(served);
  }
  const stage = useRef<HTMLDivElement>(null);
  const showing = useShowing(stage);

  useEffect(() => {
    if (!showing) return;
    // Someone coming back after the quarter has turned finds the wait already over.
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, nextQuarter(now) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [now, showing]);

  const garden = gardenAt(new Date(now), timeZone);

  return (
    <>
      {/* The sky behind the whole page greys a little under a shower. It is fixed to the window
          like the sky itself, so it can't be inside the stage. */}
      <Passing here={garden.falling !== null} className="lg-grey" />
      <div
        ref={stage}
        aria-hidden="true"
        data-resting={showing ? undefined : ""}
        className={`zs lg-${garden.season} lg-${garden.air} ${garden.firstDay ? "lg-first-day" : ""}`}
      >
        <GardenScene
          moon={<TonightsMoon moon={garden.moon} south={garden.south} />}
          ground={
            <>
              <Lit name="ground" width={480} height={80} className="zs-in inset-0" style={{ animationDelay: "0.2s" }} />
              <RakedSand />
              <Lit
                name={`tree-${garden.season}`}
                width={68}
                height={53}
                className="zs-in"
                style={{ ...at(394, 13, 68, 53), animationDelay: "0.2s" }}
              />
              <Passing here={garden.frost}>
                <Lit name="frost" width={480} height={80} className="inset-0" />
              </Passing>
            </>
          }
        >
          {garden.firstDay && <Kotuku />}
          {garden.day && <span className="zs-group">{GARDEN_DAYS[garden.day]}</span>}
          {/* The week's finished cards, blooming in the bed: one for each, up to its spots. */}
          <span className="lg-blooms">
            {BLOOM_SPOTS.slice(0, blooms).map(([x, y], i) => (
              <span
                key={x}
                className="lg-bloom"
                style={{ ...at(x, y, 12, 12), animationDelay: `${i * 80}ms` }}
              >
                <Art name={`icons/${BLOOMS[i % BLOOMS.length]}`} width={12} height={12} className="block size-full" />
              </span>
            ))}
          </span>
          {/* The garden's own life between the visits: a frog in the rain, a turtle on a still
              day, mushrooms in autumn, the wind chime always, and the cat out after dark. */}
          <Passing here={garden.falling === "rain"}>
            <span className="lg-frog" style={at(196, 60, 16, 16)}>
              <Art name="icons/frog" width={16} height={16} className="block size-full" />
            </span>
          </Passing>
          <Passing here={garden.air === "still" && garden.falling === null}>
            <span className="lg-turtle" style={at(272, 66, 16, 16)}>
              <Art name="icons/turtle" width={16} height={16} className="block size-full" />
            </span>
          </Passing>
          <Passing here={garden.season === "autumn"}>
            <span className="lg-mushrooms" style={at(120, 64, 16, 16)}>
              <Art name="icons/mushrooms" width={16} height={16} className="block size-full" />
            </span>
          </Passing>
          <span className="lg-chime" style={at(446, 4, 16, 16)}>
            <Art name="icons/wind-chime" width={16} height={16} className="block size-full" />
          </span>
          <span className="lg-cat" style={at(352, 62, 16, 16)}>
            <Art name="icons/cat" width={16} height={16} className="block size-full" />
          </span>
          {VISITORS.map(({ name, brief, drawing }) => (
            <Passing key={name} here={garden.visitor === name} turn={brief ? garden.quarter : undefined}>
              {drawing}
            </Passing>
          ))}
          {children}
          {garden.season === "summer" &&
            FIREFLIES.map(([x, y, animationDelay]) => (
              <span key={x} className="zs-fly" style={{ ...at(x, y, 1, 1), animationDelay }} />
            ))}
          <Passing here={garden.air === "mist"}>
            <Mist />
          </Passing>
          {FALLING.map((falls) => (
            <Passing key={falls} here={garden.falling === falls}>
              <Shower falls={falls} />
            </Passing>
          ))}
        </GardenScene>
      </div>
    </>
  );
}

/**
 * The moon as it is tonight, in the sun's place. It is drawn lit from the left, as a growing moon
 * is from the south of the world and a shrinking one from the north; otherwise it is turned
 * round. A full moon has no lit side to turn, only its seas, so those keep to the hemisphere.
 */
function TonightsMoon({ moon, south }: { moon: Moon; south: boolean }) {
  const face = moonFace(moon);
  if (!face) return null;
  const turned = face === "full" ? !south : moon.waxing !== south;
  return (
    <Art
      name={face === "crescent" ? "garden/moon" : `garden/moon-${face}`}
      width={16}
      height={16}
      className={`zs-moon ${turned ? "lg-turned" : ""}`}
      style={at(381, 16, 16, 16)}
    />
  );
}

/**
 * Something that comes and goes: it fades in, and fades out before it is taken away. `turn` says
 * which time this is: a new one while it is here plays it again from the start.
 */
function Passing({
  here,
  turn,
  className = "zs-group",
  children,
}: {
  here: boolean;
  turn?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const [shown, setShown] = useState({ drawn: here, turn });
  // Only while it is here: on its way out it finishes the turn it is in.
  if (here && (!shown.drawn || shown.turn !== turn)) setShown({ drawn: true, turn });
  if (!here && !shown.drawn) return null;
  return (
    <span
      key={shown.turn}
      className={`lg-passing ${here ? "" : "lg-going"} ${className}`}
      onAnimationEnd={(event) => {
        // What is inside has animations of its own, and their ends bubble up to here too.
        if (!here && event.target === event.currentTarget) setShown({ drawn: false, turn });
      }}
    >
      {children}
    </span>
  );
}
