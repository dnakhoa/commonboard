"use client";

import { Dialog } from "@base-ui/react/dialog";
import type { ReactNode, RefObject } from "react";

/**
 * A sheet that rises from the bottom of the screen, over a dimmed page: the phone's way to show
 * a small form without leaving the page. Esc, a tap outside and the grab bar close it; focus
 * stays inside while it is open, and goes to `initialFocus` when given.
 */
export function BottomSheet({
  open,
  onOpenChange,
  title,
  initialFocus,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The sheet's heading, which a screen reader announces it as. */
  title: string;
  initialFocus?: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-scrim backdrop-blur-[3px] transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup
          initialFocus={initialFocus}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-window bg-surface px-[18px] pt-[10px] pb-[calc(24px+env(safe-area-inset-bottom))] text-ink shadow-[0_-20px_60px_rgb(20_10_60/0.25)] outline-none transition-transform duration-200 ease-out data-[ending-style]:translate-y-full data-[starting-style]:translate-y-full motion-reduce:transition-none"
        >
          <Dialog.Close aria-label="Close" className="mx-auto -mt-[6px] flex h-11 w-20 flex-none items-center justify-center">
            <span aria-hidden="true" className="h-[5px] w-10 rounded-full bg-field-line" />
          </Dialog.Close>
          <Dialog.Title className="m-0 mb-3 text-[22px] leading-[26px] font-bold tracking-[-0.025em]">{title}</Dialog.Title>
          <div className="min-h-0 overflow-y-auto">{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
