import { COLUMN_TYPES } from "@/lib/boards/column-types";
import type { BoardTemplate } from "@/lib/boards/templates";

/** What a starting point brings: its columns as small chips, then its fields and first cards in words. */
export function TemplateColumns({ template }: { template: BoardTemplate }) {
  const { columns, fields = [], cards = [] } = template;
  const brings = [
    fields.length > 0 && `Fields: ${fields.map((field) => field.name).join(", ")}`,
    cards.length > 0 && `${cards.length} cards to begin with`,
  ].filter(Boolean);
  return (
    <>
      <span className="flex flex-wrap gap-[6px]">
        {columns.map((column) => (
          <span
            key={column.name}
            className="inline-flex h-6 items-center gap-[6px] rounded-full bg-soft px-2 text-[12px] font-medium text-ink-soft"
          >
            <span aria-hidden="true" className="size-[6px] rounded-full" style={{ background: COLUMN_TYPES[column.type].accent }} />
            {column.name}
          </span>
        ))}
      </span>
      {brings.length > 0 && <span className="text-[13px] leading-[18px] text-ink-muted">{brings.join(" · ")}</span>}
    </>
  );
}
