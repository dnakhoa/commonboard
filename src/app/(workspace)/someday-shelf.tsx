import { Suspense } from "react";
import { FluentEmoji } from "@/components/fluent-emoji";
import { listSomeday } from "@/server/someday";
import { readSignedIn } from "./signed-in";
import { SomedayStickers } from "./someday-stickers";

/**
 * Home's Someday shelf: the newest cards set aside on the person's boards as small tilted
 * stickers, each with a sun that brings it into today, and how many more wait on the boards.
 * Nothing at all when nothing is set aside; it streams in after the page. `hint` shows the line
 * under the heading on wide screens (the evening aside leaves it out).
 */
export function SomedayShelf({ hint = true }: { hint?: boolean }) {
  return (
    <Suspense fallback={null}>
      <Shelf hint={hint} />
    </Suspense>
  );
}

async function Shelf({ hint }: { hint: boolean }) {
  const { db, workspace } = await readSignedIn();
  const { cards, more } = await listSomeday(db, workspace.id);
  if (cards.length === 0) return null;

  return (
    <section
      aria-labelledby="someday"
      className="relative overflow-hidden rounded-[22px] bg-linear-160 from-shelf-from to-shelf-to p-4 md:rounded-[26px] md:p-5"
    >
      <div className="mb-[10px] flex items-center gap-[10px] md:mb-3">
        <FluentEmoji name="card_file_box" size={28} className="md:hidden" />
        <FluentEmoji name="card_file_box" size={32} className="max-md:hidden" />
        <div className="min-w-0">
          <h2 id="someday" className="m-0 font-display text-[20px] leading-6 font-bold tracking-[-0.025em] md:text-[22px] md:leading-[26px]">
            Someday
          </h2>
          {hint && (
            <p className="mt-0.5 hidden text-[13px] text-ink-muted md:block">
              Set aside on every board. Tap ☀ to bring one to today.
            </p>
          )}
        </div>
      </div>
      <SomedayStickers cards={cards} />
      {more > 0 && (
        <p className="mt-2 text-[13px] font-semibold text-ink-muted">{more} more on your boards</p>
      )}
    </section>
  );
}
