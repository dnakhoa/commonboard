"use client";

import "./card-hand.css";
import type { ReactNode, Ref } from "react";
import { createPortal } from "react-dom";

/**
 * The card in the hand, over everything else; the drag moves it. Several cards held as one show as
 * a small pile with their number. It hangs off the page itself, because the frosted window would
 * place it from its own corner instead of the screen's.
 */
export function CardHand({
  ref,
  width,
  count = 1,
  children,
}: {
  ref: Ref<HTMLDivElement>;
  width: number;
  count?: number;
  children: ReactNode;
}) {
  return createPortal(
    <div ref={ref} aria-hidden="true" className="card-hand" style={{ width }}>
      {count > 2 && <span className="card-hand-under" style={{ transform: "translate(8px, 10px) rotate(2deg)" }} />}
      {count > 1 && <span className="card-hand-under" style={{ transform: "translate(4px, 5px) rotate(1deg)" }} />}
      <div className="card-hand-lift">
        {children}
        {count > 1 && <span className="card-hand-count">{count}</span>}
      </div>
    </div>,
    document.body,
  );
}
