"use client";

import { spring } from "motion";
import { animate } from "motion/mini";
import {
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { isCalm } from "@/components/drag/card-glide";
import { swallowClick } from "@/components/drag/follow-pointer";
import { type Pace, paceAt, placeHand, type Press, pressOn, settleDown } from "@/components/drag/press";
import { shortDay } from "@/lib/calendar/calendar";
import { HOLD_TO_DRAG_MS, pressState } from "@/lib/cards/card-moves";
import { edgeScroll } from "@/lib/cards/drag-layout";

/** The place for cards with no day, among the places that are days. */
export const NO_DATE = "none";
/** Which way the calendar turns under a held card. */
export type Turn = "earlier" | "later";

/** A card this wide or less is held at its own size. */
const WIDEST = 300;
/** What is lifted from a month's thin row, or from a phone's full width, is this wide. */
const HAND_WIDTH = 220;
/** A finger hides what is under it, so the card floats this far above one. */
const ABOVE_FINGER = 14;
/** How long a card rests on an arrow before the calendar turns, and then before it turns again. */
const TURN_MS = 550;
const TURN_AGAIN_MS = 900;
/** How long a dropped card waits for the calendar to be drawn with it on its new day. */
const DRAWN_MS = 300;

type Drag = {
  press: Press;
  pace: Pace;
  frame: number;
  /** The place under the pointer: a day, or No date. */
  over: HTMLElement | null;
  /** The arrow under the pointer, and when it turns the calendar. */
  arrow: { el: HTMLElement; turnsAt: number } | null;
  /** Let go: the card is on its way to where it lands. */
  landing: boolean;
};

/**
 * Dragging cards from day to day with the same weight as on a board: the card lifts, leans the way
 * it goes, and glides into its new day when let go. A mouse drags at once, a finger after a
 * press-and-hold. Held over an arrow, the card waits while the calendar turns.
 *
 * Days carry data-day (or NO_DATE), cards data-card-id, and the arrows data-turn. The day under
 * the pointer gets data-over, by hand, so nothing is rendered while a card is on its way.
 */
export function useDayDrag({
  root: rootRef,
  onDrop,
  onTurn,
}: {
  root: RefObject<HTMLDivElement | null>;
  /** The card was let go on a day (null: No date). Says whether that changes its day. */
  onDrop: (cardId: string, day: string | null) => boolean;
  onTurn: (way: Turn) => void;
}) {
  const [held, setHeld] = useState<{ id: string; width: number } | null>(null);
  const handRef = useRef<HTMLDivElement>(null);
  /** Over the held card: the day it would land on. */
  const noteRef = useRef<HTMLSpanElement>(null);
  const press = useRef<Press | null>(null);
  const drag = useRef<Drag | null>(null);
  // A drag outlives the render it began in: after one turn, the next is from the days shown then.
  const turn = useRef(onTurn);

  function start(event: ReactPointerEvent<HTMLElement>, cardId: string) {
    if (event.button !== 0 || !event.isPrimary) return;
    // The card's own link covers it, so a press there is a press on the card. Its menu is not.
    if ((event.target as HTMLElement).closest("button, input")) return;
    if (drag.current) finish(drag.current);
    endPress();
    const pressed = pressOn(event, cardId);
    press.current = pressed;
    if (pressed.pointerType !== "mouse") {
      pressed.holdTimer = window.setTimeout(() => {
        if (press.current === pressed && !drag.current) lift(pressed);
      }, HOLD_TO_DRAG_MS);
    }
  }

  function endPress() {
    window.clearTimeout(press.current?.holdTimer);
    press.current = null;
  }

  function lift(pressed: Press) {
    if (pressed.height < 32 || pressed.width > WIDEST) {
      pressed.offsetX *= HAND_WIDTH / pressed.width;
      pressed.width = HAND_WIDTH;
    }
    if (pressed.pointerType !== "mouse") pressed.offsetY = pressed.height + ABOVE_FINGER;
    const now: Drag = {
      press: pressed,
      pace: { x: pressed.x, at: performance.now(), speed: 0 },
      frame: 0,
      over: null,
      arrow: null,
      landing: false,
    };
    drag.current = now;
    mark(now);
    setHeld({ id: pressed.id, width: pressed.width });
    if (pressed.pointerType !== "mouse") navigator.vibrate?.(8);
    now.frame = window.requestAnimationFrame((at) => follow(now, at));
  }

  /** Each frame while a card is in the hand: scroll at an edge, lean, and see what is under it. */
  function follow(now: Drag, at: number) {
    if (drag.current !== now || now.landing) return;
    const { x, y } = now.press;
    const down = edgeScroll(y, 0, window.innerHeight);
    if (down) window.scrollBy(0, down);
    now.pace = paceAt(now.pace, x, at);
    if (handRef.current) placeHand(handRef.current, now.press, now.pace.speed);

    const under = document.elementFromPoint(x, y);
    aim(now, rootRef.current?.contains(under) ? (under?.closest<HTMLElement>("[data-day]") ?? null) : null);
    restOnArrow(now, under?.closest<HTMLElement>("[data-turn]") ?? null, at);
    now.frame = window.requestAnimationFrame((next) => follow(now, next));
  }

  function aim(now: Drag, over: HTMLElement | null) {
    if (over === now.over) return;
    now.over?.removeAttribute("data-over");
    over?.setAttribute("data-over", "");
    now.over = over;
    if (noteRef.current) noteRef.current.textContent = over ? placeName(over.dataset.day!) : "";
  }

  function restOnArrow(now: Drag, el: HTMLElement | null, at: number) {
    if (el !== now.arrow?.el) {
      now.arrow?.el.removeAttribute("data-over");
      el?.setAttribute("data-over", "");
      now.arrow = el && { el, turnsAt: at + TURN_MS };
    }
    if (!now.arrow || at < now.arrow.turnsAt) return;
    now.arrow.turnsAt = at + TURN_AGAIN_MS;
    turn.current(now.arrow.el.dataset.turn as Turn);
  }

  /** Marks the held card where it lies on the calendar: a shade of itself, and nothing while it lands. */
  function mark(now: Drag) {
    const root = rootRef.current;
    if (!root) return;
    unmark(root);
    for (const el of root.querySelectorAll(`[data-card-id="${now.press.id}"]`)) {
      el.setAttribute("data-held", now.landing ? "landing" : "");
    }
  }

  function letGo(where: "here" | "home") {
    const now = drag.current;
    const root = rootRef.current;
    if (!now || !root || now.landing) return;
    now.landing = true;
    window.cancelAnimationFrame(now.frame);
    const place = where === "here" ? now.over?.dataset.day : undefined;
    aim(now, null);
    now.arrow?.el.removeAttribute("data-over");
    mark(now);
    const { id } = now.press;
    const moves = place !== undefined && onDrop(id, place === NO_DATE ? null : place);
    const within = moves ? `[data-day="${place}"] ` : "";
    (moves ? whenDrawn(root, `${within}[data-card-id="${id}"]`) : Promise.resolve())
      .then(() => {
        const hand = handRef.current;
        // On a day too full to show it, or on the phone's strip of days, it goes to the day itself.
        const lands = onShow(root, `${within}[data-card-id="${id}"]`) ?? (moves ? onShow(root, within) : null);
        if (!hand || isCalm()) return;
        hand.setAttribute("data-landing", "");
        return glideTo(hand, now.press, lands);
      })
      .then(
        () => drag.current === now && finish(now),
        () => drag.current === now && finish(now),
      );
  }

  function finish(now: Drag) {
    const root = rootRef.current;
    window.cancelAnimationFrame(now.frame);
    drag.current = null;
    setHeld(null);
    if (!root) return;
    aim(now, null);
    unmark(root);
    const card = onShow(root, `[data-card-id="${now.press.id}"]`);
    if (card) settleDown(card);
  }

  const onPointerMove = useEffectEvent((event: PointerEvent) => {
    const pressed = press.current;
    if (pressed?.pointerId !== event.pointerId) return;
    pressed.x = event.clientX;
    pressed.y = event.clientY;
    if (!drag.current) {
      const travelled = Math.abs(pressed.x - pressed.startX) + Math.abs(pressed.y - pressed.startY);
      const state = pressState(pressed.pointerType, travelled, event.timeStamp - pressed.startedAt);
      if (state === "cancelled") return endPress(); // a swipe: the page scrolls
      if (state === "pressing") return;
      window.clearTimeout(pressed.holdTimer);
      lift(pressed);
    }
    event.preventDefault();
  });

  const onPointerUp = useEffectEvent((event: PointerEvent) => {
    if (press.current?.pointerId !== event.pointerId) return;
    const dragging = drag.current !== null;
    endPress();
    if (!dragging) return;
    swallowClick();
    letGo(event.type === "pointerup" ? "here" : "home");
  });

  // Once a finger is dragging a card, its moves drag the card rather than scroll the page.
  const onTouchMove = useEffectEvent((event: TouchEvent) => {
    if (press.current && drag.current && event.cancelable) event.preventDefault();
  });

  // A card's title is a link, and holding a link on a phone opens a menu about it.
  const onContextMenu = useEffectEvent((event: MouseEvent) => {
    if (press.current && press.current.pointerType !== "mouse") event.preventDefault();
  });

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || !press.current || !drag.current) return;
    event.stopPropagation();
    endPress();
    letGo("home");
    // The pointer is still down: when it lets go, that isn't a click on a card either.
    window.addEventListener("pointerup", swallowClick, { once: true });
  });

  useEffect(() => {
    const listening = new AbortController();
    const { signal } = listening;
    window.addEventListener("pointermove", onPointerMove, { passive: false, signal });
    window.addEventListener("touchmove", onTouchMove, { passive: false, signal });
    window.addEventListener("pointerup", onPointerUp, { signal });
    window.addEventListener("pointercancel", onPointerUp, { signal });
    window.addEventListener("contextmenu", onContextMenu, { signal });
    window.addEventListener("keydown", onKeyDown, { capture: true, signal });
    return () => {
      listening.abort();
      window.clearTimeout(press.current?.holdTimer);
      window.cancelAnimationFrame(drag.current?.frame ?? 0);
    };
  }, []);

  // The calendar is drawn again with a card in the hand when it turns, and by the drop itself.
  useLayoutEffect(() => {
    turn.current = onTurn;
    if (drag.current) mark(drag.current);
  });

  return {
    /** The card in the hand, for drawing it; null when there is none. */
    held,
    /** Goes on the element that draws it. */
    handRef,
    /** Goes on the note over it. */
    noteRef,
    /** Starts a press on a card, which may become a drag. */
    start,
    /** The card on its way down, which no glide should touch. */
    landing: (): string[] => (drag.current?.landing ? [drag.current.press.id] : []),
  };
}

