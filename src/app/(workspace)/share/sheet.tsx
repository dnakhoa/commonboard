import Link from "next/link";
import type { ReactNode } from "react";

// The frame of the "Add to CommonBoard" page: a sheet with Cancel, the heading and Add across its
// top, as a phone's share sheet shows it. On a wide screen it sits as a panel in the page.

export const FORM_ID = "share-form";

export function ShareSheet({ add, children, busy = false }: { add: ReactNode; children: ReactNode; busy?: boolean }) {
  return (
    <div className="flex w-full min-w-0 justify-center md:px-12 md:pt-10">
      <section
        aria-labelledby="share-heading"
        aria-busy={busy || undefined}
        className="flex w-full max-w-[560px] min-w-0 flex-col bg-surface md:rounded-2xl md:border md:border-line"
      >
        <div className="flex h-14 flex-none items-center gap-1 border-b border-line-soft px-[6px]">
          <Link
            href="/"
            className="flex h-11 w-20 flex-none items-center rounded-[10px] px-3 text-[15px] font-semibold text-accent-ink hover:bg-ghost-hover"
          >
            Cancel
          </Link>
          <h1 id="share-heading" className="min-w-0 flex-1 truncate text-center text-[16px] font-bold">
            Add to CommonBoard
          </h1>
          <div className="flex w-20 flex-none justify-end">{add}</div>
        </div>
        <div className="flex min-w-0 flex-col gap-5 px-4 pt-4 pb-7">{children}</div>
      </section>
    </div>
  );
}

/** The Add button, for a sheet whose form is still loading or has nothing to add to. */
export function AddButtonPlaceholder() {
  return (
    <button
      type="button"
      disabled
      className="h-11 rounded-[10px] px-3 text-[15px] font-extrabold text-accent-ink opacity-50"
    >
      Add
    </button>
  );
}

/** What was shared, as the card will keep it: a DOI or a site's first letter, its title and address. */
export function LinkPreview({ badge, title, address }: { badge: string; title: string; address: string }) {
  return (
    <div className="flex min-w-0 items-center gap-[10px] rounded-[10px] border border-line bg-surface p-3">
      <span
        aria-hidden="true"
        className="flex size-7 flex-none items-center justify-center rounded-lg bg-soft text-[11px] font-extrabold text-ink-muted"
      >
        {badge}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] leading-[18px] font-semibold [overflow-wrap:anywhere] text-ink">{title}</div>
        <div className="truncate text-[12px] leading-4 text-ink-muted">{address}</div>
      </div>
    </div>
  );
}

/** A link's address without its scheme, as people read it: "doi.org/10.1145/…", "example.com/post". */
export function readableAddress(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

/** A link's site, without "www.": "doi.org", "example.com". */
export function siteOf(url: string): string {
  return URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, "") : "";
}

/** The first letter of a link's site, for its badge; "DOI" for a DOI. */
export function linkBadge(url: string, isDoi: boolean): string {
  if (isDoi) return "DOI";
  return (siteOf(url).charAt(0) || "↗").toUpperCase();
}
