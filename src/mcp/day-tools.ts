// The tools for the person's own day: what goes in My Day and This evening, what is parked for
// Someday, and closing the day. These are theirs alone; nobody else on a board sees them.

import { z } from "zod";
import { addDays } from "@/lib/calendar/calendar";
import { closeDay, reopenDay } from "@/server/day-closings";
import { findCards } from "@/server/find-cards";
import { EVENING_SIZE, listMyDayByPart, MY_DAY_SIZE, pickForMyDay, unpickFromMyDay } from "@/server/my-day";
import { bringToToday, sendToSomeday } from "@/server/someday";
import { type AgentContext, cardRef, refuse } from "./context";
import { CARD, describeCard } from "./read-tools";
import { tool } from "./tool";

/** Today's plan as it stands after a change. */
async function planNow(context: AgentContext) {
  const picks = await listMyDayByPart(context.db, await context.today());
  const { cards } = await findCards(context.db, { ids: [...picks.day, ...picks.evening], limit: 50 });
  const named = (ids: string[]) =>
    ids.flatMap((id) => {
      const card = cards.find((each) => each.id === id);
      return card ? [{ card: cardRef(card.board.code, card.number), title: card.title }] : [];
    });
  return { my_day: named(picks.day), this_evening: named(picks.evening) };
}

export const planDay = tool({
  name: "plan_day",
  title: "Plan the day",
  description: `Puts a card in today's plan, or takes it out. My Day holds ${MY_DAY_SIZE} cards and This evening holds ${EVENING_SIZE}, on purpose: when one is full, ask the person what should give way.`,
  input: z.object({
    card: CARD,
    where: z.enum(["my_day", "this_evening", "tomorrow", "nowhere"]).describe("tomorrow puts it in tomorrow's My Day; nowhere takes it out of today."),
  }),
  repeatable: true,
  async run(context, { card: ref, where }) {
    const card = await context.findCard(ref);
    if (where === "nowhere") await unpickFromMyDay(context.db, card.id);
    else if (where === "tomorrow") {
      await pickForMyDay(context.db, card.id, { day: addDays(await context.today(), 1) });
      return { planned_for_tomorrow: card.title, today: await planNow(context) };
    } else await pickForMyDay(context.db, card.id, { part: where === "my_day" ? "day" : "evening" });
    return { today: await planNow(context) };
  },
});

export const somedayCard = tool({
  name: "park_card",
  title: "Park a card, or bring it back",
  description:
    "Sends a card to its board's Someday (its first set-aside column), or with bring_back takes a parked card into today's My Day and its board's first to-do column.",
  input: z.object({ card: CARD, bring_back: z.boolean().optional().describe("False unless said.") }),
  async run(context, { card: ref, bring_back = false }) {
    const card = await context.findCard(ref);
    if (bring_back) {
      await bringToToday(context.db, card.id);
      return { now: await describeCard(context, card.id), today: await planNow(context) };
    }
    const sent = await sendToSomeday(context.db, card.id);
    if (sent.columnNeeded) {
      throw refuse(
        `${card.board.name} has no set-aside column to park it in. Ask the person, then add one with add_column (type set_aside).`,
      );
    }
    return { now: await describeCard(context, card.id), undo_with: sent.moveId };
  },
});

export const closeDayTool = tool({
  name: "close_day",
  title: "Close the day, or open it again",
  description:
    "Closes today: says what happens to each card still open in today's plan, how the day felt and one line about it. The feeling and the line are the person's own words, so ask for them and never make them up. With reopen, opens today again; choices already applied stay.",
  input: z.object({
    cards: z
      .array(
        z.object({
          card: CARD,
          choice: z.enum(["tomorrow", "someday", "let_go"]).describe("let_go only takes it out of the plan; the card stays on its board."),
        }),
      )
      .max(MY_DAY_SIZE + EVENING_SIZE)
      .optional(),
    feeling: z.enum(["calm", "good", "tired", "meh", "stressed"]).optional(),
    line: z.string().max(80).optional(),
    reopen: z.boolean().optional(),
  }),
  async run(context, { cards = [], feeling, line = "", reopen = false }) {
    const day = await context.today();
    if (reopen) {
      await reopenDay(context.db, day);
      return { open: day, today: await planNow(context) };
    }
    const rows = await Promise.all(cards.map(async ({ card, choice }) => ({ row: await context.findCard(card), choice })));
    const { didNotFit } = await closeDay(context.db, {
      day,
      choices: rows.map(({ row, choice }) => ({ card: row.id, choice })),
      feeling: feeling ?? null,
      line,
    });
    return {
      closed: day,
      no_room_tomorrow: rows.filter(({ row }) => didNotFit.includes(row.id)).map(({ row }) => ({ card: row.ref, title: row.title })),
    };
  },
});

export const DAY_TOOLS = [planDay, somedayCard, closeDayTool];
