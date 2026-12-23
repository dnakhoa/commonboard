"use client";

import type { ReactNode, Ref } from "react";
import { createPortal } from "react-dom";
import type { Held } from "./use-card-drag";

/**
 * The card in the hand, over everything else; the drag moves it (use-card-drag.ts). Several cards
 * held as one show as a small pile with their number. It hangs off the page itself, because the
 * board's frosted window would place it from its own corner instead of the screen's.
 */
export function CardHand({ ref, held, children }: { ref: Ref<HTMLDivElement>; held: Held; children: ReactNode }) {
  const many = held.ids.length > 1;
  return createPortal(
    <div ref={ref} aria-hidden="true" className="al-hand" style={{ width: held.width }}>
      {held.ids.length > 2 && <span className="al-under" style={{ transform: "translate(8px, 10px) rotate(2deg)" }} />}
      {many && <span className="al-under" style={{ transform: "translate(4px, 5px) rotate(1deg)" }} />}
      <div className="al-lift">
        {children}
        {many && <span className="al-count">{held.ids.length}</span>}
      </div>
    </div>,
    document.body,
  );
}
