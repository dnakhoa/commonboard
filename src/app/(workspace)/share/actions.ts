"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { cardPath } from "@/lib/boards/board-link";
import { createRequestDb } from "@/lib/supabase/server";
import { addCardLink, createCard, setCardNotes } from "@/server/cards";
import { captureInboxCard } from "@/server/inbox";
import { isRefusal } from "@/lib/supabase/refusal";

export type SharedCard = {
  columnId: string;
  title: string;
  note: string;
  /** The web link or DOI link to keep on the card, or "" for none. */
  link: string;
  linkTitle: string;
};

export type ShareResult = {
  reason: string | null;
  /** When the card was added but its note or link wasn't, the card's address, to open it from. */
  cardHref: string | null;
};

/**
 * Adds what was shared as a card at the foot of `columnId`, with its note and link, then opens
 * the card on its board. A refusal comes back as words. If the card goes in but its note or link
 * doesn't, the words say so and come with the card's address, so pressing Add again can't make a
 * second card.
 */
export async function addSharedCardAction(shared: SharedCard): Promise<ShareResult> {
  // A title is one line, however the text that was shared broke.
  const title = shared.title.replace(/\s+/g, " ").trim();
  if (!title) return { reason: "Give the card a title.", cardHref: null };

  const db = await createRequestDb();
  if (shared.columnId === "inbox") {
    try {
      await captureInboxCard(
        db,
        { title, pickFor: null, due: null, repeats: null, someday: false, boardId: null },
        { note: shared.note, link: shared.link, linkTitle: shared.linkTitle },
      );
    } catch (error) {
      if (isRefusal(error)) return { reason: error.message, cardHref: null };
      console.error("Adding a shared card to Inbox failed", error);
      return { reason: "Couldn't add the card to Inbox. Try again.", cardHref: null };
    }
    refresh();
    redirect("/inbox");
  }
  const { data: column, error: columnError } = await db
    .from("board_columns")
    .select("boards!inner(code, name)")
    .eq("id", shared.columnId)
    .maybeSingle();
  if (columnError) {
    console.error("Reading the column to add a shared card to failed", columnError);
    return { reason: "Couldn't add the card. Try again.", cardHref: null };
  }
  if (!column) return { reason: "That column isn't there any more. Pick another.", cardHref: null };

  let cardId: string;
  try {
    cardId = (await createCard(db, shared.columnId, title)).id;
  } catch (error) {
    if (isRefusal(error)) return { reason: error.message, cardHref: null };
    console.error("Adding a shared card failed", error);
    return { reason: "Couldn't add the card. Try again.", cardHref: null };
  }

  const cardHref = cardPath(column.boards, cardId);
  const note = shared.note.trim();
  const link = shared.link.trim();
  // A failed note stops before the link, so both are missing then.
  let missing = note && link ? "its note or link" : note ? "its note" : "its link";
  try {
    if (note) await setCardNotes(db, cardId, note);
    missing = "its link";
    if (link) await addCardLink(db, cardId, link, shared.linkTitle);
  } catch (error) {
    refresh();
    if (isRefusal(error)) return { reason: `The card was added, but not ${missing}. ${error.message}`, cardHref };
    console.error("Adding a shared card's note or link failed", error);
    return { reason: `The card was added, but not ${missing}. Open the card to try again there.`, cardHref };
  }

  refresh(); // the sidebar counts the new card
  redirect(cardHref);
}
