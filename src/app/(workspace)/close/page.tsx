import { X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FluentEmoji } from "@/components/fluent-emoji";
import { closingStamp, stillOpen } from "@/lib/home/close-day";
import { listDoneToday } from "@/server/day-closings";
import { listMyDayByPart } from "@/server/my-day";
import { readMySettings } from "@/server/settings";
import { listMyWork } from "@/server/work";
import { DayClosed } from "../day-closed";
import { readMyClosing } from "../my-closing";
import { PageLoading } from "../page-loading";
import { NudgePicker } from "../nudge-picker";
import { readSignedIn } from "../signed-in";
import { CloseTheDay } from "./close-the-day";

export const metadata: Metadata = { title: "Close the day · CommonBoard" };

// Close the day, at its own address so Home's button, the nudge and a bookmark can open it: what
// was finished today, each card still open on My Day and This evening with Tomorrow, Someday or
// Let it go, how the day felt and one line. The page stands on the sky, not in the window: its
// head, then the sheet. Once the day is closed this address shows Day closed, as Home does.
export default function CloseTheDayPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <CloseTheDayView />
    </Suspense>
  );
}

async function CloseTheDayView() {
  const { now, day, closing } = await readMyClosing();
  if (closing) return <DayClosed closing={closing} />;

  const { db, workspace } = await readSignedIn();
  const [work, picks, done, { nudgeAt }] = await Promise.all([
    listMyWork(db, workspace.id),
    listMyDayByPart(db, day),
    listDoneToday(db, workspace.id, day),
    readMySettings(db),
  ]);
  const open = stillOpen(work, picks).map(({ card, part, meta }) => ({
    id: card.id,
    title: card.title,
    colour: card.board.colour,
    part,
    meta,
  }));

  const stamp = closingStamp(now, workspace.timeZone);

  return (
    <div data-on-sky className="flex w-full flex-col md:px-9 md:pt-6 md:pb-10">
      <div className="mx-auto w-full max-w-[760px]">
        <header className="flex items-end gap-3 px-5 pt-2 pb-[18px] md:items-center md:gap-4 md:p-0">
          <FluentEmoji name="crescent_moon" size={64} className="max-md:size-12" />
          <div className="min-w-0">
            <p className="m-0 text-[13px] leading-[18px] font-semibold text-on-sky-soft">
              <span className="max-md:hidden">{stamp.long}</span>
              <span className="md:hidden">{stamp.short}</span>
            </p>
            <h1 className="m-0 mt-[2px] font-display text-[30px] leading-[34px] font-semibold tracking-[-0.02em] text-on-sky md:text-[40px] md:leading-[44px]">
              Closing the day
            </h1>
          </div>
          <Link
            href="/"
            aria-label="Back to Home"
            className="ml-auto flex size-11 flex-none items-center justify-center self-center rounded-full text-on-sky outline-offset-2 hover:bg-sky-row-hover focus-visible:outline-2 focus-visible:outline-on-sky"
          >
            <X size={22} strokeWidth={2.2} aria-hidden="true" />
          </Link>
        </header>
        <CloseTheDay day={day} done={done} open={open} nudge={<NudgePicker nudgeAt={nudgeAt} look="foot" />} />
      </div>
    </div>
  );
}
