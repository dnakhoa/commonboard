import { SOUND_NAMES, type SoundName } from "./garden-sounds";

/** Which of the garden's sounds someone likes to work to. */
export type SoundChoice = {
  on: SoundName[];
  /** From 0 to 1. */
  volume: number;
  /** Hushed for now, with the choice kept. */
  hushed: boolean;
};

const SILENT: SoundChoice = { on: [], volume: 0.6, hushed: false };

/** The choice as it was kept; anything unreadable in it is left out. */
export function readSoundChoice(kept: string | null): SoundChoice {
  if (!kept) return SILENT;
  try {
    const { on, volume, hushed } = JSON.parse(kept) as Partial<Record<keyof SoundChoice, unknown>>;
    return {
      on: SOUND_NAMES.filter((name) => Array.isArray(on) && on.includes(name)),
      volume: typeof volume === "number" ? Math.min(1, Math.max(0, volume)) : SILENT.volume,
      hushed: hushed === true,
    };
  } catch {
    return SILENT;
  }
}

/** The choice with one sound turned on or off. Turning one on also ends a hush. */
export function withSound(choice: SoundChoice, name: SoundName): SoundChoice {
  const isOn = choice.on.includes(name);
  // Something hushed looks off, so pressing it means "let me hear it".
  if (isOn && choice.hushed) return { ...choice, hushed: false };
  return {
    ...choice,
    on: SOUND_NAMES.filter((each) => (each === name ? !isOn : choice.on.includes(each))),
    hushed: false,
  };
}
