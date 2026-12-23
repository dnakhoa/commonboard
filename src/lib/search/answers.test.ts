import { describe, expect, it } from "vitest";
import { type Answer, answersFor, type SearchBoard, type SearchCard, type SearchIndex, wordsOf } from "./answers";

const people = [
  { id: "me", name: "Mara Ilsley", isMe: true },
  { id: "tom", name: "Tom Baxter", isMe: false },
];
const office: SearchBoard = {
  id: "office",
  code: "aaaa1111",
  name: "Office move",
  icon: null,
  canEdit: true,
  people,
  columns: [
    { id: "o-todo", name: "To do", type: "todo" },
    { id: "o-doing", name: "Doing", type: "doing" },
    { id: "o-waiting", name: "Waiting", type: "waiting" },
    { id: "o-done", name: "Done", type: "done" },
  ],
};
const home: SearchBoard = {
  id: "home",
  code: "bbbb2222",
  name: "Personal",
  icon: null,
  canEdit: true,
  people: [people[0]],
  columns: [
    { id: "h-todo", name: "Next", type: "todo" },
    { id: "h-someday", name: "Someday", type: "set_aside" },
  ],
};
const card = (id: string, title: string, columnId: string, extra: Partial<SearchCard> = {}): SearchCard => ({
  id,
  title,
  boardId: columnId.startsWith("o-") ? "office" : "home",
  columnId,
  dueOn: null,
  assigneeId: null,
  pickedFor: null,
  ...extra,
});
const index: SearchIndex = {
  boards: [home, office],
  cards: [
    card("movers", "Book the movers", "o-doing", { dueOn: "2026-12-24", assigneeId: "tom" }),
    card("carpet", "Quote for carpet cleaning", "o-todo"),
    card("lease", "Lease signed copy from the landlord", "o-waiting"),
    card("internet", "Cancel the old internet contract", "o-done"),
    card("cream", "Sun cream", "h-todo"),
  ],
};
// A Thursday.
const now = { today: "2026-12-24", boardId: "office" };

const says = ({ before, title, after }: Answer) => [before, title, after].filter(Boolean).join(" ");
const asked = (text: string, at: Parameters<typeof answersFor>[2] = now, from = index) => answersFor(text, from, at);
const first = (text: string, at = now) => says(asked(text, at)[0]);

describe("a card in today's plan already", () => {
  const picked = (pickedFor: "day" | "evening") => ({
    ...index,
    cards: index.cards.map((each) => (each.id === "movers" ? { ...each, pickedFor } : each)),
  });

  it("can be taken off it", () => {
    expect(says(asked("movers off my day", now, picked("day"))[0])).toBe("Take Book the movers off My Day");
    expect(says(asked("movers off this evening", now, picked("evening"))[0])).toBe("Take Book the movers off This evening");
  });

  it("isn't taken off it by the words that put it there", () => {
    expect(says(asked("movers my day", now, picked("day"))[0])).toBe("Put Book the movers in My Day");
  });

  it("isn't offered to go there again when nothing is typed", () => {
    const at = { ...now, lastCardId: "movers" };
    expect(asked("", at).map(says)).toContain("Put Book the movers in My Day");
    expect(asked("", at, picked("evening")).map(says)).not.toContain("Put Book the movers in My Day");
  });
});

describe("naming a card and what to do with it", () => {
  it("takes the words in any order, with or without the small ones", () => {
    for (const text of ["movers done", "done movers", "move the movers to done", "finish movers", "Movers, done!"]) {
      expect(first(text)).toBe("Move Book the movers to Done");
    }
  });

  it("dates a card by a weekday, tomorrow, or a date", () => {
    const carpet = (text: string) => asked(text)[0];
    expect(carpet("friday carpet")).toMatchObject({ after: "due Friday", where: "Fri 25 Dec", act: { does: "due", day: "2026-12-25" } });
    expect(carpet("carpet tomorrow")).toMatchObject({ after: "due tomorrow", act: { day: "2026-12-25" } });
    expect(carpet("carpet next week")).toMatchObject({ act: { day: "2026-12-28" } });
    expect(carpet("carpet 6 jan")).toMatchObject({ after: "due Wed 6 Jan", act: { day: "2027-01-06" } });
    expect(carpet("carpet 28th")).toMatchObject({ act: { day: "2026-12-28" } });
  });

  it("offers today as My Day first, then as a due day", () => {
    const offered = asked("carpet today").filter((answer) => answer.group === "Do");
    expect(offered.map(says)).toEqual(["Put Quote for carpet cleaning in My Day", "Make Quote for carpet cleaning due today"]);
  });

  it("takes a date off only when there is one", () => {
    expect(first("movers no date")).toBe("Take the date off Book the movers");
    expect(asked("carpet no date").filter((answer) => answer.group === "Do")).toEqual([]);
  });

  it("gives a card to someone on its board, or to nobody", () => {
    expect(first("carpet tom")).toBe("Give Quote for carpet cleaning to Tom Baxter");
    expect(first("carpet me")).toBe("Give Quote for carpet cleaning to you");
    expect(first("movers nobody")).toBe("Leave Book the movers with nobody");
  });

  it("only moves a finished card back", () => {
    expect(asked("internet friday").some((answer) => answer.act.does === "due")).toBe(false);
    expect(first("internet to do")).toBe("Move Cancel the old internet contract to To do");
  });

  it("changes nothing on a board the person only reads, and adds nothing to it", () => {
    const read = { ...index, boards: [{ ...office, canEdit: false }] };
    expect(asked("movers done", now, read).filter((answer) => answer.act.does !== "go")).toEqual([]);
  });
});

