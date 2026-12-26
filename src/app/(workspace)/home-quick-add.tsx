"use client";

import Link from "next/link";
import { type ClipboardEvent, type RefObject, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { BoardMark } from "@/components/board-mark";
import { useWorkspaceTimeZone } from "@/components/sky-shell";
import { answered } from "@/lib/answered";
import { BOARD_COLOUR_CLASSES } from "@/lib/boards/colours";
import { shortDay, todayIn } from "@/lib/calendar/calendar";
import { cardsText } from "@/lib/cards/card-moves";
import { listLines } from "@/lib/cards/note-format";
import { repeatText } from "@/lib/cards/repeats";
import { type Capture, parseCapture } from "@/lib/home/capture";
import { NEW_CARD_EVENT } from "@/lib/new-card-event";
import { TOAST_MS } from "@/lib/undo-last";
import type { SomedayPicture } from "@/server/someday";
import type { AddTarget } from "@/server/work";
import { archiveCardsAction } from "./b/[board]/actions";
import { addList } from "./b/[board]/bring-in/add-list";
import { captureCardAction } from "./capture-actions";
import { captureInboxCardAction, deleteInboxCardAction } from "./inbox/actions";
import { undoSomedayColumnAction } from "./someday-actions";
import { SomedayQuestion } from "./someday-question";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";

/**
 * Home's capture: type a card, pick which board it lands on (each board's first to-do column),
 * press Enter. A few words plan the card ("tonight", "3 jan", "every week", "someday") and # with
 * a board's name sends it there; chips under the field say what they will do. The field stays focused so several can go in one after another.
 * The phone's + shows the same form in a sheet: there it has its own `id`, leaves the N
 * shortcut to the page, and calls `onAdded` once a card is in.
 */
export function HomeQuickAdd({
  targets,
  id = "home-add",
  shortcut = true,
  field: givenField,
  onAdded,
  allowInbox = false,
}: {
  targets: AddTarget[];
  /** Offers Inbox as a capture destination without changing the board targets used elsewhere. */
  allowInbox?: boolean;
  /** The field's id; the board picker and the error take theirs from it. */
  id?: string;
  /** Whether the N shortcut focuses this field. */
  shortcut?: boolean;
  /** A ref to the field, for whoever opens the form to focus it. */
  field?: RefObject<HTMLInputElement | null>;
  onAdded?: () => void;
}) {
  const [columnId, setColumnId] = useState(targets[0]?.columnId ?? "");
  const [text, setText] = useState("");
  const [reason, setReason] = useState<string | null>(null);
  const [inboxAdded, setInboxAdded] = useState(false);
  /** A someday card whose board has no set-aside column, waiting on the Someday question. */
  const [asking, setAsking] = useState<{ ask: SomedayPicture; typed: string; columnId: string; capture: Capture } | null>(null);
  const timeZone = useWorkspaceTimeZone();

  // The N shortcut starts a card here.
  useEffect(() => {
    if (!shortcut) return;
    const focus = () => document.getElementById(id)?.focus();
    window.addEventListener(NEW_CARD_EVENT, focus);
    return () => window.removeEventListener(NEW_CARD_EVENT, focus);
  }, [id, shortcut]);
  const [pending, startTransition] = useTransition();
  const ownField = useRef<HTMLInputElement>(null);
  const field = givenField ?? ownField;
  const capture = parseCapture(
    text,
    todayIn(new Date(), timeZone),
    targets.map((each) => each.board),
  );
  const target =
    targets.find((each) => each.board.id === capture.boardId) ??
    targets.find((each) => each.columnId === columnId) ??
    targets[0];
  const inbox = allowInbox && columnId === "inbox" && !capture.boardId;

  if (!target) return null;

  /** Adds the card, which was typed as `typed`: back in the field if it is refused, unless the next one is there. */
  function send(typed: string, into: string, plan: Capture, addSomedayColumn = false) {
    startTransition(async () => {
      if (inbox) {
        const { reason, inboxId } = await answered(captureInboxCardAction(plan), { inboxId: null });
        setReason(reason);
        if (reason || !inboxId) {
          setText((next) => next || typed);
          return;
        }
        setInboxAdded(true);
        field.current?.focus();
        onAdded?.();
        toast(`Added to Inbox.`, {
          duration: TOAST_MS,
          action: {
            label: "Undo",
            onClick: () =>
              startTransition(async () => {
                const undone = await answered(deleteInboxCardAction(inboxId));
                if (undone.reason) toast.error(undone.reason);
                else setInboxAdded(false);
              }),
          },
        });
        return;
      }
      const { reason, captured } = await answered(captureCardAction(into, plan, addSomedayColumn), { captured: null });
      setReason(reason);
      if (!captured) {
        setAsking(null);
        setText((next) => next || typed);
        return;
      }
      if (captured.ask) {
        setAsking({ ask: captured.ask, typed, columnId: into, capture: plan });
        return;
      }
      setAsking(null);
      const { added, cardId } = captured;
      if (added) {
        const { board } = targets.find((each) => each.columnId === into) ?? target;
        toast(`Added a Someday column to ${board.name}`, {
          duration: TOAST_MS,
          action: {
            label: "Undo",
            onClick: async () => {
              const undone = await answered(undoSomedayColumnAction(cardId, added));
              if (undone.reason) toast.error(undone.reason);
            },
          },
        });
      } else {
        toast([`Added to ${captured.where}.`, ...captured.notes].join(" "));
      }
      field.current?.focus();
      onAdded?.();
    });
  }

  function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim()) return;
    // Emptied at once, so the next card can be typed while this one is saved.
    setText("");
    send(text, target.columnId, capture);
  }

  /** A list pasted into the empty field: a card for each line, as they are written. */
  function onPaste(event: ClipboardEvent) {
    const titles = listLines(event.clipboardData.getData("text"));
    if (titles.length < 2 || text.trim()) return;
    event.preventDefault();
    if (inbox) {
      startTransition(async () => {
        for (const title of titles) {
          const planned = parseCapture(title, todayIn(new Date(), timeZone), targets.map((each) => each.board));
          const { reason, inboxId } = await answered(captureInboxCardAction(planned), { inboxId: null });
          if (reason || !inboxId) {
            setReason(reason ?? "Couldn't add the cards to Inbox. Try again.");
            return;
          }
        }
        setInboxAdded(true);
        onAdded?.();
        toast(`Added ${titles.length} cards to Inbox.`);
      });
      return;
    }
    startTransition(async () => {
      const { cardIds, reason } = await addList(target.board.id, target.columnId, titles);
      setReason(reason);
      if (reason) return;
      toast(`Added ${cardsText(titles)} to ${target.board.name}`, {
        duration: TOAST_MS,
        action: {
          label: "Undo",
          onClick: async () => {
            const undone = await answered(archiveCardsAction(cardIds));
            if (undone.reason) toast.error(undone.reason);
          },
        },
      });
      onAdded?.();
    });
  }

  const label = (each: AddTarget) => `${each.board.name} · ${each.columnName}`;
  const destinationLabel = inbox ? "Inbox" : label(target);
  const colours = BOARD_COLOUR_CLASSES[target.board.colour];
  const typed = text.trim() !== "";

  return (
    <div className="flex flex-col gap-[10px] print:hidden">
      <form
        onSubmit={add}
        style={{ animationDelay: "0.05s" }}
        className="zen-rise flex min-h-[54px] items-center gap-x-2 gap-y-2 rounded-2xl md:flex-wrap md:gap-x-3 bg-surface/90 py-[6px] pr-[7px] pl-4 shadow-capture focus-within:shadow-[inset_0_0_0_1px_var(--color-accent),0_0_0_3px_var(--color-accent-glow)] md:min-h-[60px] md:pr-[9px] md:pl-[18px]"
      >
        <label htmlFor={id} className="sr-only">
          Add a card
        </label>
        <input
          ref={field}
          id={id}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setReason(null);
            setInboxAdded(false);
          }}
          onPaste={onPaste}
          placeholder="Add something…"
          autoComplete="off"
          maxLength={500}
          aria-invalid={reason ? true : undefined}
          aria-describedby={reason ? `${id}-error` : undefined}
          className="h-11 min-w-0 flex-[1_1_0px] bg-transparent text-[16px] font-normal outline-none placeholder:text-ink-faint focus-visible:shadow-none md:flex-[1_1_160px] md:text-[17px]"
        />
        {/* The board and column it lands in: on a phone only the column, beside the board's mark,
            so the field, this and Add keep to one row. The select lies unseen over the chip. */}
        <div className="group relative min-w-0 rounded-[13px] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-1/2 left-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-[9px] ${target.board.icon ? colours.fill : colours.mark}`}
          >
            {inbox ? <PixelIcon name="archive" scale={1} /> : target.board.icon && <BoardMark icon={target.board.icon} />}
          </span>
          <span
            aria-hidden={targets.length > 1 || allowInbox ? true : undefined}
            className={`flex h-11 max-w-[128px] items-center rounded-[13px] bg-panel-field pl-11 text-[13px] font-semibold text-ink-soft md:max-w-[220px] ${targets.length > 1 ? "pr-8 group-has-[select:hover]:bg-ghost-hover" : "pr-3"}`}
          >
            <span className="truncate md:hidden">{inbox ? "Inbox" : target.columnName}</span>
            <span className="truncate max-md:hidden">{destinationLabel}</span>
            {targets.length === 1 && <span className="sr-only md:hidden"> on {target.board.name}</span>}
          </span>
          {targets.length > 1 || allowInbox ? (
            <>
              <label htmlFor={`${id}-to`} className="sr-only">
                Add to
              </label>
              <select
                id={`${id}-to`}
                value={columnId}
                onChange={(event) => {
                  setColumnId(event.target.value);
                  setInboxAdded(false);
                }}
                className="absolute inset-0 size-full cursor-pointer appearance-none text-[16px] opacity-0"
              >
                {targets.map((each) => (
                  <option key={each.columnId} value={each.columnId}>
                    {label(each)}
                  </option>
                ))}
                {allowInbox && <option value="inbox">Inbox</option>}
              </select>
              <PixelIcon name="chevron-down" scale={1}
                className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2" />
            </>
          ) : null}
        </div>
        <button
          type="submit"
          className="flex h-11 flex-none items-center justify-center gap-[6px] rounded-[10px] bg-accent px-[18px] text-[14px] font-semibold text-on-accent hover:bg-accent-hover max-md:w-11 max-md:px-0"
        >
          <PixelIcon name="plus-light" scale={1} />
          <span className="max-md:sr-only">{pending ? "Adding…" : "Add"}</span>
        </button>
      </form>
      <div className="flex flex-wrap items-center gap-2 pl-[18px] text-[13px] text-ink-muted md:min-h-[26px]">
        {typed && (
          <>
            <span>
              Lands in {inbox ? "Inbox" : capture.someday ? target.board.name : label(target)}
            </span>
            {capture.title && (
              <span className="inline-flex h-[26px] max-w-full items-center truncate rounded-full bg-surface px-[10px] text-[12px] font-semibold text-ink">
                “{capture.title}”
              </span>
            )}
          </>
        )}
        {/* What the words will do, read out as they appear. */}
        <span aria-live="polite" className="inline-flex flex-wrap items-center gap-2">
          {typed && <PlanChips capture={capture} />}
        </span>
      </div>
      {inboxAdded && (
        <Link href="/inbox" className="pl-[18px] text-[13px] font-semibold text-accent-ink hover:underline">
          Open Inbox
        </Link>
      )}
      {reason && (
        <p id={`${id}-error`} role="alert" className="px-1 text-[13px] font-medium text-danger">
          {reason}
        </p>
      )}
      <SomedayQuestion
        ask={asking?.ask ?? null}
        pending={pending}
        onAdd={() => asking && send(asking.typed, asking.columnId, asking.capture, true)}
        onKeep={() => asking && send(asking.typed, asking.columnId, { ...asking.capture, someday: false })}
      />
    </div>
  );
}

