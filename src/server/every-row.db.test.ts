// The Data API cuts an answer at a thousand rows without saying so. A board, Home and Search read
// past it.

import { expect, it } from "vitest";
import { seedPerson } from "../../test/db/harness";
import { createBoard, getBoard } from "./boards";
import { importCards } from "./csv";
import { findCards } from "./find-cards";
import { readSearchIndex } from "./search";
import { listMyWork } from "./work";
import { ensureMyWorkspace } from "./workspaces";

it("reads every card when there are more than a thousand", async () => {
  const { db } = await seedPerson("busy");
  const workspace = await ensureMyWorkspace(db);
  const board = await createBoard(db, workspace.id, "A long year");
  const batch = (from: number, count: number) =>
    Array.from({ length: count }, (_, at) => ({ title: `Card ${from + at}`, labels: ["Kept"] }));
  for (const [from, count] of [[1, 500], [501, 500], [1001, 5]]) await importCards(db, board.id, batch(from, count));

  const titles = (cards: { title: string }[]) => new Set(cards.map((card) => card.title)).size;
  expect(titles((await getBoard(db, board.code))!.cards)).toBe(1005);
  expect(titles(await listMyWork(db, workspace.id))).toBe(1005);
  expect(titles((await readSearchIndex(db, "2026-12-24")).cards)).toBe(1005);

  // A label on this many cards is too long a list to send back as ids.
  const kept = await findCards(db, { label: "kept", limit: 500 });
  expect(kept.cards).toHaveLength(500);
  expect(kept.more).toBe(true);
}, 60_000);