describe("the last card", () => {
  const withLast = { ...now, lastCardId: "lease" };

  it("is what a change alone is about", () => {
    expect(first("done", withLast)).toBe("Move Lease signed copy from the landlord to Done");
    expect(first("focus", withLast)).toBe("Focus on Lease signed copy from the landlord");
    expect(asked("focus").some((answer) => answer.act.does === "focus")).toBe(false);
  });

  it("gets what usually comes next when nothing is typed", () => {
    const offered = asked("", withLast).filter((answer) => answer.group.startsWith("For"));
    expect(offered.map(({ before, after }) => `${before} ${after}`.trim())).toEqual([
      "Move to Done",
      "Put in My Day",
      "Make due tomorrow",
      "Focus on",
    ]);
  });
});

describe("opening and going", () => {
  it("puts a named card first, then what usually comes next for it", () => {
    const [open, ...rest] = asked("lease");
    expect(open).toMatchObject({ group: "Cards", where: "Office move · Waiting", act: { href: "/b/office-move-aaaa1111?card=lease" } });
    expect(says(rest[0])).toBe("Move Lease signed copy from the landlord to Done");
  });

  it("finds cards by their board and column too", () => {
    expect(asked("office waiting").find((answer) => answer.group === "Cards")?.title).toBe("Lease signed copy from the landlord");
  });

  it("knows the pages, the boards and a board's timeline", () => {
    expect(asked("cal").find((answer) => answer.group === "Go to")?.title).toBe("Calendar");
    expect(asked("office").find((answer) => answer.group === "Go to")?.act).toEqual({ does: "go", href: "/b/office-move-aaaa1111" });
    expect(asked("office timeline").find((answer) => answer.where === "Timeline")?.act).toEqual({
      does: "go",
      href: "/b/office-move-aaaa1111?view=timeline",
    });
  });
});

describe("adding", () => {
  const adds = (text: string, at = now) => asked(text, at).filter((answer) => answer.group === "Add");

  it("can make a card of anything, on this board or the first one", () => {
    expect(adds("buy milk").map(says)).toEqual(["Add Buy milk to Office move", "Add Buy milk to Personal"]);
    expect(adds("buy milk", { today: now.today, boardId: "home" }).map(says)).toEqual(["Add Buy milk to Personal"]);
    expect(adds("buy milk #pers").map(says)).toEqual(["Add Buy milk to Personal"]);
  });

  it("reads the plan words as Home's quick add does", () => {
    expect(adds("buy milk tomorrow")[0]).toMatchObject({ title: "Buy milk", where: "due Fri 25 Dec", act: { capture: { due: "2026-12-25" } } });
  });

  it("uses a board's Someday column only when it has one", () => {
    const [onOffice, onPersonal] = adds("learn piano someday");
    expect(onOffice).toMatchObject({ where: "To do", act: { capture: { someday: false } } });
    expect(onPersonal).toMatchObject({ where: "Someday", act: { capture: { someday: true } } });
  });
});

it("gives every answer its own id", () => {
  for (const text of ["", "o", "the", "movers done", "carpet friday", "office", "28th carpet", "carpet due", "carpet for"]) {
    const ids = asked(text, { ...now, boardId: "office" }).map((answer) => answer.id);
    expect(new Set(ids).size, text).toBe(ids.length);
  }
});

it("compares words without case, accents or punctuation", () => {
  expect(wordsOf("Café, Đà Nẵng: 2nd!")).toEqual(["cafe", "da", "nang", "2nd"]);
});