/** The chips for what a capture's words plan: its due day, how it repeats, My Day or This evening, Someday. */
function PlanChips({ capture }: { capture: Capture }) {
  const chip = "inline-flex h-[26px] items-center gap-[6px] rounded-full px-[10px] text-[12px] font-semibold whitespace-nowrap";
  return (
    <>
      {capture.due && <span className={`${chip} bg-accent-soft text-accent-hover`}>Due {shortDay(capture.due)}</span>}
      {capture.repeats && (
        <span className={`${chip} bg-soft text-ink-soft`}>
          <PixelIcon name="repeat" scale={1} />
          {repeatText(capture.repeats, null, capture.due)}
        </span>
      )}
      {capture.pickFor === "day" && (
        <span className={`${chip} bg-sun-soft text-sun-ink`}>
          <PixelIcon name="sun" scale={1} />
          My Day
        </span>
      )}
      {capture.pickFor === "evening" && (
        <span className={`${chip} bg-evening-soft text-evening-ink`}>
          <PixelIcon name="moon" scale={1} />
          Evening
        </span>
      )}
      {capture.someday && (
        <span className={`${chip} bg-someday-soft text-someday-ink`}>
          <PixelIcon name="archive" scale={1} />
          Someday
        </span>
      )}
    </>
  );
}
