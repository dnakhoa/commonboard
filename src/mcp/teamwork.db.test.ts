// An agent on a board with other people on it, and with fields and templates of its own. Two people
// share "Office move": Kit, who made it and whose agent this is, and Minh, an editor.

import { beforeEach, describe, expect, it } from "vitest";
import { type Agent, agentFor } from "../../test/db/agent";
import { type Person, seedPerson } from "../../test/db/harness";
import { addComment, listCardComments } from "@/server/comments";
import { addField, listFields } from "@/server/fields";
import { listNotifications } from "@/server/notifications";
import { shareBoard } from "@/server/sharing";
import { addCardTemplate } from "@/server/templates";

type Told = { card: string; title: string };
type Thread = { id: string; by: string; said: string; replies?: { by: string; said: string }[] };

let kit: Person;
let minh: Person;
let agent: Agent;
let boardId: string;
let card: string;
let cardId: string;

async function named(label: string, name: string): Promise<Person> {
  const person = await seedPerson(label);
  await person.db.auth.updateUser({ data: { display_name: name } });
  return person;
}

beforeEach(async () => {
  [kit, minh] = await Promise.all([named("kit", "Kit Ferreira"), named("minh", "Minh Tran")]);
  agent = await agentFor(kit);
  const { code } = await agent.call("create_board", { name: "Office move" });
  const { data } = await kit.db.from("boards").select("id").eq("code", code as string).single();
  boardId = data!.id;
  await shareBoard(kit.db, boardId, minh.email, "editor");
  card = ((await agent.call("add_card", { board: "Office move", title: "Book the movers" })).added as Told).card;
  cardId = (await kit.db.from("cards").select("id").single()).data!.id;
});

describe("people", () => {
  it("are listed with their board, and given cards by name, first name or email", async () => {
    expect((await agent.call("read_board", { board: "Office move" })).people).toEqual([
      { name: "Kit Ferreira", role: "owner", you: true },
      { name: "Minh Tran", role: "editor" },
    ]);
    for (const who of ["Minh Tran", "minh", "@Minh", minh.email]) {
      await agent.call("update_card", { card, assign_to: null });
      const { now } = await agent.call("update_card", { card, assign_to: who });
      expect(now).toMatchObject({ assigned_to: "Minh Tran" });
    }
    const { now } = await agent.call("update_card", { card, assign_to: null });
    expect(now).not.toHaveProperty("assigned_to");
  });

  it("who are the person themselves are called you, and their cards can be found", async () => {
    const added = await agent.call("add_card", { board: "Office move", title: "Order boxes", assign_to: "me" });
    expect(added).toMatchObject({ added: { assigned_to: "you" } });
    await agent.call("update_card", { card, assign_to: "Minh" });

    const titles = async (assigned_to: string) =>
      ((await agent.call("search_cards", { assigned_to })).cards as Told[]).map((found) => found.title);
    expect(await titles("me")).toEqual(["Order boxes"]);
    expect(await titles("Minh Tran")).toEqual(["Book the movers"]);
  });

  it("who aren't on the board can't be given a card, and the answer says who is", async () => {
    const { now, could_not } = await agent.call("update_card", { card, assign_to: "Priya" });
    expect(now).not.toHaveProperty("assigned_to");
    expect(could_not).toEqual([expect.stringContaining("The people are: Kit Ferreira (you), Minh Tran.")]);
  });
});

describe("comments", () => {
  it("are posted as the person, reach who they mention, and can answer another", async () => {
    const theirs = await addComment(minh.db, cardId, "Which day suits?");
    const told = await agent.call("comment_on_card", { card, text: "The 15th.", reply_to: theirs, mention: ["Minh"] });
    expect(told.comments).toMatchObject([
      { id: theirs, by: "Minh Tran", said: "Which day suits?", replies: [{ by: "you", said: "The 15th." }] },
    ]);
    expect((await listNotifications(minh.db)).map((note) => note.kind)).toContain("mentioned");
    expect((await agent.call("read_card", { card })).comments).toEqual(told.comments);
  });

  it("aren't posted when someone they mention isn't on the board", async () => {
    expect(await agent.refused("comment_on_card", { card, text: "Hello", mention: ["Minh", "Priya"] })).toContain("Priya");
    expect(await listCardComments(kit.db, cardId)).toEqual([]);
  });

  it("can't answer a comment on another card", async () => {
    const other = (await agent.call("add_card", { board: "Office move", title: "Order boxes" })).added as Told;
    const elsewhere = await addComment(minh.db, cardId, "Which day suits?");
    await agent.refused("comment_on_card", { card: other.card, text: "The 15th.", reply_to: elsewhere });
    expect(await agent.call("read_card", { card: other.card })).not.toHaveProperty("comments");
  });

  it("from others wait in today's news, and reading them there leaves them unread", async () => {
    await addComment(minh.db, cardId, "Can you ring them?", { mentions: [kit.id] });
    const news = [{ card, title: "Book the movers", what: "Minh Tran mentioned you", said: "Can you ring them?" }];
    expect((await agent.call("get_today")).unread_from_others).toMatchObject(news);
    expect((await agent.call("get_today")).unread_from_others).toMatchObject(news);
  });

  it("reach nobody from an agent that only reads", async () => {
    const reader = await agentFor(kit, { readOnly: true });
    const { tools } = await reader.client.listTools();
    expect(tools.map((tool) => tool.name)).not.toContain("comment_on_card");
  });

  it("show the newest threads and count the rest", async () => {
    for (let n = 1; n <= 22; n += 1) await addComment(minh.db, cardId, `Note ${n}`);
    const read = await agent.call("read_card", { card });
    const threads = read.comments as Thread[];
    expect(threads.map((thread) => thread.said)).toEqual(Array.from({ length: 20 }, (_, n) => `Note ${n + 3}`));
    expect(read.earlier_threads).toBe(2);
  });
});

