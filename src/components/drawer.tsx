"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ChevronDown, Upload, X } from "lucide-react";
import { type ComponentProps, type DragEvent, type ReactNode, useRef, useState } from "react";

/** Files dragged onto a drawer: what it says while they are over it, and what takes them. */
export type DrawerDrop = { label: string; hint: string; onFiles: (files: File[]) => void };

/**
 * The v2 panel's frame, shared by the open card and Edit board. From 1024 px it floats over the
 * window's right edge as nearly white glass, 440 wide, with no visible scrim (the board makes room
 * for it); narrower, it is a sheet that rises from the bottom over a scrim, with a grab bar.
 */
export const PANEL = {
  backdrop:
    "fixed inset-0 z-40 bg-sheet-scrim transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 motion-reduce:transition-none lg:bg-transparent",
  popup:
    "fixed inset-x-0 bottom-0 z-40 mx-auto flex max-h-[92dvh] w-full max-w-[640px] flex-col rounded-t-window bg-surface text-ink shadow-sheet outline-none transition-transform duration-200 ease-out data-[ending-style]:translate-y-full data-[starting-style]:translate-y-full motion-reduce:transition-none lg:inset-y-[14px] lg:right-[14px] lg:left-auto lg:mx-0 lg:max-h-none lg:w-[440px] lg:max-w-none lg:rounded-window lg:bg-panel lg:shadow-[var(--shadow-panel),0_0_0_1px_var(--color-panel-line)] lg:backdrop-blur-[30px] lg:data-[ending-style]:translate-x-[calc(100%+14px)] lg:data-[ending-style]:translate-y-0 lg:data-[starting-style]:translate-x-[calc(100%+14px)] lg:data-[starting-style]:translate-y-0",
  grab: "mx-auto mt-[10px] h-[5px] w-10 flex-none rounded-full bg-field-line lg:hidden",
  head: "flex flex-none items-center gap-2 pt-1 pr-2 pl-[18px] lg:pt-4 lg:pr-5 lg:pl-6",
  body: "flex min-h-0 flex-1 flex-col gap-[22px] overflow-y-auto px-[18px] pt-1 pb-[calc(28px+env(safe-area-inset-bottom))] lg:px-6 lg:pb-7",
};

/** The panel's close button: a soft square, with a 44 px target around it. */
export function PanelClose() {
  return (
    <Dialog.Close aria-label="Close" className="group/close flex size-11 flex-none items-center justify-center rounded-[11px]">
      <span className="flex size-[34px] items-center justify-center rounded-[11px] bg-soft text-ink-soft group-hover/close:bg-ghost-hover group-hover/close:text-ink">
        <X size={16} strokeWidth={2.2} aria-hidden="true" />
      </span>
    </Dialog.Close>
  );
}

/**
 * A panel in the v2 frame (see PANEL), titled with its label unless given its own head. Esc, the
 * close button and a click outside close it; focus stays inside while it is open. Given `drop`, it
 * takes files dropped anywhere on it.
 */
export function Drawer({
  open,
  onOpenChange,
  label,
  head,
  drop,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What a screen reader announces the panel as. */
  label: string;
  /** What the header shows beside the close button; the label as a heading when not given. */
  head?: ReactNode;
  drop?: DrawerDrop;
  children: ReactNode;
}) {
  const dropZone = useDropZone(drop);
  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <Dialog.Portal>
        <Dialog.Backdrop className={PANEL.backdrop} />
        <Dialog.Popup aria-label={label} className={PANEL.popup} {...dropZone.handlers}>
          {drop && dropZone.over && <DropOverlay drop={drop} />}
          <span aria-hidden="true" className={PANEL.grab} />
          <div className={PANEL.head}>
            {head ?? (
              <Dialog.Title className="m-0 min-w-0 flex-1 truncate font-display text-[22px] leading-7 font-semibold tracking-[-0.02em] lg:text-[24px] lg:leading-[30px]">
                {label}
              </Dialog.Title>
            )}
            <PanelClose />
          </div>
          <div className={PANEL.body}>{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** What covers a drawer or panel while files are dragged over it; it follows the corners it sits in. */
export function DropOverlay({ drop }: { drop: DrawerDrop }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] bg-accent-soft/90">
      <div className="absolute inset-3 rounded-[14px] border-2 border-dashed border-accent" />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-accent-ink">
        <Upload size={28} strokeWidth={2} />
        <span className="text-[15px] leading-[22px] font-semibold">{drop.label}</span>
        <span className="text-[12px] leading-4 text-ink-soft">{drop.hint}</span>
      </div>
    </div>
  );
}

/**
 * Whether files are being dragged over a drawer or panel, and the handlers that take them. Enters
 * and leaves are counted, since crossing each child fires both. Drags of anything but files
 * (text, a card) are left alone.
 */
export function useDropZone(drop: DrawerDrop | undefined) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  if (!drop) return { over: false, handlers: {} };

  const carriesFiles = (event: DragEvent<HTMLElement>) => event.dataTransfer.types.includes("Files");
  return {
    over,
    handlers: {
      onDragEnter(event: DragEvent<HTMLElement>) {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        depth.current += 1;
        setOver(true);
      },
      onDragOver(event: DragEvent<HTMLElement>) {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      },
      onDragLeave(event: DragEvent<HTMLElement>) {
        if (!carriesFiles(event)) return;
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setOver(false);
      },
      onDrop(event: DragEvent<HTMLElement>) {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        depth.current = 0;
        setOver(false);
        drop.onFiles([...event.dataTransfer.files]);
      },
    },
  };
}

/** Class names shared by the panels' fields (the v2 look: small-caps labels on warm fills). */
export const FIELD = {
  label: "text-[12px] leading-4 font-semibold tracking-[0.02em] text-ink-muted uppercase",
  hint: "text-[12px] leading-4 text-ink-muted",
  /** A text field on the panel's warm fill. */
  input:
    "h-12 w-full min-w-0 rounded-[14px] border border-transparent bg-panel-field px-[14px] text-[16px] font-normal text-ink outline-none placeholder:text-ink-faint focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-ring)] lg:text-[14px]",
  ghost:
    "inline-flex h-11 items-center gap-2 rounded-[10px] px-[10px] text-[13px] font-medium text-ink-muted hover:bg-ghost-hover hover:text-ink md:h-9",
  iconButton:
    "flex size-11 flex-none items-center justify-center rounded-[10px] text-ink-muted hover:bg-ghost-hover hover:text-ink md:size-9",
};

/**
 * A small select inside a row (a column's type, where its cards go). It draws its own chevron,
 * with room kept for it: the browser's own arrow sits on top of the rounded edge. `className`
 * sizes and places it.
 */
export function RowSelect({ className = "", children, ...select }: ComponentProps<"select">) {
  return (
    <span className={`relative inline-flex ${className}`}>
      <select
        {...select}
        className="h-11 w-full min-w-0 appearance-none truncate rounded-[12px] bg-surface pr-7 pl-[10px] text-[16px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--color-line)] md:pointer-fine:h-9 md:text-[13px]"
      >
        {children}
      </select>
      <ChevronDown
        size={14}
        strokeWidth={2.4}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-[9px] -translate-y-1/2 text-ink-muted"
      />
    </span>
  );
}
