// What Search reads: every board and card the signed-in person can open, archived ones left out,
// with what it needs to change a card as well as to find it (src/lib/search/answers.ts). Row-level
// security decides which boards come back.

import type { SearchIndex } from "@/lib/search/answers";
import type { Db } from "@/lib/supabase/db";
import { everyRow } from "./every-row";
import { listBoardPeople } from "./sharing";

export async function readSearchIndex(db: Db): Promise<SearchIndex> {
  const [boards, cards, { people }] = await Promise.all([
    db
      .from("boards")
      .select("id, code, name, icon, board_columns(id, name, type, position)")
      .is("archived_at", null)
      .order("created_at")
      .order("position", { referencedTable: "board_columns" }),
    everyRow((from, to) =>
      db
        .from("cards")
        .select("id, title, board_id, column_id, due_on, assignee_id, boards!inner(archived_at)")
        .is("archived_at", null)
        .is("boards.archived_at", null)
        .order("position")
        .order("id")
        .range(from, to),
    ),
    listBoardPeople(db),
  ]);
  if (boards.error) throw boards.error;

  return {
    boards: boards.data.map(({ id, code, name, icon, board_columns }) => {
      const on = people.filter((person) => person.boardId === id);
      return {
        id,
        code,
        name,
        icon,
        canEdit: on.find((person) => person.isMe)?.role !== "viewer",
        columns: board_columns.map((column) => ({ id: column.id, name: column.name, type: column.type })),
        people: on.map((person) => ({ id: person.id, name: person.name ?? person.email, isMe: person.isMe })),
      };
    }),
    cards: cards.map((card) => ({
      id: card.id,
      title: card.title,
      boardId: card.board_id,
      columnId: card.column_id,
      dueOn: card.due_on,
      assigneeId: card.assignee_id,
    })),
  };
}
