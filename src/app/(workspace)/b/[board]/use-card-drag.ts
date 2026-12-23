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
import { HOLD_TO_DRAG_MS, type MoveTarget, pressState } from "@/lib/cards/card-moves";
import { CARD_GAP, edgeScroll, gapAt, homeOf, type Lane, landingAt, leanAt } from "@/lib/cards/drag-layout";
import { cardBoxes, glideFrom, isCalm } from "./card-glide";

/** The cards in the hand: the one under the pointer, everything held with it, and its width. */
export type Held = { id: string; ids: string[]; width: number };

/** How long a finger rests a card on another column's tab before that column shows. */
const TAB_HOLD_MS = 450;
/** How long a dropped card waits for the board to be drawn with it in its new place. */
const DRAWN_MS = 800;

type Press = {
  id: string;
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

type Drag = {
  press: Press;
  ids: string[];
  /** Measured when the card was lifted, from the top left of the page and of the lanes' scroll. */
  lanes: Lane[];
  home: MoveTarget | null;
  /** Where it would land now; null when no lane is near, so it goes home. */
  over: MoveTarget | null;
  frame: number;
  /** For the lean: where the pointer was a frame ago, and how fast it goes. */
  was: { x: number; at: number };
  speed: number;
  /** The tab a finger is resting on, and since when. */
  tab: { columnId: string; since: number } | null;
  /** Let go: the card is on its way to where it lands. */
  landing: boolean;
};

/**
 * Dragging cards with weight. The card lifts, leans the way it goes and stands straight when it
 * stops; the others make room, so the gap it will fill is there to see; let go, it glides in.
 *
 * While a card is in the hand nothing is rendered: the pointer writes the card's place on the page
 * directly, and the gap is an attribute on the card below it that the style sheet opens. So a drag
 * is as smooth on a board of two hundred cards as on one of five.
 */
export function useCardDrag({
  lanes: lanesRef,
  heldWith,
  settle,
  onDrop,
  onLanded,
  onTab,
}: {
  /** The scrolling row of lanes. */
  lanes: RefObject<HTMLDivElement | null>;
  /** The cards that move with this one, itself among them, in board order. */
  heldWith: (cardId: string) => string[];
  /** Where cards let go over `target` would really stand: on a sorted board, where the sorting puts them. */
  settle: (ids: string[], target: MoveTarget) => MoveTarget;
  /** The cards were let go over a place. Says whether that moves any of them. */
  onDrop: (ids: string[], target: MoveTarget) => boolean;
  /** They have arrived there. */
  onLanded: (ids: string[], target: MoveTarget) => void;
  /** A finger rested a card on a column's tab (a phone shows one column at a time). */
  onTab: (columnId: string) => void;
}) {
  const [held, setHeld] = useState<Held | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const press = useRef<Press | null>(null);
  const drag = useRef<Drag | null>(null);

  function start(event: ReactPointerEvent<HTMLElement>, cardId: string) {
    if (event.button !== 0 || !event.isPrimary) return;
    // A press on one of the card's controls (its check, its menu) is theirs. The button that
    // opens the card is not one of them: it covers the whole tile, so a press on it is a press
    // on the card, and only a click that follows no drag opens it.
    const control = (event.target as HTMLElement).closest("button, a, input, textarea, select");
    if (control && !control.matches("[data-card-open]")) return;
    if (drag.current) finish(drag.current);
    endPress();
    const box = event.currentTarget.getBoundingClientRect();
    const pressed: Press = {
      id: cardId,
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
    press.current = pressed;
    if (pressed.pointerType !== "mouse") {
      pressed.holdTimer = window.setTimeout(() => {
        if (press.current === pressed && !drag.current) lift(pressed, heldWith(cardId));
      }, HOLD_TO_DRAG_MS);
    }
  }

  /** Forgets the press in progress, if any. */
  function endPress() {
    window.clearTimeout(press.current?.holdTimer);
    press.current = null;
  }

  function lift(pressed: Press, ids: string[]) {
    const root = lanesRef.current;
    if (!root) return;
    const lanes = measure(root);
    const home = homeOf(lanes, ids, pressed.id);
    const now: Drag = {
      press: pressed,
      ids,
      lanes,
      home,
      over: home,
      frame: 0,
      was: { x: pressed.x, at: performance.now() },
      speed: 0,
      tab: null,
      landing: false,
    };
    drag.current = now;
    root.style.setProperty("--al-h", `${pressed.height}px`);
    root.dataset.dragging = "lifted";
    mark(now);
    setHeld({ id: pressed.id, ids, width: pressed.width });
    if (pressed.pointerType !== "mouse") navigator.vibrate?.(8);
    now.frame = window.requestAnimationFrame((at) => follow(now, at));
  }

  /** Each frame while a card is in the hand: scroll at an edge, lean, and see where it would land. */
  function follow(now: Drag, at: number) {
    const root = lanesRef.current;
    if (drag.current !== now || now.landing || !root) return;
    const { x, y } = now.press;
    const view = root.getBoundingClientRect();
    const across = edgeScroll(x, Math.max(0, view.left), Math.min(window.innerWidth, view.right));
    if (across) root.scrollLeft += across;
    const down = edgeScroll(y, 0, window.innerHeight);
    if (down) window.scrollBy(0, down);

    const passed = Math.max(1, at - now.was.at);
    now.speed = now.speed * 0.8 + ((x - now.was.x) / passed) * 1000 * 0.2;
    now.was = { x, at };
    place(now);
    aim(now, root);
    restOnTab(now, at);
    now.frame = window.requestAnimationFrame((next) => follow(now, next));
  }

  function place(now: Drag) {
    const card = cardRef.current;
    if (!card || now.landing) return;
    const { x, y, offsetX, offsetY } = now.press;
    const lean = isCalm() ? 0 : leanAt(now.speed);
    card.style.transformOrigin = `${offsetX}px ${offsetY}px`;
    card.style.transform = `translate(${x - offsetX}px, ${y - offsetY}px) rotate(${lean.toFixed(2)}deg)`;
  }

  /** Opens the gap where the card would land, when that has changed. */
  function aim(now: Drag, root: HTMLElement) {
    const { x, y, offsetX, offsetY, width, height } = now.press;
    const near = landingAt(
      now.lanes,
      now.ids,
      x - offsetX + width / 2 + root.scrollLeft,
      y - offsetY + height / 2 + window.scrollY,
    );
    const over = near && settle(now.ids, near);
    if (
      over?.columnId === now.over?.columnId &&
      over?.group === now.over?.group &&
      over?.beforeCardId === now.over?.beforeCardId
    )
      return;
    now.over = over;
    root.dataset.dragging = "moving";
    mark(now);
  }

  /** On a phone a card rested on another column's tab goes to that column. */
  function restOnTab(now: Drag, at: number) {
    if (now.press.pointerType === "mouse") return;
    const tab = document.elementFromPoint(now.press.x, now.press.y)?.closest<HTMLElement>("[data-column-tab]");
    const columnId = tab?.getAttribute("aria-selected") === "false" ? tab.dataset.columnTab : undefined;
    if (!columnId) now.tab = null;
    else if (now.tab?.columnId !== columnId) now.tab = { columnId, since: at };
    else if (at - now.tab.since >= TAB_HOLD_MS) {
      now.tab = null;
      onTab(columnId);
    }
  }

  /** Takes the held cards out of their lanes and opens the gap, by attributes the styles read. */
  function mark(now: Drag) {
    const root = lanesRef.current;
    if (!root) return;
    unmark(root);
    for (const id of now.ids) root.querySelector(`[data-card-id="${id}"]`)?.setAttribute("data-held", "");
    const target = now.over ?? now.home;
    if (!target) return;
    const lane = laneOf(root, target);
    const below = target.beforeCardId && lane?.querySelector(`[data-card-id="${target.beforeCardId}"]`);
    (below || lane?.querySelector("[data-lane-end]"))?.setAttribute("data-gap", "");
  }

  function letGo(where: "here" | "home") {
    const now = drag.current;
    const root = lanesRef.current;
    if (!now || !root || now.landing) return;
    now.landing = true;
    window.cancelAnimationFrame(now.frame);
    const target = where === "here" ? now.over : null;
    now.over = target ?? now.home;
    mark(now);
    const moves = target !== null && onDrop(now.ids, target);
    const drawn = moves ? whenDrawn(root, now.press.id, target) : Promise.resolve();
    const card = cardRef.current;
    const gap = now.over && gapAt(now.lanes, now.ids, now.over);
    const glide =
      card && gap && !isCalm()
        ? animate(
            card,
            { transform: `translate(${gap.x - root.scrollLeft}px, ${gap.y - window.scrollY}px) rotate(0deg)` },
            { type: spring, visualDuration: 0.24, bounce: 0.12 },
          )
        : null;
    card?.setAttribute("data-landing", "");
    Promise.all([glide?.finished ?? null, drawn]).then(
      () => {
        if (drag.current !== now) return;
        finish(now);
        if (target && moves) onLanded(now.ids, target);
      },
      () => drag.current === now && finish(now),
    );
  }

  /** Puts the cards back among the others, where the one in the hand now stands. */
  function finish(now: Drag) {
    const root = lanesRef.current;
    window.cancelAnimationFrame(now.frame);
    drag.current = null;
    setHeld(null);
    if (!root) return;
    const before = cardBoxes(root);
    unmark(root);
    delete root.dataset.dragging;
    // Several cards were held as one; the rest of them open out from under it.
    glideFrom(root, before, now.ids);
    if (isCalm()) return;
    for (const id of now.ids) {
      root
        .querySelector(`[data-card-id="${id}"]`)
        ?.animate([{ scale: 1.02 }, { scale: 0.992, offset: 0.55 }, { scale: 1 }], { duration: 300, easing: "ease-out" });
    }
  }

  const onPointerMove = useEffectEvent((event: PointerEvent) => {
    const pressed = press.current;
    if (!pressed) return;
    pressed.x = event.clientX;
    pressed.y = event.clientY;
    if (!drag.current) {
      const travelled = Math.abs(pressed.x - pressed.startX) + Math.abs(pressed.y - pressed.startY);
      const state = pressState(pressed.pointerType, travelled, event.timeStamp - pressed.startedAt);
      if (state === "cancelled") return endPress(); // a swipe: the page scrolls
      if (state === "pressing") return;
      window.clearTimeout(pressed.holdTimer);
      lift(pressed, heldWith(pressed.id));
    }
    event.preventDefault();
    if (drag.current) place(drag.current);
  });

  // Once a finger is dragging a card, its moves drag the card rather than scroll the page.
  const onTouchMove = useEffectEvent((event: TouchEvent) => {
    if (press.current && drag.current && event.cancelable) event.preventDefault();
  });

  const onPointerUp = useEffectEvent((event: PointerEvent) => {
    const dragging = press.current !== null && drag.current !== null;
    endPress();
    if (!dragging) return;
    swallowClick();
    letGo(event.type === "pointerup" ? "here" : "home");
  });

  useEffect(() => {
    const options = { passive: false } as const;
    window.addEventListener("pointermove", onPointerMove, options);
    window.addEventListener("touchmove", onTouchMove, options);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.clearTimeout(press.current?.holdTimer);
      window.cancelAnimationFrame(drag.current?.frame ?? 0);
    };
  }, []);

  // The board can be drawn again with a card in the hand: a change from elsewhere, or the drop
  // itself. The card stays out of its lane and its gap stays open.
  useLayoutEffect(() => {
    const now = drag.current;
    if (!now) return;
    mark(now);
    place(now);
  });

  return {
    /** The cards in the hand, for drawing them; null when there are none. */
    held,
    /** Goes on the element that draws them. */
    cardRef,
    /** Starts a press on a card, which may become a drag. */
    start,
    /** Whether a finger or the mouse is down on a card. */
    isPressed: () => press.current !== null,
    /** Whether a card is in the hand or still landing. */
    isBusy: () => drag.current !== null,
    /** Puts the held cards back where they were. True when there were any. */
    cancel(): boolean {
      if (!press.current || !drag.current) return false;
      endPress();
      letGo("home");
      // The pointer is still down: when it lets go, that isn't a click on a card either.
      window.addEventListener("pointerup", swallowClick, { once: true });
      return true;
    },
    /** Measures the lanes again, after another column came into view under a held card. */
    remeasure() {
      const now = drag.current;
      const root = lanesRef.current;
      if (!now || now.landing || !root) return;
      unmark(root);
      now.lanes = measure(root);
      mark(now);
    },
  };
}

function unmark(root: HTMLElement) {
  for (const el of root.querySelectorAll("[data-held]")) el.removeAttribute("data-held");
  for (const el of root.querySelectorAll("[data-gap]")) el.removeAttribute("data-gap");
}

/** The column a card would go to, or its group there on a board shown in groups. */
function laneOf(root: HTMLElement, { columnId, group }: MoveTarget): Element | null {
  return root.querySelector(`[data-column-id="${columnId}"]${group === undefined ? "" : ` [data-lane-group="${group}"]`}`);
}

/** The lanes on show and their cards, from the top left of the page and of the lanes' own scroll. */
function measure(root: HTMLElement): Lane[] {
  const lanes: Lane[] = [];
  for (const section of root.querySelectorAll<HTMLElement>("[data-column-id]")) {
    const list = section.querySelector("[data-lane-cards]")?.getBoundingClientRect();
    if (!list || list.width === 0) continue; // a column a phone isn't showing
    const across = { left: list.left + root.scrollLeft, right: list.right + root.scrollLeft };
    const cardsIn = (lane: HTMLElement) =>
      Array.from(lane.querySelectorAll<HTMLElement>("[data-card-id]"), (el) => {
        const box = el.getBoundingClientRect();
        return { id: el.dataset.cardId!, top: box.top + window.scrollY, height: box.height };
      });
    const columnId = section.dataset.columnId!;
    const groups = section.querySelectorAll<HTMLElement>("[data-lane-group]");
    if (groups.length === 0) lanes.push({ columnId, ...across, top: list.top + window.scrollY, cards: cardsIn(section) });
    for (const group of groups) {
      const heading = group.firstElementChild!.getBoundingClientRect();
      lanes.push({
        columnId,
        group: group.dataset.laneGroup!,
        ...across,
        from: (heading.top + heading.bottom) / 2 + window.scrollY,
        top: heading.bottom + CARD_GAP + window.scrollY,
        cards: cardsIn(group),
      });
    }
  }
  return lanes;
}

/** Whether the board shows the card at `target`. */
function isAt(root: HTMLElement, cardId: string, target: MoveTarget): boolean {
  const card = laneOf(root, target)?.querySelector(`[data-card-id="${cardId}"]`);
  if (!card) return false;
  let next = card.nextElementSibling;
  while (next?.matches("[data-card-id][data-held]")) next = next.nextElementSibling;
  return !target.beforeCardId || next?.getAttribute("data-card-id") === target.beforeCardId;
}

/** Waits until the board has been drawn with the card in its new place, or for a moment at most. */
function whenDrawn(root: HTMLElement, cardId: string, target: MoveTarget): Promise<void> {
  return new Promise((resolve) => {
    if (isAt(root, cardId, target)) return resolve();
    const done = () => {
      watcher.disconnect();
      window.clearTimeout(timer);
      resolve();
    };
    const watcher = new MutationObserver(() => isAt(root, cardId, target) && done());
    const timer = window.setTimeout(done, DRAWN_MS);
    watcher.observe(root, { childList: true, subtree: true });
  });
}

/**
 * Drops the click a pointer makes as it lets go after a drag. Without this, a card dropped back
 * where the pointer first pressed it would open, as its open button covers the whole tile. The
 * click comes right after the pointer lifts, or not at all (a finger that moved makes none), so
 * this stops listening a moment later and the next real click gets through.
 */
function swallowClick() {
  const swallow = (event: MouseEvent) => {
    event.stopPropagation();
    event.preventDefault();
  };
  window.addEventListener("click", swallow, { capture: true, once: true });
  window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 50);
}
