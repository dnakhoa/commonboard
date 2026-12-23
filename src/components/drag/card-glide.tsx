"use client";

import { Component, type ReactNode, type RefObject } from "react";

/** With more cards than this on the move, they all just appear in their places. */
const MOST_GLIDES = 60;

type Boxes = Map<string, { left: number; top: number }>;

/** Where each card on show stands now. `of` is the attribute that holds what each is called. */
export function cardBoxes(root: HTMLElement, of = "data-card-id"): Boxes {
  const boxes: Boxes = new Map();
  for (const el of root.querySelectorAll<HTMLElement>(`[${of}]`)) {
    const box = el.getBoundingClientRect();
    if (box.width > 0) boxes.set(el.getAttribute(of)!, { left: box.left, top: box.top });
  }
  return boxes;
}

/** Whether the person asked their device for less motion. */
export function isCalm(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Lets each card that now stands somewhere else glide there from where it stood in `before`. */
export function glideFrom(root: HTMLElement, before: Boxes, except: readonly string[] = [], of = "data-card-id") {
  if (isCalm()) return;
  const moved: { el: HTMLElement; x: number; y: number }[] = [];
  for (const el of root.querySelectorAll<HTMLElement>(`[${of}]`)) {
    const id = el.getAttribute(of)!;
    const was = before.get(id);
    if (!was || except.includes(id)) continue;
    const box = el.getBoundingClientRect();
    if (box.width === 0) continue;
    const x = was.left - box.left;
    const y = was.top - box.top;
    if (Math.abs(x) < 1 && Math.abs(y) < 1) continue;
    const inView = (top: number) => top < window.innerHeight && top + box.height > 0;
    if (inView(box.top) || inView(was.top)) moved.push({ el, x, y });
  }
  if (moved.length > MOST_GLIDES) return;
  for (const { el, x, y } of moved) {
    // A card on its way to another lane passes over the ones making room for it.
    const across = Math.abs(x) > 40;
    const zIndex = across ? 5 : 1;
    el.animate(
      [
        { transform: `translate(${x}px, ${y}px)`, zIndex },
        { transform: "none", zIndex },
      ],
      { duration: across ? 520 : 260, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    );
  }
}

/**
 * A board's lanes, the calendar's days, or the rows of Edit board. When they are drawn again with
 * cards in other places (someone else moved one, a filter changed, an undo) the cards glide there. It is a class because
 * only a class is asked for a last look at the page right before it changes
 * (getSnapshotBeforeUpdate).
 */
export class CardGlide extends Component<{
  /** What the cards are in. */
  root: RefObject<HTMLDivElement | null>;
  /** The attribute that holds what each one is called, when they aren't cards. */
  of?: string;
  /** While a card is in the hand, a drag may place the cards itself. */
  isPaused?: () => boolean;
  /** The card a drag is putting down, which gets to its place by itself. */
  except?: () => readonly string[];
  children: ReactNode;
}> {
  getSnapshotBeforeUpdate(): Boxes | null {
    const root = this.props.root.current;
    return root && !this.props.isPaused?.() ? cardBoxes(root, this.props.of) : null;
  }

  componentDidUpdate(_props: unknown, _state: unknown, before: Boxes | null) {
    const root = this.props.root.current;
    if (root && before) glideFrom(root, before, this.props.except?.(), this.props.of);
  }

  render() {
    return this.props.children;
  }
}
