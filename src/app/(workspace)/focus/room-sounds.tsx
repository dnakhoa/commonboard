"use client";

import { Volume2 } from "lucide-react";
import { useSoundChoice } from "@/components/focus/use-garden-sounds";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import type { SoundName } from "@/lib/focus/garden-sounds";
import { withSound } from "@/lib/focus/sound-choice";

const SOUNDS: [SoundName, string][] = [
  ["rain", "Rain"],
  ["stream", "Stream"],
  ["wind", "Wind"],
  ["crickets", "Crickets"],
];

/** The garden's sounds, each on or off, and how loud they are together. */
export function RoomSounds() {
  const [choice, setChoice] = useSoundChoice();
  const isHeard = (name: SoundName) => !choice.hushed && choice.on.includes(name);

  return (
    <div role="group" aria-label="Sounds" className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
      {SOUNDS.some(([name]) => isHeard(name)) && (
        <label className="arrive-soft flex h-11 items-center gap-2 text-on-sky-soft">
          <Volume2 size={18} aria-hidden="true" />
          <span className="sr-only">Volume</span>
          <input
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={choice.volume}
            onChange={(event) => {
              const volume = event.target.valueAsNumber;
              setChoice((now) => ({ ...now, volume }));
            }}
            className="fr-volume w-24"
          />
        </label>
      )}
      <div className="flex gap-1 rounded-[18px] border border-sky-field-line bg-sky-field p-1 backdrop-blur-md">
        {SOUNDS.map(([name, label]) => (
          <button
            key={name}
            type="button"
            aria-pressed={isHeard(name)}
            onClick={() => setChoice((now) => withSound(now, name))}
            className="flex w-16 flex-col items-center gap-[2px] rounded-[14px] pt-[6px] pb-1 text-[11px] leading-4 font-semibold text-on-sky-soft hover:bg-sky-row-hover aria-pressed:bg-sky-row-current aria-pressed:text-on-sky"
          >
            <PixelIcon name={`sound-${name}`} scale={2} className={isHeard(name) ? "fr-sounding" : "opacity-60"} />
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
