// What every tool works with: the person the agent acts for, their clock, and how the boards,
// columns and cards an agent names are found. An agent names things the way a person reads them
// (a board by name, a column by name, a card as "3f2a9c1b#12"), so nothing here asks it to carry
// long ids around.

import { boardCodeFromSlug, boardPath } from "@/lib/boards/board-link";
import type { ColumnType } from "@/lib/boards/column-types";
import { todayIn } from "@/lib/calendar/calendar";
import type { Db } from "@/lib/supabase/db";
import { type Board, type BoardSummary, type Column, getBoard, listMyBoards } from "@/server/boards";
import { ensureMyWorkspace, type WorkspaceSummary } from "@/server/workspaces";

/** Said when the sign-in has run out: an empty answer would look like an empty board. */
export const SIGNED_OUT =
  "Not signed in to CommonBoard any more. Ask the person to run `npm run agent -- login` in the CommonBoard folder, or to connect CommonBoard again.";

/** A refusal an agent can act on, in the same shape as the database's own. */
export function refuse(message: string): { code: "22023"; message: string } {
  return { code: "22023", message };
}

export class AgentContext {
  readonly db: Db;
  /** Where the app is ("https://…", no trailing slash), for links back to it. */
  readonly siteUrl: string;
  readonly #signedIn: () => Promise<boolean>;
  /** Told what the app that is asking calls itself, before each thing it asks for. */
  readonly hearAppName: (appName: string | undefined) => void;
  #workspace: Promise<WorkspaceSummary> | undefined;

  /** `signedIn` says whether the session still stands; a caller that checks each request leaves it out. */
  constructor(
    db: Db,
    siteUrl: string,
    {
      signedIn = async () => true,
      hearAppName = () => {},
    }: { signedIn?: () => Promise<boolean>; hearAppName?: (appName: string | undefined) => void } = {},
  ) {
    this.db = db;
    this.siteUrl = siteUrl.replace(/\/+$/, "");
    this.#signedIn = signedIn;
    this.hearAppName = hearAppName;
  }

  /** Refuses when the sign-in has run out, before anything is read as nobody. */
  async requireSignIn(): Promise<void> {
    if (!(await this.#signedIn())) throw refuse(SIGNED_OUT);
  }

  /** The person's workspace, read once. A failed read is tried again on the next call. */
  workspace(): Promise<WorkspaceSummary> {
    this.#workspace ??= ensureMyWorkspace(this.db).catch((error: unknown) => {
      this.#workspace = undefined;
      throw error;
    });
    return this.#workspace;
  }

  /** Today ("2026-12-09") on the workspace's clock, which every day in the app is read on. */
  async today(): Promise<string> {
    return todayIn(new Date(), (await this.workspace()).timeZone);
  }

  boardUrl(board: { name: string; code: string }): string {
    return `${this.siteUrl}${boardPath(board)}`;
  }

  /** The board `ref` names: its code, its link, or its name when only one open board has it. */
  async findBoard(ref: string): Promise<BoardSummary> {
    return matchBoard(await listMyBoards(this.db), ref);
  }

  /** The board `ref` names, with its columns, labels and cards. */
  async openBoard(ref: string): Promise<Board> {
    const { code } = await this.findBoard(ref);
    const board = await getBoard(this.db, code);
    if (!board) throw refuse("That board can't be opened any more.");
    return board;
  }

  /** The card `ref` ("3f2a9c1b#12", or a card's id) names. */
  async findCard(ref: string): Promise<CardRow> {
    const parsed = parseCardRef(ref);
    if (!parsed) throw refuse(`"${ref}" isn't a card. Cards look like 3f2a9c1b#12: search for the card to get its own.`);
    let query = this.db
      .from("cards")
      .select("id, number, title, board_id, column_id, archived_at, boards!inner(id, code, name)");
    query =
      "id" in parsed
        ? query.eq("id", parsed.id)
        : query.eq("boards.code", parsed.code).eq("number", parsed.number);
    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    if (!data) throw refuse(`There's no card ${ref} on a board you can open.`);
    return {
      id: data.id,
      ref: cardRef(data.boards.code, data.number),
      title: data.title,
      columnId: data.column_id,
      archived: data.archived_at !== null,
      board: data.boards,
    };
  }
}

/** The card an agent named, enough to act on it and say what happened. */
export type CardRow = {
  id: string;
  ref: string;
  title: string;
  columnId: string;
  archived: boolean;
  board: { id: string; code: string; name: string };
};

/** How a card is named to an agent: its board's code and its number there. */
export function cardRef(boardCode: string, number: number): string {
  return `${boardCode}#${number}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CARD_REF = /^([0-9a-f]{8})\s*#\s*([1-9]\d{0,8})$/i;

export function parseCardRef(ref: string): { id: string } | { code: string; number: number } | null {
  const text = ref.trim();
  if (UUID.test(text)) return { id: text.toLowerCase() };
  const match = CARD_REF.exec(text);
  return match ? { code: match[1].toLowerCase(), number: Number(match[2]) } : null;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Finds a board by code, link or name among `boards`. Throws a refusal naming the choices. */
export function matchBoard<T extends { code: string; name: string }>(boards: T[], ref: string): T {
  const text = ref.trim();
  const code = boardCodeFromSlug(lastSegment(text));
  const byCode = code && boards.find((board) => board.code === code);
  if (byCode) return byCode;

  const named = boards.filter((board) => same(board.name, text));
  if (named.length === 1) return named[0];
  if (named.length > 1) {
    throw refuse(
      `${named.length} boards are called "${text}". Use the code: ${named.map((board) => board.code).join(", ")}.`,
    );
  }
  if (boards.length === 0) throw refuse("There are no boards yet. Make one first.");
  throw refuse(`No open board is called "${text}". The boards are: ${boards.map((board) => board.name).join(", ")}.`);
}

/** The last part of a link's path, or the text itself when it isn't a link. */
function lastSegment(text: string): string {
  const path = text.split(/[?#]/, 1)[0].replace(/\/+$/, "");
  return path.slice(path.lastIndexOf("/") + 1);
}

/**
 * Finds a column by name, or by its type ("doing") when no name matches: the leftmost of that
 * type. Throws a refusal naming the choices.
 */
export function matchColumn(columns: Column[], ref: string): Column {
  const byName = columns.find((column) => same(column.name, ref));
  if (byName) return byName;
  const type = ref.trim().toLowerCase().replace(/[\s-]+/g, "_") as ColumnType;
  const byType = columns.find((column) => column.type === type);
  if (byType) return byType;
  throw refuse(`There's no column called "${ref}". The columns are: ${columns.map((column) => column.name).join(", ")}.`);
}
