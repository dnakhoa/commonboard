"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FIELD } from "@/components/drawer";
import { answered } from "@/lib/answered";
import {
  MAX_FILE_BYTES,
  MAX_FILES_PER_CARD,
  TOO_MANY_FILES,
  fileAddedOn,
  fileBadge,
  fileSize,
  tooBigReason,
} from "@/lib/cards/files";
import { UploadCancelled, sendFile } from "@/lib/cards/upload";
import { TOAST_MS } from "@/lib/undo-last";
import type { CardFile } from "@/server/card-files";
import {
  addCardFileAction,
  discardCardFileUploadAction,
  removeCardFileAction,
  startCardFileUploadAction,
} from "../../card-actions";
import type { SaveCard } from "./use-card-details";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";

/** Takes files dropped on the open card; set by its Files section once the card has loaded. */
export type FileDrop = RefObject<((files: File[]) => void) | null>;

/** A file on its way to the card. */
type Upload = {
  key: string;
  name: string;
  percent: number;
  /**
   * sending: the bytes are on their way to storage. adding: they arrived and are going on the
   * card. added: on the card, until the panel reads it back.
   */
  phase: "sending" | "adding" | "added";
  fileId: string | null;
};

export function CardFiles({
  files,
  cardId,
  timeZone,
  now,
  fileDropRef,
  save,
  onAdded,
}: {
  files: CardFile[];
  cardId: string;
  timeZone: string;
  now: Date;
  fileDropRef: FileDrop;
  save: SaveCard;
  onAdded: () => void;
}) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  /** Files taken off the card whose Undo is still on offer, by id. */
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [problem, setProblem] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const cancelled = useRef(new Set<string>());
  const stopSending = useRef(new Map<string, () => void>());
  /** Each removed file's toast. A file can't be put back once deleted, so it goes when its toast does. */
  const removals = useRef(new Map<string, string | number>());

  const onCard = (upload: Upload) => upload.fileId !== null && files.some((file) => file.id === upload.fileId);
  const inFlight = uploads.filter((upload) => !onCard(upload));

  async function addFiles(chosen: File[]) {
    if (chosen.length === 0) return;
    setProblem(null);
    let room = MAX_FILES_PER_CARD - files.length - inFlight.length;
    if (chosen.length > room) {
      // A file waiting for Undo still takes up a place, so on a full card it goes now.
      room += removals.current.size;
      await finishRemovals();
    }
    for (const file of chosen) {
      const big = tooBigReason(file.name, file.size);
      if (big) {
        setProblem(big);
        continue;
      }
      if (room <= 0) {
        setProblem(TOO_MANY_FILES);
        break;
      }
      room -= 1;
      void upload(file);
    }
  }

  async function upload(file: File) {
    const key = crypto.randomUUID();
    const change = (patch: Partial<Upload>) =>
      setUploads((all) => all.map((each) => (each.key === key ? { ...each, ...patch } : each)));
    const fail = (reason: string) => {
      setUploads((all) => all.filter((each) => each.key !== key));
      setProblem(reason);
    };
    setUploads((all) => [...all, { key, name: file.name, percent: 0, phase: "sending", fileId: null }]);

    const start = await answered(startCardFileUploadAction(cardId, { name: file.name, size: file.size }));
    if (cancelled.current.has(key)) return;
    if (start.reason !== null) return fail(start.reason);

    const sending = sendFile(start.url, file, (percent) => change({ percent }));
    stopSending.current.set(key, sending.cancel);
    try {
      await sending.done;
    } catch (error) {
      if (!(error instanceof UploadCancelled)) fail(`Couldn't upload ${file.name}. Try again.`);
      return;
    } finally {
      stopSending.current.delete(key);
    }
    if (cancelled.current.has(key)) {
      void discardCardFileUploadAction(cardId, start.path);
      return;
    }

    change({ percent: 100, phase: "adding" });
    const added = await answered(addCardFileAction(cardId, start.path, file.name), { id: null });
    if (added.reason !== null) return fail(added.reason);
    change({ phase: "added", fileId: added.id });
    onAdded();
  }

  function cancel(key: string) {
    cancelled.current.add(key);
    stopSending.current.get(key)?.();
    setUploads((all) => all.filter((each) => each.key !== key));
  }

  /** Ends a file's wait for Undo. False when it had already ended. */
  function endWait(fileId: string): boolean {
    if (!removals.current.delete(fileId)) return false;
    setRemoved(new Set(removals.current.keys()));
    return true;
  }

  async function finishRemoval(fileId: string) {
    if (!endWait(fileId)) return;
    await save(() => removeCardFileAction(fileId), {
      details: (now) => ({ ...now, files: now.files.filter((file) => file.id !== fileId) }),
    });
  }

  async function finishRemovals() {
    await Promise.all(
      [...removals.current].map(([fileId, toastId]) => {
        const finished = finishRemoval(fileId);
        toast.dismiss(toastId);
        return finished;
      }),
    );
  }

  function remove(file: CardFile) {
    setProblem(null);
    setUploads((all) => all.filter((each) => each.fileId !== file.id));
    const finish = () => void latest.current.finishRemoval(file.id);
    const toastId = toast(`Removed “${file.name}”`, {
      duration: TOAST_MS,
      action: { label: "Undo", onClick: () => endWait(file.id) },
      onAutoClose: finish,
      onDismiss: finish,
    });
    removals.current.set(file.id, toastId);
    setRemoved(new Set(removals.current.keys()));
  }

  // Dropped files come here, and removals still waiting for Undo finish when the card closes.
  const latest = useRef({ addFiles, finishRemoval, finishRemovals });
  useEffect(() => {
    latest.current = { addFiles, finishRemoval, finishRemovals };
  });
  useEffect(() => {
    const handlers = latest;
    fileDropRef.current = (dropped) => void handlers.current.addFiles(dropped);
    return () => {
      fileDropRef.current = null;
      void handlers.current.finishRemovals();
    };
  }, [fileDropRef]);

  // A toast's time stops while the page is hidden. The person asked for the file to go, so then it
  // goes by a clock of its own, or at once when the page does.
  useEffect(() => {
    const finish = () => void latest.current.finishRemovals();
    let timer: number | undefined;
    const onHidden = () => {
      window.clearTimeout(timer);
      if (document.hidden) timer = window.setTimeout(finish, TOAST_MS);
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", finish);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", finish);
    };
  }, []);

  const shown = files.filter((file) => !removed.has(file.id));

  return (
    <section data-print={shown.length === 0 ? "none" : undefined} className="flex flex-col gap-2">
      <h3 className={`m-0 ${FIELD.label}`}>Files</h3>

      {shown.map((file) => (
        <FileRow
          key={file.id}
          name={file.name}
          detail={`${fileSize(file.sizeBytes)} · ${fileAddedOn(file.addedAt, now, timeZone)}`}
          href={`/files/${file.id}`}
          action={{ label: `Remove ${file.name}`, run: () => remove(file) }}
        />
      ))}
      {inFlight.map((upload) => (
        <FileRow
          key={upload.key}
          name={upload.name}
          detail={upload.phase === "sending" ? `Uploading… ${upload.percent}%` : "Adding…"}
          percent={upload.phase === "sending" ? upload.percent : null}
          action={upload.phase === "sending" ? { label: `Cancel upload of ${upload.name}`, run: () => cancel(upload.key) } : null}
        />
      ))}

      {problem && (
        <span role="alert" className="text-[12px] leading-4 font-medium text-danger">
          {problem}
        </span>
      )}

      <div className="flex flex-wrap items-center gap-[6px]">
        <button type="button" onClick={() => picker.current?.click()} className={`${FIELD.ghost} -ml-[10px]`}>
          <PixelIcon name="plus" scale={1} />
          Add a file
        </button>
        <span className={`${FIELD.hint} print:hidden`}>
          <span className="pointer-coarse:hidden">or drop files on this card · up to {fileSize(MAX_FILE_BYTES)} each</span>
          <span className="hidden pointer-coarse:inline">Up to {fileSize(MAX_FILE_BYTES)} each</span>
        </span>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          onChange={(event) => {
            void addFiles([...(event.target.files ?? [])]);
            event.target.value = "";
          }}
        />
      </div>
    </section>
  );
}

