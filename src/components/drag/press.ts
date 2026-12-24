import type { PointerEvent as ReactPointerEvent } from "react";
import { leanAt } from "@/lib/cards/drag-layout";
import { isCalm } from "./card-glide";

/** A finger or the mouse, down on a card. */
export type Press = {
  id: string;
  /** Which finger it is. Another one that comes down meanwhile doesn't move the card. */
  pointerId: number;
  /** "mouse" drags at once; a finger or pen drags after a press-and-hold. */
  pointerType: string;
  startedAt: number;
  startX: number;
  startY: number;
  /** Where the pointer is now. */
  x: number;
  y: number;
  /** Where on the card it was grabbed, so the card stays under the pointer at that spot. */
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  /** Lifts the card when a finger has held it long enough. */
  holdTimer?: number;
};

export function pressOn(event: ReactPointerEvent<HTMLElement>, id: string): Press {
  const box = event.currentTarget.getBoundingClientRect();
  return {
    id,
    pointerId: event.pointerId,
    pointerType: event.pointerType,
    startedAt: event.timeStamp,
    startX: event.clientX,
    startY: event.clientY,
    x: event.clientX,
    y: event.clientY,
    offsetX: event.clientX - box.left,
    offsetY: event.clientY - box.top,
    width: box.width,
    height: box.height,
  };
}

/** How fast the hand goes sideways, evened out over the last few frames. */
export type Pace = { x: number; at: number; speed: number };

export function paceAt({ x: wasX, at: wasAt, speed }: Pace, x: number, at: number): Pace {
  const passed = Math.max(1, at - wasAt);
  return { x, at, speed: speed * 0.8 + ((x - wasX) / passed) * 1000 * 0.2 };
}

/** Puts the card in the hand under the pointer, leaning the way it goes. */
export function placeHand(hand: HTMLElement, { x, y, offsetX, offsetY }: Press, speed: number) {
  const lean = isCalm() ? 0 : leanAt(speed);
  hand.style.transformOrigin = `${offsetX}px ${offsetY}px`;
  hand.style.transform = `translate(${x - offsetX}px, ${y - offsetY}px) rotate(${lean.toFixed(2)}deg)`;
}

/** A card just put down gives a little under its own weight. */
export function settleDown(card: Element) {
  if (isCalm()) return;
  card.animate([{ scale: 1.02 }, { scale: 0.992, offset: 0.55 }, { scale: 1 }], { duration: 300, easing: "ease-out" });
}
