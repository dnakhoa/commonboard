"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Art } from "@/components/pixel-art/garden-scene";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { useWorkspaceTimeZone } from "@/components/sky-shell";
import { useShowing } from "@/components/use-showing";
import { type Season, seasonOn } from "@/lib/home/season";
import "./week-path.css";

type Day = { day: string; name: string; cards: { id: string; title: string; board: { name: string } }[] };

/** Each weekday's own place along the path, Monday first. */
const PLACES = ["gate", "lantern", "bridge", "bamboo-small", "bench", "pine-small", "cairn-small"] as const;
type Place = (typeof PLACES)[number];

function placeOf(day: string): Place {
  return PLACES[(new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7];
}

/** The last day the crane has walked to in this browser, so it walks a week's path once, not every visit. */
const WALKED_KEY = "commonboard:week-walked";
/** How long the crane waits before it sets out, takes from one day to the next, and rests at each. */
const [SET_OUT_MS, STRIDE_MS, REST_MS] = [1400, 1650, 500];

type Crane = {
  /** The day it stands at, or is on its way to while `walking`. */
  at: number;
  goal: number;
  walking: boolean;
  back: boolean;
  /** How long it stands before the next stride. */
  wait: number;
};

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The week in Look back, as a path through the garden: a place for each day something was
 * finished, everything finished that day under it, and a paper crane that walks from the first to
 * the last, once. Pressing a day sends it there. In a narrow space the path turns and runs down
 * the side instead (week-path.css). Only the days and cards are read out; the rest is a picture.
 * With reduced motion the crane is simply where it is going.
 */
export function WeekPath({ days }: { days: Day[] }) {
  const last = days.length - 1;
  const lastDay = days[last].day;
  const season = seasonOn(lastDay, useWorkspaceTimeZone());
  const path = useRef<HTMLDivElement>(null);
  const showing = useShowing(path);
  const [crane, setCrane] = useState<Crane>(() => ({
    at: calm() || window.localStorage.getItem(WALKED_KEY) === lastDay ? last : 0,
    goal: last,
    walking: false,
    back: false,
    wait: SET_OUT_MS,
  }));

  useEffect(() => {
    if (crane.walking) {
      const timer = window.setTimeout(() => setCrane((now) => ({ ...now, walking: false, wait: REST_MS })), STRIDE_MS);
      return () => window.clearTimeout(timer);
    }
    // It waits for someone to be there to see it.
    if (crane.at === crane.goal || !showing) return;
    const timer = window.setTimeout(() => {
      window.localStorage.setItem(WALKED_KEY, lastDay);
      setCrane((now) => {
        const back = now.goal < now.at;
        return { ...now, at: now.at + (back ? -1 : 1), walking: true, back };
      });
    }, crane.wait);
    return () => window.clearTimeout(timer);
  }, [crane, showing, lastDay]);

  function walkTo(goal: number) {
    if (calm()) setCrane({ ...crane, at: goal, goal });
    else setCrane({ ...crane, goal, walking: false, wait: 0 });
  }

  return (
    <div className="wp-measure" style={{ "--n": days.length, "--at": crane.at } as React.CSSProperties}>
      <div ref={path} className="wp">
        <div aria-hidden="true" className="wp-scene">
          <span className="wp-hills" style={{ backgroundImage: "url(/art/zen/garden/hills.svg)" }} />
          <span className="wp-ground" style={{ backgroundImage: "url(/art/zen/garden/path-ground.svg)" }} />
          {days.map(({ day }, i) => (
            <span key={day} className="wp-place" style={{ "--i": i } as React.CSSProperties}>
              <PlaceBeside place={placeOf(day)} season={season} />
            </span>
          ))}
          <span className="wp-stones" style={{ backgroundImage: "url(/art/zen/garden/path-stones.svg)" }} />
          <span className={`wp-crane ${crane.walking ? "wp-walking" : ""} ${crane.back ? "wp-back" : ""}`}>
            <PaperCrane />
          </span>
        </div>
        <ol className="wp-days">
          {days.map(({ day, name, cards }, i) => (
            <li key={day} className="wp-day">
              <span aria-hidden="true" className="wp-side">
                <PlacePicture place={placeOf(day)} />
                {i < last && (
                  <span className="wp-side-stones" style={{ backgroundImage: "url(/art/zen/garden/path-stones-down.svg)" }} />
                )}
                {crane.at === i && (
                  <span className="wp-landed">
                    <PaperCrane />
                  </span>
                )}
              </span>
              <div className="min-w-0">
                <button
                  type="button"
                  aria-label={`Walk to ${name}`}
                  onClick={() => walkTo(i)}
                  className="wp-name rounded-md text-[13px] leading-[18px] font-semibold text-accent-ink hover:bg-surface/60"
                >
                  {name}
                </button>
                <ul aria-label={name} className="m-0 flex list-none flex-col gap-[6px] p-0">
                  {cards.map((card) => (
                    <li key={card.id} className="flex items-start gap-2 text-[14px] leading-5 font-medium">
                      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className="mt-[2px] flex-none">
                        <circle cx="12" cy="12" r="10" className="fill-done-fill" />
                        <path d="M7.5 12.5l3 3 6-6.5" fill="none" className="stroke-surface" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                        {card.title} <span className="font-normal text-ink-muted">{card.board.name}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** A day's place, at two screen pixels per art pixel like every picture inside the window. */
function PlacePicture({ place }: { place: Place }) {
  return place === "lantern" ? (
    <Art name="garden/lantern" width={20} height={34} className="wp-lantern" />
  ) : (
    <PixelIcon name={place} scale={2} />
  );
}

/** The same, along the wide path, where Friday's bench stands under the season's tree. */
function PlaceBeside({ place, season }: { place: Place; season: Season }) {
  return (
    <>
      {place === "bench" && <Art name={`garden/tree-${season}`} width={136} height={106} className="wp-tree" />}
      <PlacePicture place={place} />
    </>
  );
}

/** The paper crane, its wings up and down, one drawing at a time. */
function PaperCrane() {
  return (
    <span className="wp-hop">
      {["crane", "crane-low"].map((name) => (
        <Image key={name} src={`/art/zen/icons/${name}.svg`} width={32} height={32} alt="" unoptimized draggable={false} />
      ))}
    </span>
  );
}
