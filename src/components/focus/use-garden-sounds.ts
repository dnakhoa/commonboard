"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { SoundName } from "@/lib/focus/garden-sounds";
import { readSoundChoice, type SoundChoice } from "@/lib/focus/sound-choice";
import { keptHere } from "@/lib/kept-here";

const kept = keptHere("commonboard:sounds");

/** The sounds this browser plays to work to, and a way to change them from what they are now. */
export function useSoundChoice(): [SoundChoice, (edit: (now: SoundChoice) => SoundChoice) => void] {
  const raw = useSyncExternalStore(kept.subscribe, kept.read, () => null);
  return [readSoundChoice(raw), (edit) => kept.write(JSON.stringify(edit(readSoundChoice(kept.read()))))];
}

let player: Promise<typeof import("./sound-player")> | null = null;

/**
 * Plays the chosen sounds while `isWanted`. Every open tab knows the choice, but only one may be
 * heard: they take turns holding a lock, so the next tab carries on when the first is closed.
 */
export function useGardenSounds(isWanted: boolean) {
  const [{ on, volume, hushed }] = useSoundChoice();
  const names = isWanted && !hushed ? on.join(" ") : "";
  const isPlaying = names !== "";
  const [isOurTurn, setOurTurn] = useState(false);

  useEffect(() => {
    if (!isPlaying) return;
    const leaving = new AbortController();
    void takeTurn(leaving.signal, () => setOurTurn(true));
    return () => {
      leaving.abort();
      setOurTurn(false);
    };
  }, [isPlaying]);

  useEffect(() => {
    const now = isOurTurn && names ? (names.split(" ") as SoundName[]) : [];
    if (now.length === 0 && !player) return;
    player ??= import("./sound-player");
    void player.then(({ playSounds }) => playSounds(now, volume));
  }, [isOurTurn, names, volume]);

  // Signing out takes the timer away, and its sounds with it.
  useEffect(() => () => void player?.then(({ playSounds }) => playSounds([], 0)), []);
}

/** Calls `begin` once no other tab holds the turn, and holds it until `leaving`. */
async function takeTurn(leaving: AbortSignal, begin: () => void) {
  if (!navigator.locks) return begin();
  const left = new Promise<void>((resolve) => leaving.addEventListener("abort", () => resolve(), { once: true }));
  try {
    await navigator.locks.request("commonboard:sounds", { signal: leaving }, () => {
      begin();
      return left;
    });
  } catch {
    // It left while it was still waiting its turn.
  }
}
