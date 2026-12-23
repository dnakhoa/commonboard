import { describe, expect, it } from "vitest";
import { agentFor } from "../../test/db/agent";
import { seedPerson } from "../../test/db/harness";
import { addDays } from "@/lib/calendar/calendar";
import { shareBoard } from "@/server/sharing";

type Told = { card: string; title: string; column: string; column_type: string };
type Column = { column: string; type: string; cards?: { card: string; title: string }[]; cards_in_column: number };

/** A person with an agent and one board, "Office move". */
async function agentWithBoard(label = "agent") {
  const person = await seedPerson(label);
  const agent = await agentFor(person);
  const board = await agent.call("create_board", { name: "Office move" });
  return { person, agent, code: board.code as string, link: board.link as string };
}

describe("an agent reading", () => {
  it("lists the boards the person can open, with links to the site", async () => {
    const { agent, code } = await agentWithBoard();
    expect(await agent.call("list_boards")).toEqual({
      boards: [{ board: "Office move", code, link: `https://commonboard.example/b/office-move-${code}` }],
    });
  });

  it("reads a board, and keeps finished cards out until asked", async () => {
    const { agent } = await agentWithBoard();
    await agent.call("add_card", { board: "Office move", title: "Book the movers" });
    const old = (await agent.call("add_card", { board: "Office move", title: "Give notice" })).added as Told;
    await agent.call("finish_card", { card: old.card });

    const columns = (await agent.call("read_board", { board: "office move" })).columns as Column[];
    expect(columns.map((column) => column.column)).toEqual(["To do", "Doing", "Waiting", "Done", "Not doing"]);
    expect(columns[0].cards?.map((card) => card.title)).toEqual(["Book the movers"]);
    expect(columns[3]).toEqual({ column: "Done", type: "done", cards_in_column: 1 });

    const all = (await agent.call("read_board", { board: "Office move", include_finished: true })).columns as Column[];
    expect(all[3].cards?.map((card) => card.title)).toEqual(["Give notice"]);
  });

  it("finds cards by words in the title or notes, by label, by type and by due day", async () => {
    const { agent } = await agentWithBoard();
    const { today } = (await agent.call("get_today")) as { today: string };
    const add = (input: object) => agent.call("add_card", { board: "Office move", ...input });
    await add({ title: "Book the movers", due: addDays(today, 2), labels: ["Vendors"] });
    await add({ title: "Order boxes", notes: "Ask the movers for 50% off", due: addDays(today, 9) });
    await add({ title: "Pack the kitchen", column: "doing", due: addDays(today, -1) });

    const titles = async (input: object) =>
      ((await agent.call("search_cards", { ...input })).cards as Told[] | undefined)?.map((card) => card.title) ?? [];
    expect(await titles({ text: "MOVERS" })).toEqual(["Book the movers", "Order boxes"]);
    expect(await titles({ text: "50% off" })).toEqual(["Order boxes"]);
    expect(await titles({ text: "5_% off" })).toEqual([]);
    expect(await titles({ label: "vendors" })).toEqual(["Book the movers"]);
    expect(await titles({ column_types: ["doing"] })).toEqual(["Pack the kitchen"]);
    expect(await titles({ due_within_days: 7 })).toEqual(["Book the movers"]);
    expect(await titles({ limit: 1 })).toEqual(["Pack the kitchen"]);
  });

  it("says what today holds: the plan, what is late and what is in hand", async () => {
    const { agent } = await agentWithBoard();
    const { today } = (await agent.call("get_today")) as { today: string };
    const add = (input: object) => agent.call("add_card", { board: "Office move", ...input });
    await add({ title: "Sign the lease", plan_for: "my_day" });
    await add({ title: "Water the plants", plan_for: "this_evening" });
    await add({ title: "Pay the deposit", due: addDays(today, -3) });
    await add({ title: "Call the landlord", column: "Waiting", due: today });

    const day = (await agent.call("get_today")) as Record<string, Told[]>;
    const titles = (key: string) => day[key]?.map((card) => card.title);
    expect(titles("my_day")).toEqual(["Sign the lease"]);
    expect(titles("this_evening")).toEqual(["Water the plants"]);
    expect(titles("overdue")).toEqual(["Pay the deposit"]);
    expect(titles("due_today")).toEqual(["Call the landlord"]);
    expect(titles("waiting")).toEqual(["Call the landlord"]);
  });
});

