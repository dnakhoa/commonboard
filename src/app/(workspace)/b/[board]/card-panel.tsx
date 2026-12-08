"use client";

import { Dialog } from "@base-ui/react/dialog";
import { File as FileIcon, Plus, X } from "lucide-react";
import { type RefObject, startTransition, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { SunIcon, TimerIcon } from "@/components/card-tile";
import { Drawer, FIELD } from "@/components/drawer";
import { shortDay } from "@/lib/calendar/calendar";
import {
  MAX_FILE_BYTES,
  MAX_FILES_PER_CARD,
  TOO_MANY_FILES,
  fileAddedOn,
  fileBadge,
  fileSize,
  tooBigReason,
} from "@/lib/cards/files";
import { historyText, historyWhen } from "@/lib/cards/history-text";
import { REPEAT_LABELS, type RepeatRule } from "@/lib/cards/repeats";
import { UploadCancelled, sendFile } from "@/lib/cards/upload";
import type { Column } from "@/server/boards";
import type { CardFile } from "@/server/card-files";
import type { Card, CardDetails } from "@/server/cards";
import {
  type ActionResult,
  addCardFileAction,
  addCardLinkAction,
  addChecklistItemAction,
  cardDetailsAction,
  discardCardFileUploadAction,
  removeCardFileAction,
  removeCardLinkAction,
  removeChecklistItemAction,
  startCardFileUploadAction,
  renameCardAction,
  setCardDueAction,
  setCardNotesAction,
  setCardRepeatAction,
  setCardStartAction,
  setChecklistItemDoneAction,
} from "../../card-actions";
import { lookUpLink } from "../../link-actions";

/** Takes files dropped on the open card; set by its Files section once the card has loaded. */
type FileDrop = RefObject<((files: File[]) => void) | null>;

/**
 * A card, open: its title, column, due and start days, how it repeats, My Day and focus, notes,
 * checklist, links, files and history. Every change saves as it is made. A drawer on a desktop,
 * the whole screen on a phone. Files can be dropped anywhere on it.
 */
export function CardPanel({
  card,
  columns,
  board,
  timeZone,
  myDay,
  onMove,
  onFocus,
  onClose,
}: {
  card: Card | null;
  columns: Column[];
  board: { name: string; icon: string | null };
  timeZone: string;
  myDay: { picked: boolean; onToggle: () => void };
  onMove: (columnId: string) => void;
  onFocus: () => void;
  onClose: () => void;
}) {
  const column = card && columns.find((each) => each.id === card.columnId);
  const fileDropRef: FileDrop = useRef<((files: File[]) => void) | null>(null);
  return (
    <Drawer
      open={Boolean(card)}
      onOpenChange={(open) => !open && onClose()}
      label={card?.title ?? "Card"}
      width={540}
      drop={{
        label: "Drop to add to this card",
        hint: `Up to ${fileSize(MAX_FILE_BYTES)} each`,
        onFiles: (files) => fileDropRef.current?.(files),
      }}
      head={
        <span className="flex min-w-0 flex-1 items-center gap-[6px] text-[13px] font-semibold text-ink-muted">
          {board.icon && <span aria-hidden="true">{board.icon}</span>}
          <span className="truncate">
            {board.name}
            {column && ` · ${column.name}`}
          </span>
        </span>
      }
    >
      {card && (
        <PanelBody
          key={card.id}
          card={card}
          columns={columns}
          timeZone={timeZone}
          myDay={myDay}
          onMove={onMove}
          onFocus={onFocus}
          fileDropRef={fileDropRef}
        />
      )}
    </Drawer>
  );
}

function PanelBody({
  card,
  columns,
  timeZone,
  myDay,
  onMove,
  onFocus,
  fileDropRef,
}: {
  card: Card;
  columns: Column[];
  timeZone: string;
  myDay: { picked: boolean; onToggle: () => void };
  onMove: (columnId: string) => void;
  onFocus: () => void;
  fileDropRef: FileDrop;
}) {
  const [details, setDetails] = useState<CardDetails | null>(null);
  // When the details were read: what "Today" on a file means.
  const [readAt, setReadAt] = useState(() => new Date(0));
  const [version, setVersion] = useState(0);

  // Read again whenever the card changes here or elsewhere, so the history stays true.
  useEffect(() => {
    let stale = false;
    cardDetailsAction(card.id).then(
      (found) => {
        if (stale) return;
        setDetails(found);
        setReadAt(new Date());
      },
      () => !stale && toast.error("Couldn't load the card. Close it and try again."),
    );
    return () => {
      stale = true;
    };
  }, [card.id, card.columnId, card.dueOn, card.startOn, card.title, card.repeats, version]);

  function save(change: () => Promise<ActionResult>) {
    startTransition(async () => {
      const { reason } = await change();
      if (reason) toast.error(reason);
      setVersion((v) => v + 1);
    });
  }

  return (
    <>
      <Dialog.Title render={<div />} className="m-0">
        <Title key={card.title} title={card.title} onSave={(title) => save(() => renameCardAction(card.id, title))} />
      </Dialog.Title>

      <div className="grid grid-cols-[96px_1fr] items-center gap-x-3 gap-y-2">
        <label className="text-[13px] font-semibold text-ink-muted" htmlFor="card-column">
          Column
        </label>
        <div>
          <select
            id="card-column"
            value={card.columnId}
            onChange={(event) => onMove(event.target.value)}
            className={FIELD.select}
          >
            {columns.map((each) => (
              <option key={each.id} value={each.id}>
                {each.name}
              </option>
            ))}
          </select>
        </div>

        <label className="text-[13px] font-semibold text-ink-muted" htmlFor="card-due">
          Due
        </label>
        <DayField
          id="card-due"
          day={card.dueOn}
          empty="No due date"
          clearLabel="Take off the due date"
          onPick={(day) => save(() => setCardDueAction(card.id, day))}
        />

        <label className="text-[13px] font-semibold text-ink-muted" htmlFor="card-start">
          Starts
        </label>
        <DayField
          id="card-start"
          day={card.startOn}
          empty="No start date"
          clearLabel="Take off the start date"
          onPick={(day) => save(() => setCardStartAction(card.id, day))}
        />

        <label className="text-[13px] font-semibold text-ink-muted" htmlFor="card-repeat">
          Repeats
        </label>
        <div>
          <select
            id="card-repeat"
            value={card.repeats ?? "never"}
            onChange={(event) => {
              const rule = event.target.value === "never" ? null : (event.target.value as RepeatRule);
              save(() => setCardRepeatAction(card.id, rule));
            }}
            className={FIELD.select}
          >
            <option value="never">Never</option>
            {(Object.keys(REPEAT_LABELS) as RepeatRule[]).map((rule) => (
              <option key={rule} value={rule}>
                {REPEAT_LABELS[rule]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={myDay.picked}
          onClick={myDay.onToggle}
          className={`${FIELD.chip} md:h-9 md:px-[14px] ${myDay.picked ? "border-transparent bg-accent-soft text-accent-ink" : ""}`}
        >
          <SunIcon />
          {myDay.picked ? "On My Day" : "Add to My Day"}
        </button>
        <button type="button" onClick={onFocus} className={`${FIELD.chip} md:h-9 md:px-[14px]`}>
          <TimerIcon size={15} />
          Start a 25-min focus
        </button>
      </div>

      {details ? (
        <>
          <Notes key={details.notes} notes={details.notes} onSave={(notes) => save(() => setCardNotesAction(card.id, notes))} />
          <Checklist details={details} cardId={card.id} save={save} />
          <Links details={details} cardId={card.id} save={save} />
          <Files
            files={details.files}
            cardId={card.id}
            timeZone={timeZone}
            now={readAt}
            fileDropRef={fileDropRef}
            save={save}
            onAdded={() => setVersion((v) => v + 1)}
          />
          <section className="flex flex-col gap-[10px]">
            <h3 className="m-0 text-[13px] font-bold">History</h3>
            <ol className="m-0 flex list-none flex-col p-0">
              {details.history.toReversed().map((entry, i) => (
                <li key={i} className="flex items-start gap-[10px] py-[6px] text-[13px] leading-[18px] text-ink-soft">
                  <span aria-hidden="true" className="flex w-5 flex-none justify-center pt-px text-ink-faint">
                    •
                  </span>
                  <span className="min-w-0 flex-1">{historyText(entry)}</span>
                  <span className="text-[12px] whitespace-nowrap text-ink-faint tabular-nums">{historyWhen(entry.at, timeZone)}</span>
                </li>
              ))}
            </ol>
          </section>
        </>
      ) : (
        <p className="text-[13px] text-ink-muted">Loading…</p>
      )}
    </>
  );
}

function Title({ title, onSave }: { title: string; onSave: (title: string) => void }) {
  const [draft, setDraft] = useState(title);
  function commit() {
    const next = draft.trim();
    if (!next) setDraft(title);
    else if (next !== title) onSave(next);
  }
  return (
    <>
      <label className="sr-only" htmlFor="card-title">
        Title
      </label>
      <textarea
        id="card-title"
        rows={1}
        value={draft}
        maxLength={200}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        className="-mx-2 w-[calc(100%+16px)] resize-none rounded-lg border border-transparent bg-transparent px-2 py-1 text-[21px] leading-7 pointer-coarse:py-2 font-bold tracking-[-0.015em] text-ink [field-sizing:content] outline-none hover:border-line focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-ring)]"
      />
    </>
  );
}

/** A day picked with the browser's own date picker, shown as a chip; × takes it off. */
function DayField({
  id,
  day,
  empty,
  clearLabel,
  onPick,
}: {
  id: string;
  day: string | null;
  empty: string;
  clearLabel: string;
  onPick: (day: string | null) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <span className={`${FIELD.chip} relative ${day ? "" : "border-dashed text-ink-muted"}`}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
          <path d="M3.5 10h17M8 3v4M16 3v4" />
        </svg>
        {day ? shortDay(day) : empty}
        <input
          id={id}
          type="date"
          value={day ?? ""}
          onChange={(event) => event.target.value && onPick(event.target.value)}
          className="absolute -inset-px cursor-pointer opacity-0"
        />
      </span>
      {day && (
        <button type="button" aria-label={clearLabel} onClick={() => onPick(null)} className={FIELD.iconButton}>
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function Notes({ notes, onSave }: { notes: string; onSave: (notes: string) => void }) {
  const [draft, setDraft] = useState(notes);
  return (
    <section className="flex flex-col gap-[10px]">
      <label className="text-[13px] font-bold" htmlFor="card-notes">
        Notes
      </label>
      <textarea
        id="card-notes"
        value={draft}
        placeholder="Anything worth remembering"
        maxLength={20000}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => draft !== notes && onSave(draft)}
        className="min-h-[84px] w-full resize-y rounded-[10px] border border-line bg-surface px-3 py-[10px] text-[16px] leading-[21px] text-ink outline-none focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-ring)] md:text-[14px]"
      />
    </section>
  );
}

function Checklist({
  details,
  cardId,
  save,
}: {
  details: CardDetails;
  cardId: string;
  save: (change: () => Promise<ActionResult>) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const items = details.checklist;
  const done = items.filter((item) => item.done).length;

  function add() {
    const text = draft.trim();
    if (!text) return setAdding(false);
    setDraft("");
    save(() => addChecklistItemAction(cardId, text));
  }

  return (
    <section className="flex flex-col gap-[10px]">
      <h3 className="m-0 flex items-center gap-2 text-[13px] font-bold">
        Checklist
        {items.length > 0 && (
          <span className="font-semibold text-ink-faint tabular-nums">
            {done} of {items.length}
          </span>
        )}
      </h3>
      {items.length > 0 && (
        <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-column">
          <i className="block h-full rounded-full bg-done-fill" style={{ width: `${(done / items.length) * 100}%` }} />
        </div>
      )}
      <ul className="m-0 flex list-none flex-col p-0">
        {items.map((item) => (
          <li key={item.id} className="group/item flex min-h-11 items-center gap-[10px] text-[14px] md:min-h-8">
            <button
              type="button"
              role="checkbox"
              aria-checked={item.done}
              aria-label={item.text}
              onClick={() => save(() => setChecklistItemDoneAction(item.id, !item.done))}
              className="-m-3 flex size-11 flex-none items-center justify-center md:-m-[6px] md:size-8"
            >
              <span
                className={`flex size-5 items-center justify-center rounded-md border-[1.5px] ${item.done ? "border-accent bg-accent text-on-accent" : "border-field-line bg-surface text-transparent"}`}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </span>
            </button>
            <span className={`min-w-0 flex-1 ${item.done ? "text-ink-muted line-through" : ""}`}>{item.text}</span>
            <button
              type="button"
              aria-label={`Remove ${item.text}`}
              onClick={() => save(() => removeChecklistItemAction(item.id))}
              className={`${FIELD.iconButton} opacity-0 group-hover/item:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100`}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {adding ? (
        <input
          autoFocus
          aria-label="New item"
          value={draft}
          maxLength={200}
          placeholder="What needs doing?"
          onChange={(event) => setDraft(event.target.value)}
          onBlur={add}
          onKeyDown={(event) => {
            if (event.key === "Enter") add();
            if (event.key === "Escape") {
              event.stopPropagation();
              setDraft("");
              setAdding(false);
            }
          }}
          className={FIELD.input}
        />
      ) : (
        <button type="button" onClick={() => setAdding(true)} className={`${FIELD.ghost} self-start px-0`}>
          <Plus size={16} aria-hidden="true" />
          Add an item
        </button>
      )}
    </section>
  );
}

function Links({
  details,
  cardId,
  save,
}: {
  details: CardDetails;
  cardId: string;
  save: (change: () => Promise<ActionResult>) => void;
}) {
  const [draft, setDraft] = useState("");
  const [looking, setLooking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  function add() {
    const text = draft.trim();
    if (!text) return;
    setLooking(true);
    setProblem(null);
    startTransition(async () => {
      const found = await lookUpLink(text);
      setLooking(false);
      if (!found) {
        setProblem("That doesn't look like a web link or a DOI.");
        return;
      }
      setDraft("");
      save(() => addCardLinkAction(cardId, found.url, found.title));
    });
  }

  return (
    <section className="flex flex-col gap-[10px]">
      <h3 className="m-0 text-[13px] font-bold">Links</h3>
      {details.links.map((link) => {
        const host = hostOf(link.url);
        return (
          <div key={link.id} className="flex items-center gap-[10px] rounded-[10px] border border-line bg-surface py-2 pr-1 pl-[10px]">
            <span aria-hidden="true" className="flex size-7 flex-none items-center justify-center rounded-lg bg-soft text-[11px] font-extrabold text-ink-muted uppercase">
              {host === "doi.org" ? "DOI" : host.slice(0, 2)}
            </span>
            <a href={link.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 hover:underline">
              <span className="block truncate text-[13px] leading-[18px] font-semibold text-ink">{link.title || link.url}</span>
              <span className="block truncate text-[12px] leading-4 text-ink-muted">{host}</span>
            </a>
            <button type="button" aria-label={`Remove ${link.title || host}`} onClick={() => save(() => removeCardLinkAction(link.id))} className={FIELD.iconButton}>
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        );
      })}
      {looking && <span className={FIELD.hint}>Looking it up…</span>}
      {problem && (
        <span role="alert" className="text-[12px] leading-4 font-semibold text-danger">
          {problem}
        </span>
      )}
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <label className="sr-only" htmlFor="card-link">
          Paste a link or DOI
        </label>
        <input
          id="card-link"
          value={draft}
          placeholder="Paste a link or DOI"
          onChange={(event) => setDraft(event.target.value)}
          className={FIELD.input}
        />
        <button type="submit" className={`${FIELD.button} md:h-10`}>
          Add
        </button>
      </form>
    </section>
  );
}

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

/** How long a removed file waits for Undo before it is deleted. */
const UNDO_MS = 8000;

function Files({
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
  save: (change: () => Promise<ActionResult>) => void;
  onAdded: () => void;
}) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [removed, setRemoved] = useState<CardFile | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const cancelled = useRef(new Set<string>());
  const stopSending = useRef(new Map<string, () => void>());
  const removal = useRef<{ file: CardFile; timer: ReturnType<typeof setTimeout> } | null>(null);

  const onCard = (upload: Upload) => upload.fileId !== null && files.some((file) => file.id === upload.fileId);
  const inFlight = uploads.filter((upload) => !onCard(upload));

  function addFiles(chosen: File[]) {
    if (chosen.length === 0) return;
    setProblem(null);
    let room = MAX_FILES_PER_CARD - files.length - inFlight.length;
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

    const start = await startCardFileUploadAction(cardId, { name: file.name, size: file.size });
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
    const added = await addCardFileAction(cardId, start.path, file.name);
    if (added.reason !== null) return fail(added.reason);
    change({ phase: "added", fileId: added.id });
    onAdded();
  }

  function cancel(key: string) {
    cancelled.current.add(key);
    stopSending.current.get(key)?.();
    setUploads((all) => all.filter((each) => each.key !== key));
  }

  function finishRemoval() {
    const pending = removal.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    removal.current = null;
    setRemoved(null);
    save(() => removeCardFileAction(pending.file.id));
  }

  function remove(file: CardFile) {
    finishRemoval();
    setProblem(null);
    setUploads((all) => all.filter((each) => each.fileId !== file.id));
    removal.current = { file, timer: setTimeout(finishRemoval, UNDO_MS) };
    setRemoved(file);
  }

  function undo() {
    const pending = removal.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    removal.current = null;
    setRemoved(null);
  }

  // Dropped files come here, and a removal still waiting for Undo finishes when the card closes.
  const latest = useRef({ addFiles, finishRemoval });
  useEffect(() => {
    latest.current = { addFiles, finishRemoval };
  });
  useEffect(() => {
    const handlers = latest;
    fileDropRef.current = (dropped) => handlers.current.addFiles(dropped);
    return () => {
      fileDropRef.current = null;
      handlers.current.finishRemoval();
    };
  }, [fileDropRef]);

  const shown = files.filter((file) => file.id !== removed?.id);

  return (
    <section className="flex flex-col gap-[10px]">
      <h3 className="m-0 text-[13px] font-bold">Files</h3>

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

      {removed && (
        <div role="status" className="flex items-center justify-between gap-[10px] rounded-[10px] bg-soft py-1 pr-1 pl-3">
          <span className="min-w-0 truncate text-[12px] leading-4 text-ink-soft">Removed {removed.name}</span>
          <button
            type="button"
            onClick={undo}
            className="h-11 flex-none rounded-[10px] px-[10px] text-[13px] font-semibold text-accent-ink hover:bg-ghost-hover md:h-9"
          >
            Undo
          </button>
        </div>
      )}

      {problem && (
        <span role="alert" className="text-[12px] leading-4 font-semibold text-danger">
          {problem}
        </span>
      )}

      <div className="flex flex-wrap items-center gap-[6px]">
        <button type="button" onClick={() => picker.current?.click()} className={`${FIELD.ghost} px-0`}>
          <Plus size={16} aria-hidden="true" />
          Add a file
        </button>
        <span className={FIELD.hint}>
          <span className="pointer-coarse:hidden">or drop files on this card · up to {fileSize(MAX_FILE_BYTES)} each</span>
          <span className="hidden pointer-coarse:inline">Up to {fileSize(MAX_FILE_BYTES)} each</span>
        </span>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          onChange={(event) => {
            addFiles([...(event.target.files ?? [])]);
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
      <span className="block truncate text-[13px] leading-[18px] font-semibold text-ink">{name}</span>
      <span className="block truncate text-[12px] leading-4 text-ink-muted">{detail}</span>
    </>
  );
  return (
    <div className="relative flex items-center gap-[10px] overflow-hidden rounded-[10px] border border-line bg-surface py-2 pr-1 pl-[10px]">
      <span aria-hidden="true" className="flex size-7 flex-none items-center justify-center rounded-lg bg-soft text-[11px] font-extrabold text-ink-muted uppercase">
        {badge || <FileIcon size={14} />}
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
          <X size={14} aria-hidden="true" />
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

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
