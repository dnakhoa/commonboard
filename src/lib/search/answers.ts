// Search that does things. What a line typed into Search could mean, best first: a card or board to
// open, a change to a card ("movers done", "friday carpet"), a page, or a new card.
//
// There is no grammar to learn. Every word typed must start a word of the card's title, or a word
// that belongs to the change; the words can come in any order. Nothing here archives or deletes.

import { boardPath, cardPath } from "@/lib/boards/board-link";
import { type CardState, cardState, type ColumnType } from "@/lib/boards/column-types";
import { addDays, dayNumber, shortDay, weekdayName } from "@/lib/calendar/calendar";
import { repeatText } from "@/lib/cards/repeats";
import { type Capture, parseCapture } from "@/lib/home/capture";

export type SearchColumn = { id: string; name: string; type: ColumnType };
export type SearchPerson = { id: string; name: string; isMe: boolean };

export type SearchBoard = {
  id: string;
  code: string;
  name: string;
  icon: string | null;
  /** Whether the person may change its cards; a viewer may not. */
  canEdit: boolean;
  /** Left to right. */
  columns: SearchColumn[];
  /** Everyone on it, the person too. */
  people: SearchPerson[];
};

export type SearchCard = {
  id: string;
  title: string;
  boardId: string;
  columnId: string;
  dueOn: string | null;
  assigneeId: string | null;
  /** Where the person has it in today's plan, if they do. */
  pickedFor: PickPart | null;
};

/** Everything the person can open. */
export type SearchIndex = { boards: SearchBoard[]; cards: SearchCard[] };

export type PickPart = "day" | "evening";

export type Act =
  | { does: "go"; href: string }
  | { does: "move"; card: SearchCard; column: SearchColumn }
  | { does: "due"; card: SearchCard; day: string | null }
  | { does: "give"; card: SearchCard; person: SearchPerson | null }
  | { does: "pick"; card: SearchCard; part: PickPart }
  | { does: "unpick"; card: SearchCard }
  | { does: "focus"; card: SearchCard }
  | { does: "add"; columnId: string; capture: Capture };

export type Answer = {
  /** Its own among the answers, and the same from one keystroke to the next. */
  id: string;
  group: string;
  /** What it says, around the card's title: "Move", "Book the movers", "to Done". */
  before: string;
  title: string;
  after: string;
  /** Where it is, or the day it means. */
  where: string;
  act: Act;
  /** The type of the column it is in or goes to, for its dot. */
  columnType?: ColumnType;
  /** A board's own icon. */
  icon?: string | null;
};

export type SearchNow = {
  /** The workspace's day. */
  today: string;
  /** The board on the screen, if one is. */
  boardId?: string;
  /** The card the person last opened or moved. */
  lastCardId?: string;
};

const MOST_CARDS = 6;
const MOST_CHANGES = 5;

