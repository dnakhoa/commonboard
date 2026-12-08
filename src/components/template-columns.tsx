import { COLUMN_TYPES } from "@/lib/boards/column-types";
import type { BoardTemplate } from "@/lib/boards/templates";

/** A starting point's columns as small chips, each dotted with its column type's colour. */
export function TemplateColumns({ columns }: { columns: BoardTemplate["columns"] }) {
  return (
    <span className="flex flex-wrap gap-[6px]">
      {columns.map((column) => (
        <span
          key={column.name}
          className="inline-flex h-6 items-center gap-[6px] rounded-full bg-soft px-2 text-[12px] font-semibold text-ink-soft"
        >
          <span aria-hidden="true" className="size-[6px] rounded-full" style={{ background: COLUMN_TYPES[column.type].accent }} />
          {column.name}
        </span>
      ))}
    </span>
  );
}
