"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { DropOverlay, useDropZone } from "@/components/drawer";
import { useSheetFile } from "@/components/sheet/use-sheet-file";
import { pickSheet } from "./bring-in/picked-sheet";

/**
 * The board's columns, which take a spreadsheet: dropped on them, or cells copied out of one and
 * pasted. It goes to the page that shows its cards before any is added.
 */
export function SheetDrop({
  boardId,
  boardName,
  path,
  canEdit,
  children,
}: {
  boardId: string;
  boardName: string;
  path: string;
  canEdit: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const { open } = useSheetFile({
    onSheet(sheet, fileName) {
      pickSheet(boardId, sheet, fileName);
      router.push(`${path}/bring-in`);
    },
    onReason: (reason) => toast.error(reason),
    takesPaste: canEdit,
  });
  const drop = { label: `Drop it to add its rows to ${boardName}`, hint: "Excel or CSV", onFiles: (files: File[]) => void open(files[0]) };
  const dropZone = useDropZone(canEdit ? drop : undefined);
  return (
    <div {...dropZone.handlers} className="relative flex min-w-0 flex-1 flex-col">
      {children}
      {dropZone.over && <DropOverlay drop={drop} />}
    </div>
  );
}
