// Capture: Home's quick add, with its few words read (see src/lib/home/capture.ts). The card is
// always added first; the due day, how it repeats and the pick follow, each by the service that owns it. A pick
// that a full My Day or This evening refuses comes back as a note, never as a failed capture.

import type { Capture } from "@/lib/home/capture";
import type { Db } from "@/lib/supabase/db";
import { createCard, setCardDue, setCardRepeat } from "./cards";
import { pickForMyDay } from "./my-day";
import { addSomedayColumn, type SomedayColumnAdded, type SomedayPicture } from "./someday";

export type Captured =
  /** A someday card for a board with no set-aside column: nothing was added; ask first. */
  | { ask: SomedayPicture }
  | {
      ask: null;
      cardId: string;
      /** Where the card is now: "Personal to-dos · To do". */
      where: string;
      /** What the capture asked for but didn't happen, in words for the person. */
      notes: string[];
      /** The Someday column added for the card, for Undo; null when none was added. */
      added: SomedayColumnAdded | null;
    };

/** Why a pick into each part was refused, when it was a full part. */
const FULL: Record<"day" | "evening", string> = {
  day: "My Day already holds three, so it isn't in today.",
  evening: "This evening already holds two, so it isn't in tonight.",
};

/**
 * Adds the card `capture` describes to `columnId` (for "someday", to its board's first set-aside
 * column), then sets its due day and how it repeats, and picks it. When a someday card's board has no set-aside
 * column, adds nothing and returns the Someday question, unless `addSomedayColumn` (the person's
 * answer) says to add one. Throws the database's refusal of the card itself: a blank or overlong
 * title (22023), a column out of reach (P0002), written for people.
 */
export async function captureCard(
  db: Db,
  columnId: string,
  capture: Capture,
  { addSomedayColumn: addColumn = false }: { addSomedayColumn?: boolean } = {},
): Promise<Captured> {
  const board = await readBoardOf(db, columnId);
  let into = columnId;
  let needsColumn = false;
  if (capture.someday && board && capture.title.trim()) {
    const someday = board.columns.find((column) => column.type === "set_aside");
    if (someday) into = someday.id;
    else if (!addColumn) return { ask: pictureFor(board, columnId, capture.title) };
    else needsColumn = true;
  }

  const card = await createCard(db, into, capture.title);
  const notes: string[] = [];
  let added: SomedayColumnAdded | null = null;
  let columnName = board?.columns.find((column) => column.id === into)?.name ?? "";

  if (needsColumn) {
    try {
      added = await addSomedayColumn(db, card.id);
      columnName = "Someday";
    } catch (error) {
      notes.push(refusalOf(error));
    }
  }
  if (capture.due) {
    try {
      await setCardDue(db, card.id, capture.due);
    } catch (error) {
      notes.push(refusalOf(error));
    }
  }
  if (capture.repeats) {
    try {
      await setCardRepeat(db, card.id, capture.repeats);
    } catch (error) {
      notes.push(refusalOf(error));
    }
  }
  if (capture.pickFor && !capture.someday) {
    const part = capture.pickFor;
    try {
      await pickForMyDay(db, card.id, { part });
    } catch (error) {
      notes.push(isCode(error, "22023") ? FULL[part] : refusalOf(error));
    }
  }

  return { ask: null, cardId: card.id, where: `${board?.name ?? ""} · ${columnName}`, notes, added };
}

type BoardOf = Awaited<ReturnType<typeof readBoardOf>>;

/** The board `columnId` is on, with its columns left to right; null when out of reach. */
async function readBoardOf(db: Db, columnId: string) {
  const { data: target, error } = await db
    .from("board_columns")
    .select("board_id, boards!inner(name, icon, colour)")
    .eq("id", columnId)
    .maybeSingle();
  if (error) throw error;
  if (!target) return null;
  const { data: columns, error: columnsError } = await db
    .from("board_columns")
    .select("id, name, type")
    .eq("board_id", target.board_id)
    .order("position")
    .order("id");
  if (columnsError) throw columnsError;
  return { ...target.boards, columns };
}

function pictureFor(board: NonNullable<BoardOf>, columnId: string, title: string): SomedayPicture {
  return {
    card: { title },
    columnName: board.columns.find((column) => column.id === columnId)?.name ?? "",
    board: { name: board.name, icon: board.icon, colour: board.colour },
    columns: board.columns.map(({ name, type }) => ({ name, type })),
  };
}

/** A refusal's words for the person; anything else is not a refusal and is thrown on. */
function refusalOf(error: unknown): string {
  if (isCode(error, "22023") || isCode(error, "P0002") || isCode(error, "55000")) return error.message;
  throw error;
}

function isCode(error: unknown, code: string): error is { message: string } {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}
