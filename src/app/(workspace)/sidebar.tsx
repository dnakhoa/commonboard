import { boardPath } from "@/lib/boards/board-link";
import { cardState } from "@/lib/boards/column-types";
import { listMyBoards } from "@/server/boards";
import { listBoardPeople } from "@/server/sharing";
import { listAddTargets, listMyWork } from "@/server/work";
import { readSignedIn } from "./signed-in";
import { WorkspaceNav } from "./workspace-nav";

/** The workspace's navigation, and where the phone's + adds a card. */
export async function Sidebar() {
  const { db, person, workspace } = await readSignedIn();
  const [boards, work, targets, { people }] = await Promise.all([
    listMyBoards(db),
    listMyWork(db, workspace.id),
    listAddTargets(db),
    listBoardPeople(db),
  ]);

  return (
    <WorkspaceNav
      person={person}
      targets={targets}
      boards={boards.map((board) => ({
        name: board.name,
        href: boardPath(board),
        icon: board.icon,
        colour: board.colour,
        open: work.filter((card) => card.board.id === board.id && cardState(card.column.type) === "open").length,
        others: people
          .filter((one) => one.boardId === board.id && !one.isMe)
          .map((one) => ({ id: one.id, label: one.name ?? one.email })),
      }))}
    />
  );
}

/** Shown while the person's boards load: the sidebar's space on the sky, and the phone's top bar. */
export function SidebarPlaceholder() {
  return (
    <>
      <div className="steps-aside hidden h-screen w-[248px] shrink-0 md:block" />
      <div className="steps-aside h-14 md:hidden" />
    </>
  );
}