/** A file on the card, or on its way: shaped like a link's row. */
function FileRow({
  name,
  detail,
  href,
  percent = null,
  action,
}: {
  name: string;
  detail: string;
  /** Where the name opens the file; none while it uploads. */
  href?: string;
  /** How much has been sent, drawn as a bar along the row's foot. */
  percent?: number | null;
  action: { label: string; run: () => void } | null;
}) {
  const badge = fileBadge(name);
  const text = (
    <>
      <span className="block truncate text-[13px] leading-[18px] font-medium text-ink">{name}</span>
      <span className="block truncate text-[12px] leading-4 text-ink-muted">{detail}</span>
    </>
  );
  return (
    <div className="relative flex items-center gap-[10px] overflow-hidden rounded-[10px] border border-line bg-surface py-2 pr-1 pl-[10px]">
      <span aria-hidden="true" className="flex size-7 flex-none items-center justify-center rounded-lg bg-soft text-[11px] font-semibold text-ink-muted uppercase">
        {badge || <PixelIcon name="file" scale={1} />}
      </span>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className="min-w-0 flex-1 hover:underline">
          {text}
        </a>
      ) : (
        <span className="min-w-0 flex-1">{text}</span>
      )}
      {action ? (
        <button type="button" aria-label={action.label} onClick={action.run} className={FIELD.iconButton}>
          <PixelIcon name="x" scale={1} />
        </button>
      ) : (
        <span aria-hidden="true" className="size-11 flex-none md:size-9" />
      )}
      {percent !== null && (
        <span
          aria-hidden="true"
          className="absolute bottom-0 left-0 h-[3px] bg-accent transition-[width] duration-150 ease-linear motion-reduce:transition-none"
          style={{ width: `${percent}%` }}
        />
      )}
    </div>
  );
}
