import { AddButtonPlaceholder, ShareSheet } from "./sheet";

/**
 * Shown while the page reads the person's boards, and while a shared DOI is looked up: the sheet
 * with its fields' space kept, and the DOI being looked up named.
 */
export function ShareSkeleton({ lookingUp = false }: { lookingUp?: boolean }) {
  return (
    <ShareSheet add={<AddButtonPlaceholder />} busy>
      {lookingUp ? (
        <div className="flex flex-col gap-2">
          <div className="flex min-w-0 items-center gap-[10px] rounded-[10px] border border-line bg-surface p-3">
            <span
              aria-hidden="true"
              className="flex size-7 flex-none items-center justify-center rounded-lg bg-soft text-[11px] font-extrabold text-ink-muted"
            >
              DOI
            </span>
            <div className="h-[18px] flex-1 rounded bg-column" />
          </div>
          <p role="status" className="text-[12px] leading-4 text-ink-muted">
            Looking up the DOI…
          </p>
        </div>
      ) : (
        <span className="sr-only">Loading…</span>
      )}
      <div className="flex flex-col gap-2">
        <div className="h-[18px] w-20 rounded bg-column" />
        <div className="h-[100px] rounded-[10px] bg-column" />
      </div>
      <div className="flex flex-col">
        <div className="h-12 border-b border-line-soft" />
        <div className="h-12 border-b border-line-soft" />
      </div>
      <div className="flex flex-col gap-2">
        <div className="h-[18px] w-12 rounded bg-column" />
        <div className="h-[84px] rounded-[10px] bg-column" />
      </div>
    </ShareSheet>
  );
}
