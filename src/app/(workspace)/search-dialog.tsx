"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Command } from "cmdk";
import {
  CalendarDays,
  CalendarX2,
  CornerDownLeft,
  Home,
  LayoutGrid,
  List,
  type LucideIcon,
  Moon,
  Plus,
  Search,
  Sun,
  Timer,
  UserRound,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { startTransition, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { BoardMark } from "@/components/board-mark";
import { rememberPlace } from "@/components/focus/focus-place";
import { useFocus } from "@/components/focus/focus-provider";
import { useWorkspaceTimeZone } from "@/components/sky-shell";
import { answered } from "@/lib/answered";
import { boardPath, cardPath } from "@/lib/boards/board-link";
import { COLUMN_TYPES } from "@/lib/boards/column-types";
import { dueText, todayIn } from "@/lib/calendar/calendar";
import { movedText } from "@/lib/cards/card-moves";
import { CARD_FINISHED_EVENT, type CardFinished } from "@/lib/cards/finished-event";
import { type Act, type Answer, answersFor, type SearchCard, type SearchIndex } from "@/lib/search/answers";
import { lastCard, rememberCard } from "@/lib/search/last-card";
import { searchIndexAction } from "./actions";
import { moveCardsAction, undoMovesAction } from "./b/[board]/actions";
import { captureCardAction } from "./capture-actions";
import { pickForMyDayAction, setCardAssigneeAction, setCardDueAction, unpickFromMyDayAction } from "./card-actions";

/** How long a toast with Undo stays up. */
const UNDO_MS = 10_000;

type Outcome = { reason: string | null };

/**
 * Search, opened from the search button or with ⌘K (Ctrl+K). It finds cards and boards, and does
 * things to them: "movers done", "carpet friday" (src/lib/search/answers.ts reads the words).
 * Whatever is typed can also become a card. Every change has Undo. Everything the person can open
 * is read once each time it opens and answered from as they type.
 */
export function SearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const focus = useFocus();
  const timeZone = useWorkspaceTimeZone();
  const [index, setIndex] = useState<SearchIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<{ id: string; text: string } | null>(null);
  // The last card and the day, as they were when Search opened.
  const [asOf, setAsOf] = useState<{ today: string; lastCardId?: string }>({ today: "" });

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(!open);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    let stale = false;
    searchIndexAction().then(
      (found) => {
        if (stale) return;
        setAsOf({ today: todayIn(new Date(), timeZone), lastCardId: lastCard() });
        setIndex(found);
        setFailed(false);
        setPicked(null); // the first answer may be another one now
      },
      () => !stale && setFailed(true),
    );
    return () => {
      stale = true;
    };
  }, [open, timeZone]);

  const answers = useMemo(() => {
    if (!open || !index) return [];
    const boardId = index.boards.find((board) => boardPath(board) === pathname)?.id;
    return answersFor(text, index, { ...asOf, boardId });
  }, [open, index, text, asOf, pathname]);
  // The row that ↵ runs: the one moved to, or the first for what is typed now.
  const at = answers.find((answer) => picked?.text === text && answer.id === picked.id)?.id ?? answers[0]?.id ?? "";
  const groups = [...Map.groupBy(answers, (answer) => answer.group)];

  /** Makes a change, then says so with a way back. */
  function change(said: string, act: () => Promise<Outcome>, back: () => Promise<Outcome>) {
    startTransition(async () => {
      const { reason } = await answered(act());
      if (reason) toast.error(reason);
      else toast(said, { duration: UNDO_MS, action: { label: "Undo", onClick: () => undo(back) } });
    });
  }

  function undo(back: () => Promise<Outcome>) {
    startTransition(async () => {
      const { reason } = await answered(back());
      if (reason) toast.error(reason);
    });
  }

  function hrefOf(card: SearchCard): string | undefined {
    const board = index?.boards.find((each) => each.id === card.boardId);
    return board && cardPath(board, card.id);
  }

  function run(act: Act) {
    onOpenChange(false);
    setText("");
    if ("card" in act) rememberCard(act.card.id);
    switch (act.does) {
      case "go":
        if (act.href === "/focus") rememberPlace();
        return startTransition(() => router.push(act.href));
      case "move":
        return startTransition(async () => {
          const { moved, refused, reason } = await answered(moveCardsAction([act.card.id], { columnId: act.column.id }), {
            moved: [],
            refused: [],
          });
          const problem = reason ?? refused[0]?.reason;
          if (problem) {
            toast.error(problem);
            return;
          }
          if (act.column.type === "done") {
            const detail: CardFinished = { cardId: act.card.id, columnId: act.column.id };
            window.dispatchEvent(new CustomEvent(CARD_FINISHED_EVENT, { detail }));
          }
          toast(movedText([act.card.title], act.column.name), {
            duration: UNDO_MS,
            action: { label: "Undo", onClick: () => undo(() => undoMovesAction(moved)) },
          });
        });
      case "due":
        return change(
          dueText(act.card.title, act.day),
          () => setCardDueAction(act.card.id, act.day),
          () => setCardDueAction(act.card.id, act.card.dueOn),
        );
      case "give": {
        const to = act.person?.isMe ? "you" : act.person?.name;
        return change(
          to ? `Gave “${act.card.title}” to ${to}` : `“${act.card.title}” is with nobody now`,
          () => setCardAssigneeAction(act.card.id, act.person?.id ?? null),
          () => setCardAssigneeAction(act.card.id, act.card.assigneeId),
        );
      }
      case "pick":
        return change(
          `Put “${act.card.title}” in ${act.part === "day" ? "My Day" : "This evening"}`,
          () => pickForMyDayAction(act.card.id, act.part),
          () => backToPart(act.card),
        );
      case "unpick":
        return change(
          `Took “${act.card.title}” off ${act.card.pickedFor === "evening" ? "This evening" : "My Day"}`,
          () => unpickFromMyDayAction(act.card.id),
          () => backToPart(act.card),
        );
      case "focus":
        return focus.start({ id: act.card.id, title: act.card.title, href: hrefOf(act.card) });
      case "add":
        return startTransition(async () => {
          const { reason, captured } = await answered(captureCardAction(act.columnId, act.capture), { captured: null });
          if (reason || !captured || captured.ask) {
            toast.error(reason ?? "Couldn't add the card. Try again.");
            return;
          }
          const { cardId } = captured;
          const board = index?.boards.find((each) => each.columns.some((column) => column.id === act.columnId));
          rememberCard(cardId);
          toast([`Added to ${captured.where}.`, ...captured.notes].join(" "), {
            duration: UNDO_MS,
            action: board && {
              label: "Open",
              onClick: () => startTransition(() => router.push(cardPath(board, cardId))),
            },
          });
        });
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setText("");
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-ink/25 transition-opacity duration-150 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup className="fixed top-3 left-1/2 z-50 w-[calc(100%-24px)] max-w-[600px] -translate-x-1/2 overflow-hidden rounded-2xl bg-surface shadow-[0_24px_64px_rgba(16,24,40,0.24)] transition-[opacity,scale] duration-150 outline-none data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0 motion-reduce:transition-none md:top-[120px]">
          <Dialog.Title className="sr-only">Search</Dialog.Title>
          <Command
            label="Find a card, or say what to do"
            loop
            shouldFilter={false}
            value={at}
            onValueChange={(id) => setPicked({ id, text })}
          >
            <div className="flex items-center gap-[10px] border-b border-line-soft px-4">
              <Search size={18} className="flex-none text-ink-faint" aria-hidden="true" />
              <Command.Input
                autoFocus
                value={text}
                onValueChange={setText}
                placeholder="Find a card, or say what to do…"
                className="h-[52px] min-w-0 flex-1 border-0 bg-transparent text-[16px] outline-none placeholder:text-ink-faint focus-visible:shadow-none"
              />
              <kbd className="hidden rounded-md border border-line px-[5px] font-sans text-[11px] leading-[18px] font-medium text-ink-faint md:block">
                Esc
              </kbd>
            </div>
            <Command.List className="max-h-[min(460px,60vh)] scroll-py-2 overflow-y-auto p-[6px]">
              {failed && index === null && (
                <p className="px-[10px] py-4 text-ink-muted">Couldn&rsquo;t load your boards. Close this and try again.</p>
              )}
              {!failed && index === null && (
                <Command.Loading>
                  <p className="px-[10px] py-4 text-ink-muted">Loading…</p>
                </Command.Loading>
              )}
              {index !== null && <Command.Empty className="px-[10px] py-4 text-ink-muted">Nothing matches.</Command.Empty>}
              {groups.map(([group, each]) => (
                <Command.Group
                  key={group}
                  heading={group}
                  className="[&_[cmdk-group-heading]]:truncate [&_[cmdk-group-heading]]:px-[10px] [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-ink-faint"
                >
                  {each.map((answer) => (
                    <Row key={answer.id} answer={answer} named={!group.startsWith("For ")} onRun={() => run(answer.act)} />
                  ))}
                </Command.Group>
              ))}
            </Command.List>
            <p className="m-0 hidden border-t border-line-soft px-4 py-[10px] text-[12px] text-ink-faint md:block">
              Type a few words of a card, then <b className="font-semibold text-ink-muted">done</b>,{" "}
              <b className="font-semibold text-ink-muted">friday</b>, <b className="font-semibold text-ink-muted">my day</b> or
              someone&rsquo;s name.
            </p>
          </Command>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Puts a card back where it was in today's plan, which may be nowhere. */
function backToPart({ id, pickedFor }: SearchCard): Promise<Outcome> {
  return pickedFor ? pickForMyDayAction(id, pickedFor) : unpickFromMyDayAction(id);
}

/** One answer. `named` is false under a heading that already names the card. */
function Row({ answer, named, onRun }: { answer: Answer; named: boolean; onRun: () => void }) {
  const isChange = answer.before !== "";
  // "Move to Done" under the card's name; “Move “Book the movers” to Done” elsewhere.
  const [before, after] = named ? [answer.before, answer.after] : [`${answer.before} ${answer.after}`.trim(), ""];
  return (
    <Command.Item
      value={answer.id}
      onSelect={onRun}
      className="group flex min-h-11 cursor-pointer items-center gap-[10px] rounded-[10px] px-[10px] py-2 text-[14px] data-[selected=true]:bg-soft"
    >
      <RowPicture answer={answer} />
      <span className="flex min-w-0 flex-1 items-baseline gap-[5px]">
        {before && <span className="flex-none">{named ? before : before.replace(/ on$/, "")}</span>}
        {named && (
          <span className={`min-w-[4ch] truncate ${isChange ? "font-semibold" : ""}`}>
            {isChange ? `“${answer.title}”` : answer.title}
          </span>
        )}
        {after && <span className="max-w-[55%] flex-none truncate">{after}</span>}
      </span>
      <span className="max-w-[40%] flex-none truncate text-[12px] text-ink-faint">{answer.where}</span>
      <CornerDownLeft
        size={14}
        aria-hidden="true"
        className="-ml-1 hidden flex-none text-ink-faint md:block md:opacity-0 md:group-data-[selected=true]:opacity-100"
      />
    </Command.Item>
  );
}

const PICTURES = {
  "page-home": Home,
  "page-calendar": CalendarDays,
  "page-list": List,
  "page-new-board": Plus,
  "page-focus": Timer,
  "page-close": Moon,
  "page-you": UserRound,
  board: LayoutGrid,
  due: CalendarDays,
  "no-due": CalendarX2,
  give: UserRound,
  day: Sun,
  evening: Moon,
  focus: Timer,
  add: Plus,
} satisfies Record<string, LucideIcon>;

/** Which picture stands for an answer that has no column and no icon of its own. */
function pictureOf({ act, id }: Answer): keyof typeof PICTURES {
  if (act.does === "due") return act.day ? "due" : "no-due";
  if (act.does === "pick") return act.part;
  if (act.does === "unpick") return act.card.pickedFor ?? "day";
  if (act.does === "go" || act.does === "move") return id in PICTURES ? (id as keyof typeof PICTURES) : "board";
  return act.does;
}

function RowPicture({ answer }: { answer: Answer }) {
  const { columnType, icon } = answer;
  if (columnType) {
    return (
      <span aria-hidden="true" className="flex w-4 flex-none justify-center">
        <span className="size-2 rounded-full" style={{ background: COLUMN_TYPES[columnType].accent }} />
      </span>
    );
  }
  if (icon) {
    return (
      <span aria-hidden="true" className="w-4 flex-none text-center text-[14px]">
        <BoardMark icon={icon} />
      </span>
    );
  }
  const Picture = PICTURES[pictureOf(answer)];
  return <Picture size={16} aria-hidden="true" className="flex-none text-ink-muted" />;
}
