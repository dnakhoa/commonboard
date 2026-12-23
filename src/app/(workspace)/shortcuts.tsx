"use client";

import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { isDialogOpen } from "@/lib/dialogs";
import { NEW_CARD_EVENT } from "@/lib/new-card-event";
import { useSearchKey } from "@/lib/search/search-key";
import { undoLast } from "@/lib/undo-last";

const anywhere = (searchKey: string): [string, string[]][] => [
  ["New card", ["N"]],
  ["Search, or say what to do", ["/", searchKey]],
  ["Undo what you just did", [searchKey === "⌘K" ? "⌘Z" : "Ctrl Z"]],
  ["Go to Home", ["G", "H"]],
  ["Go to Calendar", ["G", "C"]],
  ["Go to List", ["G", "L"]],
  ["This list", ["?"]],
];

const ON_A_CARD: [string, string[]][] = [
  ["Pick a card", ["←", "↑", "↓", "→"]],
  ["Open it", ["↵"]],
  ["Move to column 1–9", ["1", "…", "9"]],
  ["Due date", ["D"]],
  ["Add to My Day", ["T"]],
  ["Start a 25-min focus", ["F"]],
  ["Select it, and others", ["X"]],
  ["Select with the mouse", ["⇧", "Click"]],
];

/** What Home's quick add makes of some words (src/lib/home/capture.ts), and a column's of a list. */
const IN_A_NEW_CARD: [string, string[]][] = [
  ["Due that day", ["fri", "3 jan", "in 2 weeks"]],
  ["On My Day, or this evening", ["today", "tonight"]],
  ["Comes back once done", ["every day", "every week"]],
  ["Onto a board", ["#name"]],
  ["For later", ["someday"]],
  ["A card for each line, on a board", ["paste a list"]],
];

/**
 * Keys that work on every page: N new card, / search, G then H, C or L to go somewhere, ⌘Z to undo,
 * ? for this list. None of them fire while typing in a field, and only ⌘Z with a dialog open: the
 * open card is one, and what was just done to it can be undone too.
 */
export function Shortcuts({ onSearch }: { onSearch: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const searchKey = useSearchKey();
  const pendingG = useRef(0);

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    if (event.metaKey || event.ctrlKey) {
      if (event.key === "z" && !event.shiftKey && undoLast()) event.preventDefault();
      return;
    }
    if (isDialogOpen()) return;

    const key = event.key;
    if (Date.now() - pendingG.current < 1200) {
      pendingG.current = 0;
      const to = { h: "/", c: "/calendar", l: "/list" }[key.toLowerCase()];
      if (to) {
        event.preventDefault();
        router.push(to);
      }
      return;
    }
    if (key === "g") pendingG.current = Date.now();
    else if (key === "?") {
      event.preventDefault();
      setOpen(true);
    } else if (key === "/") {
      event.preventDefault();
      onSearch();
    } else if (key === "n") {
      event.preventDefault();
      window.dispatchEvent(new Event(NEW_CARD_EVENT));
    }
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  return (
    <Dialog.Root open={open} onOpenChange={(next) => setOpen(next)}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-scrim" />
        <Dialog.Popup className="fixed top-3 left-1/2 z-50 max-h-[calc(100dvh-24px)] w-[calc(100%-24px)] max-w-[620px] -translate-x-1/2 overflow-y-auto rounded-2xl border border-line bg-surface shadow-[0_12px_32px_rgba(16,24,40,0.16)] outline-none md:top-[120px]">
          <div className="flex h-16 items-center gap-2 border-b border-line-soft pr-4 pl-6">
            <Dialog.Title className="m-0 flex-1 text-[17px] font-semibold tracking-[-0.01em]">Keyboard shortcuts</Dialog.Title>
            <Dialog.Close aria-label="Close" className="flex size-9 items-center justify-center rounded-[10px] text-ink-muted hover:bg-ghost-hover hover:text-ink">
              <X size={18} strokeWidth={2.2} aria-hidden="true" />
            </Dialog.Close>
          </div>
          <div className="grid gap-x-8 gap-y-1 px-6 pt-2 pb-6 md:grid-cols-2">
            <Group title="Anywhere" rows={anywhere(searchKey)} />
            <Group title="On a card" rows={ON_A_CARD} />
            <Group title="Words in Home’s quick add" rows={IN_A_NEW_CARD} />
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Group({ title, rows }: { title: string; rows: [string, string[]][] }) {
  return (
    <section>
      <h3 className="m-0 pt-[14px] pb-[6px] text-[12px] font-semibold tracking-[0.02em] text-ink-faint uppercase">{title}</h3>
      <dl className="m-0">
        {rows.map(([label, keys]) => (
          <div key={label} className="flex min-h-[34px] items-center gap-3 text-[14px]">
            <dt className="flex-1">{label}</dt>
            <dd className="m-0 flex gap-1">
              {keys.map((key) => (
                <kbd
                  key={key}
                  className="flex h-[26px] min-w-[26px] items-center justify-center rounded-md border border-b-2 border-line px-[7px] font-sans text-[12px] font-semibold text-ink-soft"
                >
                  {key}
                </kbd>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
