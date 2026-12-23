import { describe, expect, it } from "vitest";
import type { Column } from "@/server/boards";
import { cardRef, matchBoard, matchColumn, parseCardRef } from "./context";

const boards = [
  { code: "3f2a9c1b", name: "Office move" },
  { code: "0badcafe", name: "Hiring" },
  { code: "deadbeef", name: "Hiring" },
];

const refusal = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    return (error as { message: string }).message;
  }
};

describe("a card's name for an agent", () => {
  it("reads back what it writes", () => {
    expect(parseCardRef(cardRef("3f2a9c1b", 12))).toEqual({ code: "3f2a9c1b", number: 12 });
  });

  it("takes capitals, stray spaces and a card's id", () => {
    expect(parseCardRef(" 3F2A9C1B # 12 ")).toEqual({ code: "3f2a9c1b", number: 12 });
    expect(parseCardRef("6F9619FF-8B86-D011-B42D-00C04FC964FF")).toEqual({ id: "6f9619ff-8b86-d011-b42d-00c04fc964ff" });
  });

  it("refuses anything else", () => {
    for (const ref of ["", "12", "#12", "3f2a9c1b", "3f2a9c1b#0", "3f2a9c1b#-1", "Office move#12"]) {
      expect(parseCardRef(ref)).toBeNull();
    }
  });
});

describe("finding the board an agent means", () => {
  it("goes by name whatever the case, by code, and by link", () => {
    expect(matchBoard(boards, "office MOVE").code).toBe("3f2a9c1b");
    expect(matchBoard(boards, "deadbeef").code).toBe("deadbeef");
    expect(matchBoard(boards, "https://commonboard.example/b/hiring-0badcafe?view=list").code).toBe("0badcafe");
  });

  it("asks for the code when two boards share a name", () => {
    expect(refusal(() => matchBoard(boards, "Hiring"))).toBe(
      '2 boards are called "Hiring". Use the code: 0badcafe, deadbeef.',
    );
  });

  it("says which boards there are when none matches", () => {
    expect(refusal(() => matchBoard(boards.slice(0, 2), "Budget"))).toBe(
      'No open board is called "Budget". The boards are: Office move, Hiring.',
    );
    expect(refusal(() => matchBoard([], "Budget"))).toBe("There are no boards yet. Make one first.");
  });
});

describe("finding the column an agent means", () => {
  const column = (id: string, name: string, type: Column["type"]): Column => ({ id, name, type, limit: null });
  const columns = [
    column("1", "To read", "todo"),
    column("2", "Doing", "waiting"),
    column("3", "Reading", "doing"),
    column("4", "Parked", "set_aside"),
  ];

  it("prefers the name over the type", () => {
    expect(matchColumn(columns, "doing").id).toBe("2");
  });

  it("falls back to the leftmost column of a type, however it is written", () => {
    expect(matchColumn(columns, "todo").id).toBe("1");
    expect(matchColumn(columns, "Set aside").id).toBe("4");
  });

  it("names the columns when none matches", () => {
    expect(refusal(() => matchColumn(columns, "Archive"))).toBe(
      'There\'s no column called "Archive". The columns are: To read, Doing, Reading, Parked.',
    );
  });
});
