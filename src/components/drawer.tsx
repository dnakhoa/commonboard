"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Upload, X } from "lucide-react";
import { type DragEvent, type ReactNode, useRef, useState } from "react";

/** Files dragged onto a drawer: what it says while they are over it, and what takes them. */
export type DrawerDrop = { label: string; hint: string; onFiles: (files: File[]) => void };

/**
 * A panel that slides in from the right on a desktop and fills the screen on a phone. Esc, the
 * close button and a click outside close it; focus stays inside while it is open. Given `drop`,
 * it takes files dropped anywhere on it.
 */
export function Drawer({
  open,
  onOpenChange,
  label,
  width,
  head,
  drop,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What a screen reader announces the panel as. */
  label: string;
  /** Its width on a desktop, in pixels. */
  width: number;
  /** What the header shows beside the close button; the label as a heading when not given. */
  head?: ReactNode;
  drop?: DrawerDrop;
  children: ReactNode;
}) {
  const dropZone = useDropZone(drop);
  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-scrim transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 motion-reduce:transition-none max-md:hidden" />
        <Dialog.Popup
          aria-label={label}
          style={{ "--drawer-width": `${width}px` } as React.CSSProperties}
          className="fixed inset-0 z-40 flex flex-col bg-surface outline-none transition-transform duration-200 ease-out data-[ending-style]:translate-x-full data-[starting-style]:translate-x-full motion-reduce:transition-none md:left-auto md:w-[min(var(--drawer-width),100vw)] md:border-l md:border-line md:shadow-[-16px_0_40px_rgba(16,24,40,0.12)]"
          {...dropZone.handlers}
        >
          {drop && dropZone.over && <DropOverlay drop={drop} />}
          <div className="flex h-14 flex-none items-center gap-2 border-b border-line-soft pr-2 pl-4 md:h-16 md:pr-4 md:pl-6">
            {head ?? (
              <Dialog.Title className="m-0 min-w-0 flex-1 truncate text-[17px] font-bold tracking-[-0.01em]">
                {label}
              </Dialog.Title>
            )}
            <Dialog.Close
              aria-label="Close"
              className="flex size-11 flex-none items-center justify-center rounded-[10px] text-ink-muted hover:bg-ghost-hover hover:text-ink md:size-9"
            >
              <X size={18} strokeWidth={2.2} aria-hidden="true" />
            </Dialog.Close>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-[22px] overflow-y-auto px-4 pt-5 pb-7 md:px-6">{children}</div>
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
        <span className="text-[15px] leading-[22px] font-bold">{drop.label}</span>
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

/** Class names shared by the drawers' fields. */
export const FIELD = {
  label: "text-[13px] font-bold text-ink",
  hint: "text-[12px] leading-4 text-ink-muted",
  input:
    "h-11 w-full rounded-[10px] border border-field-line bg-surface px-3 text-[16px] text-ink outline-none focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-ring)] md:h-10 md:text-[14px]",
  select:
    "h-11 rounded-[10px] border border-field-line bg-surface px-2 text-[16px] font-semibold text-ink md:h-9 md:text-[13px]",
  chip: "inline-flex h-11 items-center gap-[6px] rounded-full border border-line bg-surface px-[10px] text-[13px] font-semibold whitespace-nowrap text-ink hover:bg-soft md:h-8",
  button:
    "inline-flex h-11 items-center gap-2 rounded-[10px] border border-line bg-surface px-3 text-[13px] font-semibold whitespace-nowrap text-ink hover:bg-soft md:h-9",
  ghost:
    "inline-flex h-11 items-center gap-2 rounded-[10px] px-[10px] text-[13px] font-semibold text-ink-muted hover:bg-ghost-hover hover:text-ink md:h-9",
  iconButton:
    "flex size-11 flex-none items-center justify-center rounded-[10px] text-ink-muted hover:bg-ghost-hover hover:text-ink md:size-9",
};