function placeName(day: string): string {
  return day === NO_DATE ? "No date" : shortDay(day);
}

function unmark(root: HTMLElement) {
  for (const el of root.querySelectorAll("[data-held]")) el.removeAttribute("data-held");
}

/** The first match that takes up room: the calendar has a wide and a narrow form, one of them hidden. */
function onShow(root: HTMLElement, selector: string): HTMLElement | null {
  const all = Array.from(root.querySelectorAll<HTMLElement>(selector));
  return all.find((el) => el.getClientRects().length > 0) ?? null;
}

/** Waits until something matching is on show, or for a moment at most. */
function whenDrawn(root: HTMLElement, selector: string): Promise<void> {
  return new Promise((resolve) => {
    if (onShow(root, selector)) return resolve();
    const done = () => {
      watcher.disconnect();
      window.clearTimeout(timer);
      resolve();
    };
    const watcher = new MutationObserver(() => onShow(root, selector) && done());
    const timer = window.setTimeout(done, DRAWN_MS);
    watcher.observe(root, { childList: true, subtree: true });
  });
}

/** Glides the hand onto `place`, shrinking into one smaller than it; with no place, it fades where it is. */
async function glideTo(hand: HTMLElement, { offsetX, offsetY, width }: Press, place: HTMLElement | null) {
  if (!place) {
    await animate(hand, { opacity: 0 }, { duration: 0.18 }).finished;
    return;
  }
  const box = place.getBoundingClientRect();
  const isCard = place.hasAttribute("data-card-id");
  const scale = Math.min(1, box.width / width);
  // The hand grows and shrinks from where it is held.
  const x = box.left - offsetX * (1 - scale);
  const y = box.top - offsetY * (1 - scale);
  const glide = animate(
    hand,
    { transform: `translate(${x}px, ${y}px) rotate(0deg) scale(${scale})` },
    { type: spring, visualDuration: 0.24, bounce: isCard ? 0.12 : 0 },
  );
  // What it becomes is a smaller thing, so it melts into that.
  const melts = !isCard || Math.abs(box.width - width) > 2;
  await Promise.all([
    glide.finished,
    melts ? animate(hand, { opacity: 0 }, { duration: 0.16, delay: 0.1 }).finished : null,
  ]);
}
