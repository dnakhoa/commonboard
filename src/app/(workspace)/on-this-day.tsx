import { Suspense } from "react";
import { FluentEmoji } from "@/components/fluent-emoji";
import { postcardLine, yearAgoDays } from "@/lib/home/on-this-day";
import { listOnThisDay } from "@/server/on-this-day";
import { readSignedIn } from "./signed-in";

/**
 * Home's postcard: what the person finished on this date a year ago, the latest card with its
 * board and how many more. Nothing at all when there is nothing; it streams in after the page.
 */
export function OnThisDay({ day, timeZone }: { day: string; timeZone: string }) {
  return (
    <Suspense fallback={null}>
      <YearAgo day={day} timeZone={timeZone} />
    </Suspense>
  );
}

async function YearAgo({ day, timeZone }: { day: string; timeZone: string }) {
  const { db, workspace } = await readSignedIn();
  const { cards, total } = await listOnThisDay(db, workspace.id, yearAgoDays(day), timeZone);
  if (total === 0) return null;
  const [latest] = cards;

  return (
    <section
      aria-label="On this day"
      className="relative mt-1 mb-7 rounded-2xl bg-surface p-[18px] shadow-postcard"
    >
      <FluentEmoji
        name="spiral_calendar"
        size={44}
        className="absolute -top-[14px] right-[14px]"
      />
      <p className="text-[11px] font-semibold tracking-[0.08em] text-postcard-kicker uppercase">
        A year ago today
      </p>
      <p className="mt-2 mb-1.5 font-display text-[20px] leading-[26px] font-semibold tracking-[-0.02em] break-words">
        {latest.title}
      </p>
      <p className="pr-[62px] text-[12px] font-normal text-ink-muted">{postcardLine(latest, total)}</p>
      <span
        aria-hidden="true"
        className="absolute right-[18px] bottom-[18px] h-5 w-[54px] bg-[repeating-linear-gradient(180deg,var(--color-postcard-lines)_0_1.5px,transparent_1.5px_6px)]"
      />
    </section>
  );
}
