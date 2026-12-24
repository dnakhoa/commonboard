"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { answered } from "@/lib/answered";
import { reopenDayAction } from "./close/actions";

/** A quiet button on the sky, under a closed day. */
export const ON_SKY_BUTTON =
  "flex h-11 items-center gap-2 rounded-[14px] border border-on-sky/30 bg-transparent px-[18px] text-[13px] font-semibold text-on-sky outline-offset-2 hover:bg-sky-row-hover focus-visible:outline-2 focus-visible:outline-on-sky disabled:opacity-60";

/** "Open the day again": removes today's closing; the choices it applied stay applied. */
export function OpenTheDayAgain({ day }: { day: string }) {
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const { reason } = await answered(reopenDayAction(day));
          if (reason) toast.error(reason);
        })
      }
      className={ON_SKY_BUTTON}
    >
      Open the day again
    </button>
  );
}
