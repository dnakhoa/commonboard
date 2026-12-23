"use client";

import { ArrowRight } from "lucide-react";
import { Activity, useRef, useState } from "react";
import { DropOverlay, useDropZone } from "@/components/drawer";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { useSheetFile } from "@/components/sheet/use-sheet-file";
import { boardNameFrom, SHEET_FILES } from "@/lib/csv/read-file";
import type { Sheet } from "@/lib/csv/sheet-plan";
import { NewBoardForm } from "./new-board-form";
import { SheetForm } from "./sheet-form";

/**
 * New board: from a starting point, or from a spreadsheet, which can be picked, dropped anywhere on
 * the page, or copied and pasted. What was filled in on one stays while the other shows.
 */
export function NewBoard() {
  const [picked, setPicked] = useState<{ sheet: Sheet; fileName: string | null } | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const chooser = useRef<HTMLInputElement>(null);
  const { reading, open } = useSheetFile({
    onSheet(sheet, fileName) {
      setReason(null);
      setPicked({ sheet, fileName });
      window.scrollTo({ top: 0 });
    },
    onReason: setReason,
  });

  const drop = { label: "Drop it to start a board", hint: "Excel or CSV", onFiles: (files: File[]) => void open(files[0]) };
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
      {picked && (
        <SheetForm
          key={picked.fileName ?? "pasted"}
          sheet={picked.sheet}
          fileName={picked.fileName}
          startName={picked.fileName ? boardNameFrom(picked.fileName) : "New board"}
          onBack={() => setPicked(null)}
        />
      )}
      <Activity mode={picked ? "hidden" : "visible"}>
        <div className="flex w-full max-w-[880px] flex-col gap-6 px-4 pt-5 pb-10 md:px-12 md:pt-10">
          <div className="flex flex-col gap-2">
            <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.02em] md:text-[28px] md:leading-[34px]">New board</h1>
            <p className="text-[15px] leading-6 text-ink-muted">
              Pick a starting point. You can rename the columns, add your own and change everything later.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => chooser.current?.click()}
              disabled={reading}
              aria-describedby={reason ? "sheet-reason" : undefined}
              className="sheet-start group flex cursor-pointer items-center gap-[14px] rounded-2xl border border-line bg-surface p-4 text-left hover:border-card-line-hover"
            >
              <PixelIcon name="sheet" scale={2} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[16px] font-semibold">{reading ? "Reading it…" : "Start from a spreadsheet"}</span>
                <span className="text-[14px] leading-5 text-ink-muted">
                  Excel or CSV. <span className="hidden md:inline">Choose a file, drop it here, or paste the cells.</span> You check how it was read
                  before anything is made.
                </span>
              </span>
              <ArrowRight
                size={18}
                aria-hidden="true"
                className="flex-none text-ink-muted transition-transform duration-150 group-hover:translate-x-[3px] motion-reduce:transition-none"
              />
            </button>
            {reason && (
              <p id="sheet-reason" role="alert" className="text-[13px] leading-[18px] font-medium text-danger">
                {reason}
              </p>
            )}
          </div>
          <NewBoardForm />
        </div>
      </Activity>
    </div>
  );
}
