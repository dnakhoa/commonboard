"use client";

import { Select } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { startTransition, useId, useOptimistic } from "react";
import { toast } from "sonner";
import { FIELD } from "@/components/drawer";
import { Face } from "@/components/face";
import { MENU_POPUP } from "@/components/ui/styles";
import { answered } from "@/lib/answered";
import type { OnBoard } from "@/lib/people/on-board";
import { TOAST_MS } from "@/lib/undo-last";
import { setCardAssigneeAction } from "../../card-actions";

const NOBODY = "nobody";

/**
 * Who has the card: one person on the board, or nobody. It changes at once, and the toast takes it
 * back. Whoever is given a card gets a letter about it, which the database sends.
 */
export function CardWho({ card, people }: { card: { id: string; title: string; assigneeId: string | null }; people: OnBoard[] }) {
  const id = useId();
  const [assigneeId, show] = useOptimistic(card.assigneeId);
  const has = people.find((person) => person.id === assigneeId);

  function give(personId: string | null) {
    const before = assigneeId;
    if (personId === before) return;
    startTransition(async () => {
      show(personId);
      const { reason } = await answered(setCardAssigneeAction(card.id, personId));
      if (reason) {
        toast.error(reason);
        return;
      }
      const to = people.find((person) => person.id === personId);
      toast(to ? `${to.isMe ? "You have" : `${to.name} has`} “${card.title}”` : `Nobody has “${card.title}”`, {
        duration: TOAST_MS,
        action: {
          label: "Undo",
          onClick: () =>
            startTransition(async () => {
              const undone = await answered(setCardAssigneeAction(card.id, before));
              if (undone.reason) toast.error(undone.reason);
            }),
        },
      });
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <span className={FIELD.label} id={id}>
        Who
      </span>
      <Select.Root
        value={assigneeId ?? NOBODY}
        onValueChange={(value) => value !== null && give(value === NOBODY ? null : value)}
        modal={false}
      >
        <Select.Trigger
          data-print="keep"
          aria-labelledby={`${id} ${id}-now`}
          className="flex h-12 w-full items-center gap-[10px] rounded-[14px] bg-panel-field px-[14px] text-left text-[16px] font-semibold text-ink outline-none focus-visible:shadow-[0_0_0_3px_var(--color-accent-ring)] lg:text-[15px]"
        >
          <WhoFace person={has} size={24} />
          <span id={`${id}-now`} className={`min-w-0 flex-1 truncate ${assigneeId ? "" : "font-medium text-ink-muted"}`}>
            {has ? fullName(has) : assigneeId ? "Someone who has left the board" : "Nobody"}
          </span>
          <ChevronDown size={16} strokeWidth={2.2} aria-hidden="true" className="flex-none text-ink-muted" />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner side="bottom" align="start" sideOffset={6} collisionPadding={12} alignItemWithTrigger={false} className="z-50 outline-none">
            <Select.Popup className={`${MENU_POPUP} w-[var(--anchor-width)]`}>
              <Select.List className="max-h-[280px] overflow-y-auto outline-none">
                {[...people, null].map((person) => (
                  <Select.Item
                    key={person?.id ?? NOBODY}
                    value={person?.id ?? NOBODY}
                    label={person?.name ?? "Nobody"}
                    className="flex h-9 w-full cursor-pointer items-center gap-[10px] rounded-lg px-[10px] text-[14px] outline-none select-none focus-visible:shadow-none data-[highlighted]:bg-soft pointer-coarse:h-11"
                  >
                    <WhoFace person={person ?? undefined} size={22} />
                    <Select.ItemText className="min-w-0 flex-1 truncate">{person ? fullName(person) : "Nobody"}</Select.ItemText>
                    <Select.ItemIndicator>
                      <Check size={16} strokeWidth={2.4} aria-hidden="true" />
                    </Select.ItemIndicator>
                  </Select.Item>
                ))}
              </Select.List>
              <p className="mx-1 mt-[6px] mb-0 border-t border-line-soft px-[6px] pt-2 pb-1 text-[12px] leading-4 text-ink-muted">
                Everyone on this board. Use Share to add someone.
              </p>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}

function fullName(person: OnBoard): string {
  return person.isMe ? `${person.name} (you)` : person.name;
}

function WhoFace({ person, size }: { person: OnBoard | undefined; size: number }) {
  if (person) return <Face id={person.id} label={person.name} size={size} />;
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className="flex-none rounded-full border-[1.5px] border-dashed border-ink-faint"
    />
  );
}
