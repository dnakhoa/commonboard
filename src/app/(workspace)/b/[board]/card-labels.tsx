"use client";

import { Popover } from "@base-ui/react/popover";
import { Check, Plus, X } from "lucide-react";
import { startTransition, useId, useOptimistic, useRef, useState } from "react";
import { toast } from "sonner";
import { FIELD } from "@/components/drawer";
import { answered } from "@/lib/answered";
import { BOARD_COLOUR_CLASSES } from "@/lib/boards/colours";
import { isEnter } from "@/lib/keys";
import type { Label } from "@/server/boards";
import { addCardLabelAction, removeCardLabelAction } from "../../card-actions";

/**
 * A card's labels in its panel: each as a chip with × to take it off, and "Add a label", which
 * ticks the board's labels or, from what's typed, makes a new one in the next colour.
 */
export function CardLabels({ cardId, labelIds, labels }: { cardId: string; labelIds: string[]; labels: Label[] }) {
  const id = useId();
  const [worn, show] = useOptimistic(labelIds, (current: string[], change: { id: string; on: boolean }) =>
    change.on ? [...current, change.id] : current.filter((id) => id !== change.id),
  );
  const [typed, setTyped] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const clean = typed.trim();
  const shown = labels.filter((label) => label.name.toLowerCase().includes(clean.toLowerCase()));
  const named = labels.some((label) => label.name.toLowerCase() === clean.toLowerCase());

  function toggle(label: Label) {
    const on = !worn.includes(label.id);
    startTransition(async () => {
      show({ id: label.id, on });
      const { reason } = await answered(
        on ? addCardLabelAction(cardId, { id: label.id }) : removeCardLabelAction(cardId, label.id),
      );
      if (reason) toast.error(reason);
    });
  }

  function make() {
    if (!clean) return;
    const existing = labels.find((label) => label.name.toLowerCase() === clean.toLowerCase());
    setTyped("");
    if (existing) {
      if (!worn.includes(existing.id)) toggle(existing);
      return;
    }
    startTransition(async () => {
      const { reason } = await answered(addCardLabelAction(cardId, { name: clean }));
      if (reason) toast.error(reason);
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <span className={FIELD.label} id={id}>
        Labels
      </span>
      <div role="group" aria-labelledby={id} className="flex flex-wrap items-center gap-2">
        {labels
          .filter((label) => worn.includes(label.id))
          .map((label) => (
            <span
              key={label.id}
              className={`inline-flex h-9 max-w-full items-center gap-1 rounded-full pr-[6px] pl-3 text-[13px] font-medium ${BOARD_COLOUR_CLASSES[label.colour].fill} ${BOARD_COLOUR_CLASSES[label.colour].ink}`}
            >
              <span className="truncate">{label.name}</span>
              <button
                type="button"
                onClick={() => toggle(label)}
                aria-label={`Take off ${label.name}`}
                className="relative flex size-6 flex-none items-center justify-center rounded-full opacity-70 after:absolute after:-inset-[10px] after:content-[''] hover:bg-black/5 hover:opacity-100"
              >
                <X size={12} strokeWidth={2.4} aria-hidden="true" />
              </button>
            </span>
          ))}
        <Popover.Root onOpenChange={(open) => !open && setTyped("")}>
          <Popover.Trigger className="relative inline-flex h-9 items-center after:absolute after:inset-x-0 after:-inset-y-1 after:content-[''] gap-[6px] rounded-full border border-dashed border-field-line px-3 text-[13px] font-medium text-ink-muted hover:bg-ghost-hover hover:text-ink">
            <Plus size={14} strokeWidth={2.4} aria-hidden="true" />
            Add a label
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner side="bottom" align="start" sideOffset={6} collisionPadding={12} className="z-50">
              <Popover.Popup
                initialFocus={field}
                aria-label="Labels"
                className="flex w-[264px] flex-col gap-1 rounded-xl border border-line bg-surface p-[6px] text-ink shadow-[0_12px_32px_rgba(16,24,40,0.16)] outline-none"
              >
                <input
                  ref={field}
                  value={typed}
                  onChange={(event) => setTyped(event.target.value)}
                  onKeyDown={(event) => {
                    if (isEnter(event)) {
                      event.preventDefault();
                      make();
                    }
                  }}
                  maxLength={40}
                  aria-label="Find or make a label"
                  placeholder="Find or make a label"
                  className="h-11 w-full rounded-lg border border-field-line bg-surface px-3 text-[16px] outline-none placeholder:text-ink-faint focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-ring)] md:h-9 md:text-[14px]"
                />
                <ul className="m-0 flex max-h-[240px] list-none flex-col overflow-y-auto p-0">
                  {shown.map((label) => {
                    const on = worn.includes(label.id);
                    return (
                      <li key={label.id}>
                        <button
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggle(label)}
                          className="flex h-11 w-full items-center gap-[10px] rounded-lg px-[10px] text-left hover:bg-soft md:h-9"
                        >
                          <span
                            aria-hidden="true"
                            className={`flex size-4 flex-none items-center justify-center rounded-[5px] border ${on ? "border-accent bg-accent text-on-accent" : "border-field-line bg-surface"}`}
                          >
                            {on && <Check size={12} strokeWidth={3} />}
                          </span>
                          <span
                            className={`min-w-0 truncate rounded-full px-2 text-[13px] leading-6 font-medium ${BOARD_COLOUR_CLASSES[label.colour].fill} ${BOARD_COLOUR_CLASSES[label.colour].ink}`}
                          >
                            {label.name}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {clean && !named && (
                  <button
                    type="button"
                    onClick={make}
                    className="flex h-11 w-full items-center gap-2 rounded-lg px-[10px] text-left text-[13px] font-medium text-ink hover:bg-soft md:h-9"
                  >
                    <Plus size={14} strokeWidth={2.4} aria-hidden="true" />
                    <span className="min-w-0 truncate">Make “{clean}”</span>
                  </button>
                )}
                {labels.length === 0 && !clean && (
                  <p className="m-0 px-[10px] py-2 text-[12px] leading-4 text-ink-muted">
                    Type a name to make this board&rsquo;s first label.
                  </p>
                )}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </div>
    </div>
  );
}
