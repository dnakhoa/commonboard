"use client";

import { startTransition, useState } from "react";
import { FIELD } from "@/components/drawer";
import { NO_ANSWER } from "@/lib/answered";
import type { CardLink } from "@/server/cards";
import { addCardLinkAction, removeCardLinkAction } from "../../card-actions";
import { lookUpLink } from "../../link-actions";
import type { SaveCard } from "./use-card-details";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";

/** The web pages and papers a card points to, each with the title its page gave. */
export function CardLinks({
  links,
  cardId,
  save,
}: {
  links: CardLink[];
  cardId: string;
  save: SaveCard;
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
      const found = await lookUpLink(text).catch(() => "unanswered" as const);
      setLooking(false);
      if (found === "unanswered") {
        setProblem(NO_ANSWER);
        return;
      }
      if (!found) {
        setProblem("That doesn't look like a web link or a DOI.");
        return;
      }
      setDraft("");
      const link = { id: `new-${crypto.randomUUID()}`, url: found.url, title: found.title };
      void save(() => addCardLinkAction(cardId, link.url, link.title), {
        details: (now) => ({ ...now, links: [...now.links, link] }),
      });
    });
  }

  return (
    <section data-print={links.length === 0 ? "none" : undefined} className="flex flex-col gap-2">
      <h3 className={`m-0 ${FIELD.label}`}>Links</h3>
      {links.map((link) => {
        const host = hostOf(link.url);
        return (
          <div key={link.id} className="flex items-center gap-[10px] rounded-[14px] bg-panel-field py-2 pr-1 pl-[10px]">
            <span aria-hidden="true" className="flex size-8 flex-none items-center justify-center rounded-[10px] bg-surface text-[11px] font-semibold text-ink-muted uppercase">
              {host === "doi.org" ? "DOI" : host.slice(0, 2)}
            </span>
            <a href={link.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 hover:underline">
              <span className="block truncate text-[13px] leading-[18px] font-medium text-ink">{link.title || link.url}</span>
              <span className="block truncate text-[12px] leading-4 text-ink-muted">{host}</span>
            </a>
            <button
              type="button"
              aria-label={`Remove ${link.title || host}`}
              disabled={link.id.startsWith("new-")}
              onClick={() =>
                void save(() => removeCardLinkAction(link.id), {
                  details: (now) => ({ ...now, links: now.links.filter((each) => each.id !== link.id) }),
                })
              }
              className={FIELD.iconButton}
            >
              <PixelIcon name="x" scale={1} />
            </button>
          </div>
        );
      })}
      {looking && <span className={FIELD.hint}>Looking it up…</span>}
      {problem && (
        <span role="alert" className="text-[12px] leading-4 font-medium text-danger">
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
        <button
          type="submit"
          className="inline-flex h-12 flex-none items-center rounded-[14px] bg-surface px-4 text-[14px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-soft"
        >
          Add
        </button>
      </form>
    </section>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
