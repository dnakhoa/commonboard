"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { DropOverlay, useDropZone } from "@/components/drawer";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { useSheetFile } from "@/components/sheet/use-sheet-file";
import { SHEET_FILES } from "@/lib/csv/read-file";
import type { SheetTarget } from "@/lib/csv/sheet-cards";
import { CardsForm } from "./cards-form";
import { pickSheet, putSheetAway, usePickedSheet } from "./picked-sheet";
import "@/components/sheet/sheet.css";

export type BringInBoard = SheetTarget & { id: string; name: string; path: string };

/** Cards for a board from a spreadsheet: picked here, or dropped or pasted here or on the board itself. */
export function BringIn({ board }: { board: BringInBoard }) {
  const picked = usePickedSheet(board.id);
  const [reason, setReason] = useState<string | null>(null);
  const chooser = useRef<HTMLInputElement>(null);
  const { reading, open } = useSheetFile({
    onSheet(sheet, fileName) {
      setReason(null);
      pickSheet(board.id, sheet, fileName);
      window.scrollTo({ top: 0 });
    },
    onReason: setReason,
  });
  const drop = { label: `Drop it to add its rows to ${board.name}`, hint: "Excel or CSV", onFiles: (files: File[]) => void open(files[0]) };
  const dropZone = useDropZone(drop);

  return (
    <div {...dropZone.handlers} className="relative w-full flex-1">
      {dropZone.over && <DropOverlay drop={drop} />}
      <input
        ref={chooser}
        type="file"
        accept={SHEET_FILES}
        aria-label="Choose a spreadsheet"
        tabIndex={-1}
        className="sr-only"
        onChange={(event) => {
          void open(event.target.files?.[0]);
          event.target.value = ""; // so the same file can be chosen again after it is changed
        }}
      />
      {picked ? (
        <CardsForm key={picked.id} board={board} sheet={picked.sheet} fileName={picked.fileName} onBack={putSheetAway} />
      ) : (
        <div className="flex w-full max-w-[720px] flex-col gap-6 px-4 pt-5 pb-10 md:px-12 md:pt-10">
          <div className="flex flex-col gap-2">
            <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.02em] md:text-[28px] md:leading-[34px]">Bring cards in</h1>
            <p className="text-[15px] leading-6 text-ink-muted">
              A row of a spreadsheet becomes a card on {board.name}. Its columns, fields and people are matched by name, and you check it all
              before anything is added.
            </p>
          </div>
          <button
            type="button"
            onClick={() => chooser.current?.click()}
            disabled={reading}
            aria-describedby={reason ? "bring-in-reason" : undefined}
            className="sheet-start flex min-h-[220px] cursor-pointer flex-col items-center justify-center gap-3 rounded-[20px] border-2 border-dashed border-field-line bg-surface/60 p-6 text-center transition-colors duration-150 hover:border-accent hover:bg-surface motion-reduce:transition-none"
          >
            <PixelIcon name="sheet" scale={3} />
            <span className="flex flex-col gap-1">
              <span className="text-[16px] font-semibold">{reading ? "Reading it…" : "Choose a spreadsheet"}</span>
              <span className="text-[14px] leading-5 text-ink-muted">
                Excel or CSV.<span className="max-md:hidden"> Or drop it here, or paste cells you have copied.</span>
              </span>
            </span>
          </button>
          {reason && (
            <p id="bring-in-reason" role="alert" className="text-[13px] leading-[18px] font-medium text-danger">
              {reason}
            </p>
          )}
          <p className="text-[14px] leading-[22px] text-ink-muted">
            To see what fits, <a href={`${board.path}/spreadsheet`} className="font-medium text-accent hover:text-accent-hover">download this board as a spreadsheet</a> and
            add rows to it. The cards already here are left alone.
          </p>
          <Link href={board.path} className="flex h-11 items-center self-start rounded-[10px] border border-line bg-surface px-4 text-[15px] font-medium text-ink hover:bg-soft">
            Back to the board
          </Link>
        </div>
      )}
    </div>
  );
}
