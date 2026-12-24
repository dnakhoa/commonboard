"use client";

/** The page's own part of the shell. Only the layout has it, so there is one. */
export const MAIN_ID = "page";

/** The first thing Tab reaches: past the sidebar, to the page. Seen only while it has the focus. */
export function SkipLink() {
  return (
    <a
      href={`#${MAIN_ID}`}
      onClick={(event) => {
        // Focus moves by hand, so the address stays the page's own.
        event.preventDefault();
        const main = document.getElementById(MAIN_ID);
        if (!main) return;
        // Only for now: a press on an empty part of the page leaves the focus on the body, where
        // the keys of a page (Space in the focus room) look for it.
        main.tabIndex = -1;
        main.addEventListener("blur", () => main.removeAttribute("tabindex"), { once: true });
        main.focus({ preventScroll: true });
        main.scrollIntoView({ block: "start" });
      }}
      className="sr-only rounded-[14px] bg-surface px-5 text-[14px] font-semibold text-ink shadow-[0_12px_32px_rgba(16,24,40,0.24)] focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:flex focus:h-11 focus:items-center focus:px-5 print:hidden"
    >
      Skip to the page
    </a>
  );
}
