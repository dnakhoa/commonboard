"use server";

import { doiUrl, findDoi } from "@/lib/links/doi";
import { createRequestDb } from "@/lib/supabase/server";
import { lookUpDoi } from "@/server/doi";

export type FoundLink = { url: string; title: string };

/**
 * What a pasted link or DOI should be kept as. A DOI becomes its doi.org link titled with a
 * citation from Crossref (no title when the lookup fails); a web link is kept as it is, untitled.
 * Null when `text` is neither.
 */
export async function lookUpLink(text: string): Promise<FoundLink | null> {
  const db = await createRequestDb();
  const { data } = await db.auth.getClaims();
  if (!data?.claims) throw new Error("Sign in to add a link.");

  const doi = findDoi(text);
  if (doi) {
    const found = await lookUpDoi(doi);
    return { url: doiUrl(doi), title: found?.title ?? "" };
  }

  const typed = text.trim();
  if (/^https?:\/\/\S+$/i.test(typed) && URL.canParse(typed)) return { url: typed, title: "" };
  return null;
}
