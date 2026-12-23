import type { MoveTargetBoard } from "@/lib/cards/move-preview";
import { onBoard } from "@/lib/people/on-board";
import type { Db } from "@/lib/supabase/db";
import { BOARD_FIELD_COLUMNS, toBoardFields } from "./fields";
import { listBoardPeople } from "./sharing";

/**
 * The boards a card of `fromBoardId` can move to, oldest first, with what the card is matched against
 * there. Archived boards and boards the person only reads take no cards, so they are left out.
 */
export async function listMoveTargets(db: Db, fromBoardId: string): Promise<MoveTargetBoard[]> {
  const [{ data, error }, { people }] = await Promise.all([
    db
      .from("boards")
      .select(
        `id, code, name, icon, colour, board_columns(id, name, type), board_labels(id, name, colour), board_fields(${BOARD_FIELD_COLUMNS})`,
      )
      .is("archived_at", null)
      .neq("id", fromBoardId)
      .order("created_at")
      .order("id")
      .order("position", { referencedTable: "board_columns" })
      .order("id", { referencedTable: "board_columns" }),
    listBoardPeople(db),
  ]);
  if (error) throw error;

  const onlyRead = new Set(people.filter((one) => one.isMe && one.role === "viewer").map((one) => one.boardId));
  return data
    .filter((board) => !onlyRead.has(board.id))
    .map(({ board_columns, board_labels, board_fields, ...board }) => ({
      ...board,
      columns: board_columns,
      labels: board_labels,
      fields: toBoardFields(board_fields),
      people: people.filter((one) => one.boardId === board.id).map(onBoard),
    }));
}