describe("custom fields", () => {
  beforeEach(async () => {
    await addField(kit.db, boardId, { name: "Budget", type: "number" });
    await addField(kit.db, boardId, { name: "Stage", type: "choice", options: [{ name: "Quoted" }, { name: "Agreed" }] });
    await addField(kit.db, boardId, { name: "Contact", type: "person" });
    await addField(kit.db, boardId, { name: "Paid", type: "checkbox" });
  });

  it("are described with their board, and set and cleared by name", async () => {
    const board = await agent.call("read_board", { board: "Office move" });
    expect(board.fields).toEqual([
      { field: "Budget", type: "number" },
      { field: "Stage", type: "choice", options: ["Quoted", "Agreed"] },
      { field: "Contact", type: "person" },
      { field: "Paid", type: "checkbox" },
    ]);

    const fields = { budget: 1200.5, Stage: "agreed", Contact: "Minh", Paid: true };
    const set = await agent.call("update_card", { card, fields });
    const shown = { Budget: 1200.5, Stage: "Agreed", Contact: "Minh Tran", Paid: true };
    expect(set).toEqual({ now: expect.objectContaining({ fields: shown }) });
    const [first] = (await agent.call("read_board", { board: "Office move" })).columns as { cards: object[] }[];
    expect(first.cards).toMatchObject([{ card, fields: shown }]);

    const cleared = await agent.call("update_card", { card, fields: { Budget: null, Contact: null, Paid: false } });
    expect(cleared.now).toMatchObject({ fields: { Stage: "Agreed" } });
    expect((cleared.now as { fields: object }).fields).toEqual({ Stage: "Agreed" });
  });

  it("say what fits when a value doesn't, and still set the ones that do", async () => {
    const fields = { Budget: "lots", Stage: "Won", Colour: "red", Paid: true };
    const { now, could_not } = await agent.call("update_card", { card, fields });
    expect(now).toMatchObject({ fields: { Paid: true } });
    expect(could_not).toEqual([
      expect.stringContaining('"Budget" takes a number'),
      expect.stringContaining("The options are: Quoted, Agreed."),
      expect.stringContaining("The fields are: Budget, Stage, Contact, Paid."),
    ]);
  });
});

describe("card templates", () => {
  it("start a card, with what else was given on top", async () => {
    await addField(kit.db, boardId, { name: "Budget", type: "number" });
    const [budget] = await listFields(kit.db, boardId);
    await addCardTemplate(kit.db, boardId, {
      name: "Supplier",
      title: "Find a",
      notes: "Ask for two references",
      checklist: ["Get quotes", "Pick one"],
      fields: { [budget.id]: 500 },
    });
    expect((await agent.call("read_board", { board: "Office move" })).templates).toEqual([
      { template: "Supplier", card_title: "Find a" },
    ]);

    const { added } = await agent.call("add_card", {
      board: "Office move",
      template: "supplier",
      title: "Find a cleaner",
      column: "Doing",
      checklist: ["Agree a day"],
      assign_to: "Minh",
    });
    expect(added).toMatchObject({
      title: "Find a cleaner",
      column: "Doing",
      assigned_to: "Minh Tran",
      notes: "Ask for two references",
      fields: { Budget: 500 },
      checklist: [{ text: "Get quotes" }, { text: "Pick one" }, { text: "Agree a day" }],
    });
  });

  it("that the board doesn't have make no card", async () => {
    const refusal = await agent.refused("add_card", { board: "Office move", template: "Invoice", title: "Pay it" });
    expect(refusal).toContain("no card templates");
    expect(await agent.call("search_cards", { text: "Pay it" })).toEqual({ found: 0 });
  });
});
