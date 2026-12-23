"use client";

import { startTransition, useState } from "react";
import { toast } from "sonner";
import { FIELD } from "@/components/drawer";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { answered } from "@/lib/answered";
import { restoreCardsAction } from "./actions";

/** The card a link asked for, when it isn't among the board's cards. */
export type MissingCard = { id: string; /** Its title when it is archived here; null when it is gone. */ archived: string | null };

/**
 * Above the board, when its link names a card it can't show: the card was archived, and can be
 * brought back from here, or it is gone.
 */
export function CardNotHere({
  missing,
  canEdit,
  onClose,
}: {
  missing: MissingCard;
  canEdit: boolean;
  onClose: () => void;
}) {
  const [pending, setPending] = useState(false);

  function bringBack() {
    setPending(true);
    startTransition(async () => {
      // Once it is back the board shows it, open, as the link asked.
      const { reason } = await answered(restoreCardsAction([missing.id]));
      setPending(false);
      if (reason) toast.error(reason);
    });
  }

  return (
    <div role="status" className="arrive-soft mx-4 mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[14px] bg-soft px-[14px] py-[10px] text-[14px] text-ink-soft md:mx-8 md:mt-6">
      <PixelIcon name="box" scale={2} />
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        {missing.archived === null ? (
          <>That card isn&rsquo;t on this board any more.</>
        ) : (
          <>
            <b className="font-semibold text-ink">{missing.archived}</b> is archived.
          </>
        )}
      </span>
      <span className="flex flex-none items-center gap-1">
        {missing.archived !== null && canEdit && (
          <button
            type="button"
            disabled={pending}
            onClick={bringBack}
            className="h-11 rounded-[10px] bg-surface px-3 text-[13px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--color-line)] disabled:opacity-60 md:pointer-fine:h-9"
          >
            Bring it back
          </button>
        )}
        <button type="button" onClick={onClose} className={FIELD.ghost}>
          OK
        </button>
      </span>
    </div>
  );
}