/** The words of `text` as they are compared: lower case, without accents or punctuation. */
export function wordsOf(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("đ", "d")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const startsOne = (typed: string, words: string[]) => words.some((word) => word.startsWith(typed));

/** What `text` could mean, best first, in the order it is shown. */
export function answersFor(text: string, index: SearchIndex, now: SearchNow): Answer[] {
  const typed = wordsOf(text);
  const boards = new Map(index.boards.map((board) => [board.id, board]));
  const last = index.cards.find((card) => card.id === now.lastCardId);
  if (typed.length === 0) {
    return [
      ...(last ? nextFor(last, boards.get(last.boardId), now).map((each) => ({ ...each, group: `For “${last.title}”` })) : []),
      ...pages(index.boards, now),
    ];
  }

  // How well each card's title answers, before its board and column help.
  const byTitle = index.cards
    .map((card) => {
      const title = wordsOf(card.title);
      const rest = typed.filter((word) => !startsOne(word, title));
      return { card, rest, found: typed.length - rest.length, rank: rankOf(card, boards.get(card.boardId), now) };
    })
    .toSorted((a, b) => a.rest.length - b.rest.length || a.rank - b.rank);

  const cards = byTitle
    .filter(({ card, rest }) => {
      const board = boards.get(card.boardId);
      const place = wordsOf(`${board?.name ?? ""} ${columnOf(card, board)?.name ?? ""}`);
      return rest.every((word) => startsOne(word, place));
    })
    .slice(0, MOST_CARDS)
    .map(({ card }) => openCard(card, boards.get(card.boardId)));

  const changes: Answer[] = [];
  for (const { card, rest, found } of byTitle) {
    // The last card can be changed without naming it: "done" alone means that one.
    if (rest.length === 0 || (found === 0 && card !== last)) continue;
    const board = boards.get(card.boardId);
    if (!board) continue;
    // A word typed whole says more than the start of one: "tom" is Tom before it is tomorrow.
    const whole = (change: Change) => rest.filter((word) => change.words.includes(word)).length;
    changesTo(card, board, rest, now)
      .filter(({ words }) => rest.every((word) => startsOne(word, words)))
      .toSorted((a, b) => whole(b) - whole(a))
      .filter(({ answer }) => !changes.some((each) => each.id === answer.id))
      .forEach(({ answer }) => changes.push(answer));
    if (changes.length >= MOST_CHANGES) break;
  }

  // One card named, and nothing else asked: what usually comes next for it.
  const only = byTitle.filter(({ rest }) => rest.length === 0);
  if (changes.length === 0 && only.length === 1) changes.push(...nextFor(only[0].card, boards.get(only[0].card.boardId), now));

  const goTo = pages(index.boards, now, typed);
  const add = newCards(text, index.boards, now);
  // Naming a change puts it first; naming a card puts the card first.
  const cardsFirst = byTitle[0]?.rest.length === 0 || changes.length === 0;
  const does = changes.slice(0, MOST_CHANGES);
  return [...(cardsFirst ? [...cards, ...does] : [...does, ...cards]), ...goTo, ...add];
}

/** Lower comes first: the last card, then open cards before finished ones, the board on the screen before others. */
function rankOf(card: SearchCard, board: SearchBoard | undefined, now: SearchNow): number {
  if (card.id === now.lastCardId) return -1;
  return (stateOf(card, board) === "open" ? 0 : 2) + (card.boardId === now.boardId ? 0 : 1);
}

function columnOf(card: SearchCard, board: SearchBoard | undefined): SearchColumn | undefined {
  return board?.columns.find((column) => column.id === card.columnId);
}

function stateOf(card: SearchCard, board: SearchBoard | undefined): CardState {
  const column = columnOf(card, board);
  return column ? cardState(column.type) : "open";
}

function openCard(card: SearchCard, board: SearchBoard | undefined): Answer {
  const column = columnOf(card, board);
  return {
    id: `card-${card.id}`,
    group: "Cards",
    before: "",
    title: card.title,
    after: "",
    where: [board?.name, column?.name].filter(Boolean).join(" · "),
    columnType: column?.type,
    act: { does: "go", href: board ? cardPath(board, card.id) : "/" },
  };
}

/** A change on offer, and the words that ask for it. */
type Change = { words: string[]; answer: Answer };

/** What people say for a column besides its name. */
const COLUMN_WORDS: Record<ColumnType, string> = {
  todo: "todo reopen back",
  doing: "start doing begin",
  waiting: "wait waiting blocked hold",
  done: "done finish finished complete completed tick",
  set_aside: "someday later park aside drop",
};

function moveTo(card: SearchCard, column: SearchColumn): Change {
  return {
    words: wordsOf(`move put send mark as to in the ${column.name} ${COLUMN_WORDS[column.type]}`),
    answer: {
      id: `move-${card.id}-${column.id}`,
      group: "Do",
      before: "Move",
      title: card.title,
      after: `to ${column.name}`,
      where: "",
      columnType: column.type,
      act: { does: "move", card, column },
    },
  };
}

function dueOn(card: SearchCard, day: string, said: string, words: string): Change {
  return {
    words: wordsOf(`make set due by on for the ${words}`),
    answer: {
      id: `due-${card.id}-${day}`,
      group: "Do",
      before: "Make",
      title: card.title,
      after: `due ${said}`,
      where: said === shortDay(day) ? "" : shortDay(day),
      act: { does: "due", card, day },
    },
  };
}

function pickFor(card: SearchCard, part: PickPart): Change {
  return {
    words: wordsOf(part === "day" ? "put add pick in to for my day today" : "put add pick in to for this evening tonight"),
    answer: {
      id: `pick-${card.id}-${part}`,
      group: "Do",
      before: "Put",
      title: card.title,
      after: part === "day" ? "in My Day" : "in This evening",
      where: "",
      act: { does: "pick", card, part },
    },
  };
}

function takeOffToday(card: SearchCard): Change {
  return {
    words: wordsOf("take off remove from my day this evening tonight today"),
    answer: {
      id: `unpick-${card.id}`,
      group: "Do",
      before: "Take",
      title: card.title,
      after: card.pickedFor === "evening" ? "off This evening" : "off My Day",
      where: "",
      act: { does: "unpick", card },
    },
  };
}

function focusOn(card: SearchCard): Change {
  return {
    words: wordsOf("start a 25 min minute minutes focus on timer pomodoro"),
    answer: {
      id: `focus-${card.id}`,
      group: "Do",
      before: "Focus on",
      title: card.title,
      after: "",
      where: "25 minutes",
      act: { does: "focus", card },
    },
  };
}

function giveTo(card: SearchCard, person: SearchPerson | null): Change {
  const name = person ? (person.isMe ? "you" : person.name) : "";
  return {
    words: wordsOf(
      person ? `give assign to for ${person.name} ${person.isMe ? "me myself take" : ""}` : "take off nobody unassign give to no one",
    ),
    answer: {
      id: `give-${card.id}-${person?.id ?? "nobody"}`,
      group: "Do",
      before: person ? "Give" : "Leave",
      title: card.title,
      after: person ? `to ${name}` : "with nobody",
      where: "",
      act: { does: "give", card, person },
    },
  };
}

/** Every change on offer for a card, likeliest first. A finished card can only go back to a column. */
function changesTo(card: SearchCard, board: SearchBoard, typed: string[], now: SearchNow): Change[] {
  if (!board.canEdit) return [];
  const moves = board.columns.filter((column) => column.id !== card.columnId).map((column) => moveTo(card, column));
  if (stateOf(card, board) !== "open") return moves;

  const { today } = now;
  const said = dayTyped(typed, today);
  const week = [1, 2, 3, 4, 5, 6, 7].map((ahead) => {
    const day = addDays(today, ahead);
    const weekday = weekdayName(day);
    // "Friday" is said back as Friday, even when that is tomorrow.
    const byName = typed.some((word) => word.length > 1 && weekday.toLowerCase().startsWith(word));
    const next = ahead === 1 && !byName;
    return dueOn(card, day, next ? "tomorrow" : weekday, `${weekday} ${ahead === 1 ? "tomorrow tmr tmrw" : ""}`);
  });
  return [
    ...(said ? [dueOn(card, said.day, shortDay(said.day), said.words)] : []),
    ...moves,
    pickFor(card, "day"),
    dueOn(card, today, "today", "today"),
    ...week,
    dueOn(card, nextMonday(today), "next week", "next week"),
    ...(card.dueOn
      ? [
          {
            words: wordsOf("clear remove take off no the due date"),
            answer: {
              id: `due-${card.id}-none`,
              group: "Do",
              before: "Take the date off",
              title: card.title,
              after: "",
              where: "",
              act: { does: "due" as const, card, day: null },
            },
          },
        ]
      : []),
    pickFor(card, "evening"),
    // Under the two above, so that "movers my day" never takes it off.
    ...(card.pickedFor ? [takeOffToday(card)] : []),
    focusOn(card),
    ...board.people.filter((person) => person.id !== card.assigneeId).map((person) => giveTo(card, person)),
    ...(card.assigneeId ? [giveTo(card, null)] : []),
  ];
}

/** What usually comes next for a card: finish it (or start it, or bring it back), plan it, focus on it. */
function nextFor(card: SearchCard, board: SearchBoard | undefined, now: SearchNow): Answer[] {
  if (!board?.canEdit) return [];
  const first = (type: ColumnType) => board.columns.find((column) => column.type === type);
  const state = stateOf(card, board);
  if (state !== "open") {
    const back = first("todo") ?? board.columns[0];
    return back && back.id !== card.columnId ? [moveTo(card, back).answer] : [];
  }
  const doing = columnOf(card, board)?.type === "todo" ? first("doing") : undefined;
  const done = first("done");
  const tomorrow = addDays(now.today, 1);
  return [
    ...(doing ? [moveTo(card, doing).answer] : []),
    ...(done ? [moveTo(card, done).answer] : []),
    ...(card.pickedFor ? [] : [pickFor(card, "day").answer]),
    ...(card.dueOn === tomorrow ? [] : [dueOn(card, tomorrow, "tomorrow", "").answer]),
    focusOn(card).answer,
  ];
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** A date among the words: "25 dec", "dec 25", "28th". The next such day, today included. */
function dayTyped(typed: string[], today: string): { day: string; words: string } | null {
  const number = typed.find((word) => /^\d{1,2}(st|nd|rd|th)?$/.test(word));
  if (!number) return null;
  const month = typed.find((word) => word.length > 2 && MONTHS.some((name) => name.startsWith(word)));
  if (!month && /^\d+$/.test(number)) return null; // a bare number is part of a title
  const date = Number.parseInt(number, 10);
  // Far enough ahead to pass a 29 February.
  for (let ahead = 0, day = today; ahead <= 366 * 4; ahead++, day = addDays(day, 1)) {
    if (dayNumber(day) !== date) continue;
    if (month && !MONTHS[Number(day.slice(5, 7)) - 1].startsWith(month)) continue;
    return { day, words: `${number} ${month ?? ""} of` };
  }
  return null;
}

function nextMonday(today: string): string {
  let day = addDays(today, 1);
  while (weekdayName(day) !== "Monday") day = addDays(day, 1);
  return day;
}

const PAGES: { id: string; title: string; words: string; href: string }[] = [
  { id: "home", title: "Home", words: "home today my day", href: "/" },
  { id: "calendar", title: "Calendar", words: "calendar month week", href: "/calendar" },
  { id: "list", title: "List", words: "list all cards everything", href: "/list" },
  { id: "new-board", title: "New board", words: "new board add make create", href: "/boards/new" },
  { id: "focus", title: "Focus room", words: "focus room timer quiet sounds rain garden", href: "/focus" },
  { id: "close", title: "Close the day", words: "close the day finish evening end", href: "/close" },
  { id: "you", title: "You", words: "you settings account profile name apps", href: "/you" },
];

/** The boards and pages to go to: the ones `typed` names, or all of them when nothing is. */
function pages(boards: SearchBoard[], now: SearchNow, typed: string[] = []): Answer[] {
  const named = (words: string) => typed.every((word) => startsOne(word, wordsOf(words)));
  const go = (id: string, title: string, where: string, href: string, icon?: string | null): Answer => ({
    id,
    group: "Go to",
    before: "",
    title,
    after: "",
    where,
    icon,
    act: { does: "go", href },
  });
  return [
    ...boards
      .filter((board) => named(`${board.name} board`) && (typed.length > 0 || board.id !== now.boardId))
      .map((board) => go(`board-${board.id}`, board.name, "Board", boardPath(board), board.icon ?? null)),
    ...boards
      .filter((board) => typed.some((word) => word.length > 3 && "timeline".startsWith(word)) && named(`${board.name} timeline`))
      .map((board) => go(`timeline-${board.id}`, board.name, "Timeline", `${boardPath(board)}?view=timeline`, board.icon ?? null)),
    ...PAGES.filter((page) => named(page.words)).map((page) => go(`page-${page.id}`, page.title, "", page.href)),
  ];
}

/**
 * What was typed as a new card: on the board named with #, or else on the board on the screen
 * first, then on the person's first board.
 */
function newCards(text: string, boards: SearchBoard[], now: SearchNow): Answer[] {
  const editable = boards.filter((board) => board.canEdit && board.columns.length > 0);
  const capture = parseCapture(text, now.today, editable);
  if (!capture.title) return [];
  const on = (id: string | null | undefined) => editable.find((board) => board.id === id);
  const named = on(capture.boardId);
  const into = [...new Set(named ? [named] : [on(now.boardId), editable[0]])].filter((board) => board !== undefined);
  return into.map((board) => {
    const column = board.columns.find((each) => each.type === "todo") ?? board.columns[0];
    const someday = capture.someday ? board.columns.find((each) => each.type === "set_aside") : undefined;
    const when = [
      capture.due && `due ${shortDay(capture.due, now.today)}`,
      capture.repeats && repeatText(capture.repeats, null, capture.due).replace(/^E/, "e"),
      capture.pickFor && (capture.pickFor === "day" ? "in My Day" : "in This evening"),
    ]
      .filter(Boolean)
      .join(", ");
    return {
      id: `add-${board.id}`,
      group: "Add",
      before: "Add",
      title: capture.title,
      after: `to ${board.name}`,
      where: when || (someday ?? column).name,
      // A board with no Someday column would first be asked about one, so the card goes in as it is.
      act: { does: "add", columnId: column.id, capture: { ...capture, someday: someday !== undefined } },
    };
  });
}
