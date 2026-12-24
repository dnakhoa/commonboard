"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { CsvError } from "@/lib/csv/csv";
import { readRows, rowsOfText } from "@/lib/csv/read-file";
import { readSheet, type Sheet } from "@/lib/csv/sheet-plan";
import { isDialogOpen } from "@/lib/dialogs";

const NOTHING_THERE = "There are no rows under the headings, so there's nothing to make cards of.";

/**
 * Reads a spreadsheet that is picked or dropped, and cells copied out of one and pasted anywhere on
 * the page but in a field. What can't be read comes back as words for the person.
 */
export function useSheetFile({
  onSheet,
  onReason,
  takesPaste = true,
}: {
  /** `fileName` is null for pasted cells. */
  onSheet: (sheet: Sheet, fileName: string | null) => void;
  onReason: (reason: string) => void;
  takesPaste?: boolean;
}) {
  const [reading, setReading] = useState(false);

  function show(rows: string[][], fileName: string | null) {
    const sheet = readSheet(rows, Intl.DateTimeFormat().resolvedOptions().timeZone);
    if (sheet) onSheet(sheet, fileName);
    else onReason(NOTHING_THERE);
  }

  async function open(file: File | undefined) {
    if (!file) return;
    setReading(true);
    try {
      show(await readRows(file), file.name);
    } catch (error) {
      if (!(error instanceof CsvError)) console.error("reading a spreadsheet failed", error);
      onReason(error instanceof CsvError ? error.message : "That file couldn't be read. Try an .xlsx or .csv file.");
    } finally {
      setReading(false);
    }
  }

  // Cells copied from a spreadsheet arrive as lines of text with tabs between them.
  const onPaste = useEffectEvent((event: ClipboardEvent) => {
    if (!takesPaste || isDialogOpen()) return;
    if ((event.target as Element | null)?.closest?.("input, textarea, select, [contenteditable]")) return;
    const text = event.clipboardData?.getData("text/plain") ?? "";
    if (!/\t/.test(text) || !/[\r\n]\s*\S/.test(text)) return;
    event.preventDefault();
    try {
      show(rowsOfText(text, "\t"), null);
    } catch {
      onReason("Those cells couldn't be read. Copy them again, headings included.");
    }
  });
  useEffect(() => {
    const paste = (event: ClipboardEvent) => onPaste(event);
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  }, []);

  return { reading, open };
}
