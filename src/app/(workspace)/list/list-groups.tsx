import { ListChecks, Repeat } from "lucide-react";
import Link from "next/link";
import { BoardMark } from "@/components/board-mark";
import { boardPath } from "@/lib/boards/board-link";
import { COLUMN_TYPES, type ColumnType, cardState } from "@/lib/boards/column-types";
import {
  checklistLabel,
  dueLabel,
  emptyListText,
  type ListGroup,
  type ListQuery,
  listHref,
  repeatLabel,
} from "@/lib/list/list";
import type { WorkCard } from "@/server/work";
import { BoardIcon } from "../workspace-nav";

/** The table's columns: the card, then its board, column and due day. Wider on wide screens. */
const GRID =
  "grid grid-cols-[minmax(0,1fr)_132px_108px_130px] items-center gap-3 px-4 xl:grid-cols-[minmax(0,1fr)_200px_170px_150px] xl:gap-4";
const CELL = "flex min-w-0 items-center gap-[6px] overflow-hidden text-[13px] font-normal whitespace-nowrap";

/**
 * The listed cards. On a wide screen, one table: a head row, then each group's heading and its
 * rows. On a phone, each group is its own box of rows, nothing wider than the screen. Every row
 * is a link that opens the card on its board.
 */
export function ListGroups({ groups, today }: { groups: ListGroup<WorkCard>[]; today: string }) {
  return (
    <>
      <div className="hidden overflow-hidden rounded-[14px] border border-line bg-surface lg:block [&>section:last-child>ul>li:last-child]:border-b-0">
        <div aria-hidden="true" className={`${GRID} h-9 border-b border-line bg-soft text-[12px] font-semibold text-ink-faint`}>
          <span>Card</span>
          <span>Board</span>
          <span>Column</span>
          <span>Due</span>
        </div>
        {groups.map((group) => (
          <section key={group.key}>
            <h2 className="flex h-10 items-center gap-2 border-b border-line-soft bg-surface px-4 text-[13px] font-semibold">
              <GroupHeading group={group} />
            </h2>
            <ul>
              {group.cards.map((card) => (
                <li key={card.id} className="border-b border-line-soft">
                  <WideRow card={card} today={today} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="flex flex-col gap-3 lg:hidden">
        {groups.map((group) => (
          <section key={group.key} className="overflow-hidden rounded-[14px] border border-line">
            <h2 className="flex h-10 items-center gap-2 border-b border-line-soft bg-soft px-[14px] text-[13px] font-semibold">
              <GroupHeading group={group} />
            </h2>
            <ul>
              {group.cards.map((card) => (
                <li key={card.id} className="border-b border-line-soft last:border-b-0">
                  <PhoneRow card={card} today={today} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

/** A group's name, with its board's icon or its column type's dot, and how many cards it has. */
function GroupHeading({ group }: { group: ListGroup<WorkCard> }) {
  const count = group.cards.length;
  return (
    <>
      {group.type && <TypeDot type={group.type} />}
      {group.board?.icon && <BoardMark icon={group.board.icon} />}
      <span className="min-w-0 truncate">{group.label}</span>
      <span className="flex-none font-medium text-ink-faint tabular-nums">
        {count}
        <span className="sr-only"> {count === 1 ? "card" : "cards"}</span>
      </span>
    </>
  );
}

function WideRow({ card, today }: { card: WorkCard; today: string }) {
  const due = dueLabel(card, today);
  const checklist = checklistLabel(card.checklist);
  const muted = cardState(card.column.type) !== "open";
  return (
    <Link
      href={cardHref(card)}
      aria-label={rowLabel(card, today)}
      className={`${GRID} min-h-11 text-[14px] hover:bg-soft focus-visible:shadow-[inset_0_0_0_3px_var(--color-accent-ring)]`}
    >
      <span className="flex min-w-0 items-center gap-2 font-medium whitespace-nowrap">
        {card.column.type === "done" && <DoneMark />}
        <span className={`min-w-0 truncate ${muted ? "text-ink-muted" : "text-ink"}`}>{card.title}</span>
        {card.repeats && <Repeat size={13} strokeWidth={2.2} aria-hidden="true" className="flex-none text-ink-faint" />}
        {checklist && (
          <span className="ml-auto flex flex-none items-center gap-1 pl-2 text-[12px] font-medium text-ink-faint tabular-nums">
            <ListChecks size={13} strokeWidth={2.2} aria-hidden="true" />
            {checklist}
          </span>
        )}
      </span>
      <span className={`${CELL} text-ink-soft`}>
        <BoardIcon icon={card.board.icon} colour={card.board.colour} />
        <span className="truncate">{card.board.name}</span>
      </span>
      <span className={`${CELL} text-ink-soft`}>
        <TypeDot type={card.column.type} />
        <span className="truncate">{card.column.name}</span>
      </span>
      <span className={`${CELL} tabular-nums ${due?.late ? "text-danger" : "text-ink-soft"}`}>{due?.text ?? "—"}</span>
    </Link>
  );
}

function PhoneRow({ card, today }: { card: WorkCard; today: string }) {
  const due = dueLabel(card, today);
  const checklist = checklistLabel(card.checklist);
  const muted = cardState(card.column.type) !== "open";
  return (
    <Link
      href={cardHref(card)}
      aria-label={rowLabel(card, today)}
      className="flex min-h-11 flex-col gap-1 bg-surface px-[14px] py-3 hover:bg-soft focus-visible:shadow-[inset_0_0_0_3px_var(--color-accent-ring)]"
    >
      <span
        className={`text-[15px] leading-[21px] font-medium [overflow-wrap:anywhere] ${muted ? "text-ink-muted" : "text-ink"}`}
      >
        {card.title}
        {card.repeats && (
          <Repeat size={13} strokeWidth={2.2} aria-hidden="true" className="ml-[6px] inline-block align-[-1px] text-ink-faint" />
        )}
      </span>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-[2px] text-[13px] leading-[18px] font-normal text-ink-muted">
        <span className="inline-flex min-w-0 items-center gap-[5px]">
          <TypeDot type={card.column.type} />
          <span className="[overflow-wrap:anywhere]">
            {card.board.icon ? `${card.board.icon} ` : ""}
            {card.board.name} · {card.column.name}
          </span>
        </span>
        {due && <span className={`tabular-nums ${due.late ? "text-danger" : ""}`}>{due.text}</span>}
        {checklist && (
          <span className="inline-flex items-center gap-1 tabular-nums">
            <ListChecks size={13} strokeWidth={2.2} aria-hidden="true" />
            {checklist}
          </span>
        )}
      </span>
    </Link>
  );
}

/** What's in the list when no card is: why, and the way to the finished cards when some are left out. */
export function ListEmpty({ query, boardName, hidden }: { query: ListQuery; boardName: string | null; hidden: number }) {
  const { text, offerFinished } = emptyListText(boardName, hidden);
  return (
    <div className="flex flex-col items-center gap-3 rounded-[14px] border border-line bg-surface px-6 py-12 text-center">
      <p className="max-w-[440px] text-[15px] leading-[22px] font-medium text-ink-soft">{text}</p>
      {offerFinished && (
        <Link
          href={listHref({ ...query, finished: true })}
          className="flex h-11 items-center rounded-[10px] border border-line bg-surface px-4 text-[13px] font-medium text-ink hover:bg-ghost-hover lg:h-9"
        >
          Show finished cards
        </Link>
      )}
    </div>
  );
}

/** The card's own link: its board, with the card open. */
function cardHref(card: WorkCard): string {
  return `${boardPath(card.board)}?card=${card.id}`;
}

/** A row read aloud: "Pay rent, Home · To do, due Thu 10 Dec, checklist 2 of 4, repeats every week". */
function rowLabel(card: WorkCard, today: string): string {
  const due = dueLabel(card, today);
  const checklist = checklistLabel(card.checklist);
  return [
    card.title,
    `${card.board.name} · ${card.column.name}`,
    card.dueOn !== null && due && (due.late ? due.text : `due ${due.text}`),
    checklist && `checklist ${checklist}`,
    card.repeats && repeatLabel(card.repeats, card.repeatDays).toLowerCase(),
  ]
    .filter(Boolean)
    .join(", ");
}

function TypeDot({ type }: { type: ColumnType }) {
  return (
    <span aria-hidden="true" className="size-2 flex-none rounded-full" style={{ background: COLUMN_TYPES[type].accent }} />
  );
}

function DoneMark() {
  return (
    <svg width={15} height={15} viewBox="0 0 24 24" aria-hidden="true" className="flex-none">
      <circle cx="12" cy="12" r="10" className="fill-done-fill" />
      <path
        d="M7.5 12.5l3 3 6-6.5"
        fill="none"
        className="stroke-surface"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
