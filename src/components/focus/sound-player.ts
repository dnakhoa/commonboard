import { gardenSound, loopSecond, type SoundName } from "@/lib/focus/garden-sounds";

// The garden's sounds in this tab: one audio context, and a loop for each sound that is on. It is
// loaded only once somebody turns a sound on.

const FADE_SECONDS = 1.4;

type Playing = { source: AudioBufferSourceNode; fade: GainNode };

let audio: { context: AudioContext; out: GainNode } | null = null;
let resting: number | undefined;
const loops = new Map<SoundName, AudioBuffer>();
const playing = new Map<SoundName, Playing>();

/** Plays exactly these sounds at this volume (0 to 1), fading each one in or out. */
export function playSounds(names: readonly SoundName[], volume: number) {
  if (names.length === 0 && !audio) return;
  audio ??= open();
  const { context, out } = audio;
  // Loudness is heard as a curve, so the slider's middle is a quarter of full strength.
  out.gain.setTargetAtTime(volume ** 2, context.currentTime, 0.08);

  for (const [name, sound] of playing) {
    if (names.includes(name)) continue;
    playing.delete(name);
    sound.fade.gain.cancelScheduledValues(context.currentTime);
    sound.fade.gain.setTargetAtTime(0, context.currentTime, FADE_SECONDS / 4);
    sound.source.stop(context.currentTime + FADE_SECONDS);
  }
  for (const name of names) if (!playing.has(name)) playing.set(name, start(name, context, out));

  // With nothing left to play, the context rests, so the browser stops marking the tab as audible.
  window.clearTimeout(resting);
  if (names.length > 0) void context.resume();
  else resting = window.setTimeout(() => void context.suspend(), FADE_SECONDS * 1000);
}

function open() {
  const context = new AudioContext();
  const out = context.createGain();
  out.gain.value = 0;
  out.connect(context.destination);
  // A browser lets a page make sound only after a press or a key. A page that was reloaded with
  // its sounds on waits for the next one.
  if (context.state === "suspended") {
    const awake = new AbortController();
    const wake = () => playing.size > 0 && void context.resume();
    // A mouse counts from the press, a finger from when it lifts.
    for (const press of ["pointerdown", "pointerup", "keydown"]) document.addEventListener(press, wake, { signal: awake.signal });
    context.addEventListener("statechange", () => context.state === "running" && awake.abort());
  }
  return { context, out };
}

function start(name: SoundName, context: AudioContext, out: GainNode): Playing {
  const buffer = loops.get(name) ?? made(name, context);
  loops.set(name, buffer);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const fade = context.createGain();
  fade.gain.value = 0;
  fade.gain.setTargetAtTime(1, context.currentTime, FADE_SECONDS / 3);
  source.connect(fade).connect(out);
  // Loops keep time with the clock, so what is drawn to go with one can, too (loopSecond).
  source.start(0, loopSecond(buffer.duration));
  return { source, fade };
}

/**
 * The right ear hears the same loop from half-way along. The two never match, so the sound opens
 * out around the listener for the price of one.
 */
function made(name: SoundName, context: AudioContext): AudioBuffer {
  const { samples, rate } = gardenSound(name);
  const buffer = context.createBuffer(2, samples.length, rate);
  buffer.copyToChannel(samples, 0);
  // A knock is one thing in one place, so the stream is heard the same on both sides.
  if (name === "stream") {
    buffer.copyToChannel(samples, 1);
    return buffer;
  }
  const half = samples.length >> 1;
  buffer.copyToChannel(samples.subarray(half), 1);
  buffer.copyToChannel(samples.subarray(0, half), 1, samples.length - half);
  return buffer;
}