describe("an agent changing cards", () => {
  it("adds a card with everything known about it", async () => {
    const { agent, code } = await agentWithBoard();
    const { added } = await agent.call("add_card", {
      board: code,
      title: "Book the movers",
      notes: "Two quotes at least",
      due: "2030-01-15",
      starts: "2030-01-10",
      checklist: ["Get quotes", "Pick one"],
      links: ["https://movers.example/quote"],
      labels: ["Vendors"],
    });
    expect(added).toMatchObject({
      card: `${code}#1`,
      title: "Book the movers",
      column: "To do",
      due: "2030-01-15",
      starts: "2030-01-10",
      notes: "Two quotes at least",
      labels: ["Vendors"],
      checklist: [
        { text: "Get quotes", done: false },
        { text: "Pick one", done: false },
      ],
      links: [{ url: "https://movers.example/quote" }],
    });
  });

  it("keeps the card and says what it could not add", async () => {
    const { agent } = await agentWithBoard();
    const made = await agent.call("add_card", { board: "Office move", title: "Book the movers", links: ["not a link"] });
    expect(made.added).toMatchObject({ title: "Book the movers" });
    expect(made.could_not).toEqual([expect.stringContaining("Link not a link: ")]);
  });

  it("changes only what it is given, and clears a day with null", async () => {
    const { agent } = await agentWithBoard();
    const { added } = await agent.call("add_card", { board: "Office move", title: "Book movers", notes: "One", due: "2030-01-15", labels: ["A"] });
    const { card } = added as Told;

    const { now } = await agent.call("update_card", { card, title: "Book the movers", add_to_notes: "Two", add_labels: ["B"], remove_labels: ["a"] });
    expect(now).toMatchObject({ title: "Book the movers", notes: "One\nTwo", due: "2030-01-15", labels: ["B"] });

    const cleared = (await agent.call("update_card", { card, due: null, repeats: { days_after_done: 7 } })).now as Told;
    expect(cleared).not.toHaveProperty("due");
    expect(cleared).toMatchObject({ title: "Book the movers", repeats: "A week after done" });
  });

  it("moves, places and finishes a card, and undoes exactly that move", async () => {
    const { agent } = await agentWithBoard();
    const add = async (title: string, column?: string) =>
      ((await agent.call("add_card", { board: "Office move", title, column })).added as Told).card;
    const first = await add("Pack the kitchen", "Doing");
    const card = await add("Book the movers");

    await agent.call("move_card", { card, to_column: "Doing", above: first });
    const [, doing] = (await agent.call("read_board", { board: "Office move" })).columns as Column[];
    expect(doing.cards?.map((each) => each.title)).toEqual(["Book the movers", "Pack the kitchen"]);

    const done = await agent.call("finish_card", { card });
    expect(done.now).toMatchObject({ column: "Done", column_type: "done" });
    const undone = await agent.call("undo_move", { card, undo_with: done.undo_with });
    expect(undone.now).toMatchObject({ column: "Doing" });
    await agent.refused("undo_move", { card, undo_with: done.undo_with });
  });

  it("ticks and removes checklist items, and refuses ids from another card", async () => {
    const { agent } = await agentWithBoard();
    const add = async (title: string) =>
      (await agent.call("add_card", { board: "Office move", title, checklist: ["One", "Two"] })).added as Told & {
        checklist: { id: string }[];
      };
    const mine = await add("Mine");
    const other = await add("Other");

    const { now } = await agent.call("update_checklist", {
      card: mine.card,
      tick: [mine.checklist[0].id],
      remove: [mine.checklist[1].id],
      add: ["Three"],
    });
    expect((now as typeof mine).checklist).toMatchObject([
      { text: "One", done: true },
      { text: "Three", done: false },
    ]);
    expect(await agent.refused("update_checklist", { card: mine.card, tick: [other.checklist[0].id] })).toContain("Not on this card");
  });

  it("archives a card and brings it back", async () => {
    const { agent } = await agentWithBoard();
    const { card } = (await agent.call("add_card", { board: "Office move", title: "Old idea" })).added as Told;
    await agent.call("archive_card", { card });
    expect(await agent.refused("finish_card", { card })).toBe('"Old idea" is archived. Restore it first with archive_card.');
    expect((await agent.call("archive_card", { card, archived: false })).now).toMatchObject({ title: "Old idea", column: "To do" });
  });
});

