import type { Metadata } from "next";
import { Suspense } from "react";
import { cardPath } from "@/lib/boards/board-link";
import { todayIn } from "@/lib/calendar/calendar";
import { stillOpen } from "@/lib/home/close-day";
import { todaySections } from "@/lib/home/today";
import { listMyDayByPart } from "@/server/my-day";
import { listMyWork } from "@/server/work";
import { readSignedIn } from "../signed-in";
import { FocusRoom } from "./focus-room";

export const metadata: Metadata = { title: "Focus · CommonBoard" };

// The focus room, at its own address: the garden, the time, and the one card in hand, with nothing
// else on the screen (the navigation steps aside for whatever carries data-focus-room). With no
// focus running it offers today's cards to start on.
export default function FocusPage() {
  return (
    <Suspense
      fallback={
        <div data-focus-room data-on-sky aria-busy="true">
          <span className="sr-only">Loading…</span>
        </div>
      }
    >
      <FocusView />
    </Suspense>
  );
}

async function FocusView() {
  const { db, me, workspace } = await readSignedIn();
  // Read after the request's own data, so the day is this visit's, not prerendered.
  const now = new Date();
  const [work, picks] = await Promise.all([
    listMyWork(db, workspace.id),
    listMyDayByPart(db, todayIn(now, workspace.timeZone)),
  ]);
  const planned = stillOpen(work, picks).map(({ card }) => card);
  const offered = planned.length > 0 ? planned : todaySections(work, now, me).doing;

  return (
    <FocusRoom
      served={now.getTime()}
      timeZone={workspace.timeZone}
      isPlanned={planned.length > 0}
      offered={offered.slice(0, 5).map((card) => ({
        id: card.id,
        title: card.title,
        href: cardPath(card.board, card.id),
        icon: card.board.icon,
        colour: card.board.colour,
      }))}
    />
  );
}
