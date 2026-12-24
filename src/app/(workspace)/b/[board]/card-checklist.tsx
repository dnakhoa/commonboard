"use client";

import "./card-panel.css";
import { Plus, X } from "lucide-react";
import { type ClipboardEvent, useState } from "react";
import { toast } from "sonner";
import { FIELD } from "@/components/drawer";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { trimmed, useDraft } from "@/components/use-draft";
import { listLines } from "@/lib/cards/note-format";
import { isEnter } from "@/lib/keys";
import { TOAST_MS } from "@/lib/undo-last";
import type { ChecklistItem } from "@/server/cards";
import { addChecklistItemsAction, removeChecklistItemAction, setChecklistItemDoneAction } from "../../card-actions";
import type { SaveCard } from "./use-card-details";

/** Not on the server yet, so it can't be ticked or removed. */
const isNew = (item: ChecklistItem) => item.id.startsWith("new-");

/**
 * A card's checklist. A tick shows at once. Enter adds an item and is ready for the next; a pasted
 * list adds an item for each line. When everything is ticked, the card can go to the Done column
 * from here.
 */
export function CardChecklist({
  items,
  cardId,
  finish,
  save,
}: {
  items: ChecklistItem[];
  cardId: string;
  /** Finishes the card, and what the button says; null when it is finished already. */
  finish: { label: string; run: () => void } | null;
  save: SaveCard;
}) {
  const [adding, setAdding] = useState(false);
  const [ticked, setTicked] = useState<string | null>(null);
  const { draft, setDraft, commit } = useDraft("", (text) => addAll([text]), trimmed);
  const done = items.filter((item) => item.done).length;
  const isAllDone = items.length > 0 && done === items.length;

  /** Saves a change to the items, which shows here and in the count on the board's tile. */
  function change(action: Parameters<SaveCard>[0], edit: (items: ChecklistItem[]) => ChecklistItem[]) {
    const after = edit(items);
    void save(action, {
      face: { checklist: after.length > 0 ? { done: after.filter((item) => item.done).length, total: after.length } : null },
      details: (now) => ({ ...now, checklist: edit(now.checklist) }),
    });
  }

  function addAll(texts: string[], isDone = false) {
    const added = texts.map((text) => ({ id: `new-${crypto.randomUUID()}`, text, done: isDone }));
    change(
      () => addChecklistItemsAction(cardId, texts, isDone),
      (now) => [...now, ...added],
    );
  }

  function add() {
    if (!draft.trim()) return setAdding(false);
    commit();
    setDraft("");
  }

  function onPaste(event: ClipboardEvent<HTMLInputElement>) {
    const lines = listLines(event.clipboardData.getData("text"));
    if (lines.length < 2) return;
    event.preventDefault();
    addAll(lines);
  }

  function tick(item: ChecklistItem) {
    setTicked(item.done ? null : item.id);
    change(
      () => setChecklistItemDoneAction(item.id, !item.done),
      (now) => now.map((each) => (each.id === item.id ? { ...each, done: !item.done } : each)),
    );
  }

  function remove(item: ChecklistItem) {
    change(
      () => removeChecklistItemAction(item.id),
      (now) => now.filter((each) => each.id !== item.id),
    );
    toast(`Removed “${item.text}”`, {
      duration: TOAST_MS,
      action: { label: "Undo", onClick: () => addAll([item.text], item.done) },
    });
  }

  return (
    <section data-print={items.length === 0 ? "none" : undefined} className="flex flex-col gap-2">
      <h3 className={`m-0 flex items-center gap-2 ${FIELD.label}`}>
        Checklist
        {items.length > 0 && (
          <span className="tracking-normal text-ink-muted normal-case tabular-nums">
            {done} of {items.length}
          </span>
        )}
      </h3>
      {items.length > 0 && (
        <>
          <div aria-hidden="true" className="h-[6px] overflow-hidden rounded-full bg-panel-field">
            <i
              className="block h-full rounded-full bg-done-fill transition-[width] duration-300 ease-out motion-reduce:transition-none"
              style={{ width: `${(done / items.length) * 100}%` }}
            />
          </div>
          <ul className="m-0 flex list-none flex-col p-0">
            {items.map((item) => (
              <li
                key={item.id}
                className={`group/item flex min-h-11 items-center gap-[10px] text-[14px] font-medium md:min-h-9 ${isNew(item) ? "cl-new" : ""}`}
              >
                <button
                  type="button"
                  role="checkbox"
                  data-print="keep"
                  aria-checked={item.done}
                  aria-label={item.text}
                  disabled={isNew(item)}
                  onClick={() => tick(item)}
                  className="-m-3 flex size-11 flex-none items-center justify-center md:-m-[6px] md:size-8"
                >
                  <span
                    className={`flex size-[22px] items-center justify-center rounded-full border-2 transition-colors ${item.done ? "border-done-fill bg-done-fill text-surface" : "border-field-line bg-surface text-transparent"} ${item.done && ticked === item.id ? "done-pop" : ""}`}
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  </span>
                </button>
                <span className={`min-w-0 flex-1 [overflow-wrap:anywhere] ${item.done ? "text-ink-muted line-through" : "text-ink-soft"}`}>
                  {item.text}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${item.text}`}
                  disabled={isNew(item)}
                  onClick={() => remove(item)}
                  className={`${FIELD.iconButton} opacity-0 group-hover/item:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100`}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {isAllDone && finish && (
        <div className="arrive-soft flex min-h-12 items-center gap-x-[10px] rounded-[14px] bg-next py-1 pr-1 pl-3 text-[14px] font-medium text-next-ink">
          <PixelIcon name="tick" scale={2} />
          <span className="flex-1 whitespace-nowrap">All ticked.</span>
          <button
            type="button"
            onClick={finish.run}
            className="flex h-11 min-w-0 items-center rounded-[11px] bg-surface px-3 text-[13px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-soft md:pointer-fine:h-10"
          >
            <span className="truncate">{finish.label}</span>
          </button>
        </div>
      )}
      {adding ? (
        <input
          autoFocus
          aria-label="New item"
          value={draft}
          maxLength={200}
          placeholder="What needs doing?"
          onChange={(event) => setDraft(event.target.value)}
          onPaste={onPaste}
          onBlur={() => {
            add();
            setAdding(false);
          }}
          onKeyDown={(event) => {
            if (isEnter(event)) {
              event.preventDefault();
              add();
            }
            if (event.key === "Escape") {
              event.stopPropagation();
              setDraft("");
              setAdding(false);
            }
          }}
          className={FIELD.input}
        />
      ) : (
        <button type="button" onClick={() => setAdding(true)} className={`${FIELD.ghost} self-start -ml-[10px] font-semibold`}>
          <Plus size={16} aria-hidden="true" />
          Add an item
        </button>
      )}
    </section>
  );
}
