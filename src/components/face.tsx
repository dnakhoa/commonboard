import { avatarColour, initialOf } from "@/lib/people/avatar";

/** A round face: a person's initial on their colour, or a dashed ring for an unused invite. */
export function Face({ id, label: text, invited = false, size = 24 }: { id: string; label: string; invited?: boolean; size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.45), ...(invited ? {} : { background: avatarColour(id) }) }}
      className={`inline-flex flex-none items-center justify-center rounded-full font-semibold ring-2 ring-surface ${invited ? "border-[1.5px] border-dashed border-ink-faint bg-surface text-ink-muted" : "text-white"}`}
    >
      {initialOf(text)}
    </span>
  );
}