describe("an agent planning the day", () => {
  it("holds to three in My Day and passes on why", async () => {
    const { agent } = await agentWithBoard();
    const cards: string[] = [];
    for (const title of ["One", "Two", "Three", "Four"]) {
      cards.push(((await agent.call("add_card", { board: "Office move", title })).added as Told).card);
    }
    for (const card of cards.slice(0, 3)) await agent.call("plan_day", { card, where: "my_day" });
    expect(await agent.refused("plan_day", { card: cards[3], where: "my_day" })).toContain("My Day holds three");

    const { today } = await agent.call("plan_day", { card: cards[0], where: "nowhere" });
    expect((today as { my_day: Told[] }).my_day.map((card) => card.title)).toEqual(["Two", "Three"]);
  });

  it("parks a card for Someday and brings it back into today", async () => {
    const { agent } = await agentWithBoard();
    const { card } = (await agent.call("add_card", { board: "Office move", title: "Paint the office" })).added as Told;
    expect((await agent.call("park_card", { card })).now).toMatchObject({ column_type: "set_aside" });
    const back = await agent.call("park_card", { card, bring_back: true });
    expect(back.now).toMatchObject({ column_type: "todo" });
    expect(back.today).toMatchObject({ my_day: [{ title: "Paint the office" }] });
  });

  it("closes the day with the person's words, and opens it again", async () => {
    const { agent } = await agentWithBoard();
    const { card } = (await agent.call("add_card", { board: "Office move", title: "Sign the lease", plan_for: "my_day" })).added as Told;
    await agent.call("close_day", { cards: [{ card, choice: "let_go" }], feeling: "calm", line: "Good enough." });
    expect((await agent.call("get_today")).day_closed).toEqual({ feeling: "calm", line: "Good enough." });
    await agent.call("close_day", { reopen: true });
    expect(await agent.call("get_today")).not.toHaveProperty("day_closed");
  });
});

describe("what an agent can't do", () => {
  it("sees nothing of a stranger's boards, whatever it guesses", async () => {
    const { agent, code } = await agentWithBoard("owner");
    await agent.call("add_card", { board: code, title: "Private" });
    const stranger = await agentFor(await seedPerson("stranger"));

    expect(await stranger.refused("read_board", { board: code })).toContain("There are no boards yet");
    expect(await stranger.refused("read_card", { card: `${code}#1` })).toBe(`There's no card ${code}#1 on a board you can open.`);
    expect(await stranger.call("search_cards", { text: "Private" })).toEqual({ found: 0 });
  });

  it("reads but can't change a board its person may only view", async () => {
    const { person, agent, code } = await agentWithBoard("owner");
    await agent.call("add_card", { board: code, title: "Book the movers" });
    const viewer = await seedPerson("viewer");
    const boards = await person.db.from("boards").select("id").eq("code", code).single();
    await shareBoard(person.db, boards.data!.id, viewer.email, "viewer");

    const theirs = await agentFor(viewer);
    expect(await theirs.call("read_card", { card: `${code}#1` })).toMatchObject({ title: "Book the movers" });
    await theirs.refused("finish_card", { card: `${code}#1` });
    await theirs.refused("add_card", { board: code, title: "Mine now" });
    expect(await agent.call("read_card", { card: `${code}#1` })).toMatchObject({ column: "To do" });
  });

  it("is offered no tool that changes anything when started read-only", async () => {
    const person = await seedPerson("reader");
    const { client } = await agentFor(person, { readOnly: true });
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).toSorted()).toEqual(["get_today", "list_boards", "read_board", "read_card", "search_cards"]);
    expect(tools.every((tool) => tool.annotations?.readOnlyHint)).toBe(true);
    const { prompts } = await client.listPrompts();
    expect(prompts.map((prompt) => prompt.name).toSorted()).toEqual(["look_back", "whats_next"]);
  });
});
