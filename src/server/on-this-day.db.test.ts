import { describe, expect, it } from "vitest";
import { addDays, todayIn } from "@/lib/calendar/calendar";
import { yearAgoDays } from "@/lib/home/on-this-day";
import { backdateLatestHistory } from "../../test/db/harness";
import { boardWithTeam, column } from "../../test/db/team";
import { createCard, moveCard } from "./cards";
import { listOnThisDay } from "./on-this-day";

// Seven hours ahead of UTC all year, so a local day and its UTC day differ in the evening.
const TIME_ZONE = "Asia/Ho_Chi_Minh";

/** The instant it is at `time` on `day` in Ho Chi Minh City. */
function local(day: string, time: string): Date {
  return new Date(`${day}T${time}:00+07:00`);
}

describe("On this day", () => {
  it("lists the cards finished on this date a year ago, each once and the latest first", async () => {
    const { member, stranger, workspace, board } = await boardWithTeam();
    const days = yearAgoDays(todayIn(new Date(), TIME_ZONE));
    const yearAgo = days[0];
    const dayBefore = local(addDays(yearAgo, -1), "23:30");
    const dayAfter = local(addDays(yearAgo, 1), "00:30");
    const todo = column(board, "To do").id;
    const doing = column(board, "Doing").id;
    const done = column(board, "Done").id;

    async function move(cardId: string, columnId: string, at: Date) {
      await moveCard(member.db, cardId, { columnId });
      backdateLatestHistory(cardId, at);
    }

    const [flights, passport, lateNight, earlyMorning, started] = await Promise.all(
      ["Book flights", "Renew passport", "Late night", "Early morning", "Started only"].map((t) =>
        createCard(member.db, todo, t),
      ),
    );
    // Finished, reopened and finished again on the day: it shows once, at its last finish.
    await move(passport.id, done, local(yearAgo, "09:00"));
    await move(passport.id, doing, local(yearAgo, "09:30"));
    await move(passport.id, done, local(yearAgo, "15:00"));
    await move(flights.id, done, local(yearAgo, "20:00"));
    await move(lateNight.id, done, dayBefore);
    // Still the same day in UTC, but the next morning where the workspace is.
    await move(earlyMorning.id, done, dayAfter);
    await move(started.id, doing, local(yearAgo, "11:00"));

    const found = await listOnThisDay(member.db, workspace.id, days, TIME_ZONE);
    expect(found.total).toBe(2);
    expect(found.cards).toEqual([
      { id: flights.id, title: "Book flights", boardName: "Open day", finishedOn: yearAgo },
      { id: passport.id, title: "Renew passport", boardName: "Open day", finishedOn: yearAgo },
    ]);

    // Someone who can't open the board sees nothing of it.
    expect(await listOnThisDay(stranger.db, workspace.id, days, TIME_ZONE)).toEqual({ cards: [], total: 0 });
  });
});
