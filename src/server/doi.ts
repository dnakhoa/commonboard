// DOI lookup: asks Crossref, which holds the record of most DOIs, for a work's authors, year and
// title. Server-only. Sends nothing about the person; a slow or missing answer is just no answer.

import { citationTitle, type CrossrefWork } from "@/lib/links/doi";

const CROSSREF_WORKS = "https://api.crossref.org/works/";
const WAIT_MS = 4000;

/**
 * A citation title for `doi` ("Smith et al. 2021: The title"), or null when Crossref doesn't know
 * the DOI, takes longer than four seconds, or can't be reached.
 */
export async function lookUpDoi(doi: string): Promise<{ title: string } | null> {
  try {
    const response = await fetch(CROSSREF_WORKS + encodeURIComponent(doi), {
      headers: { Accept: "application/json", "User-Agent": "CommonBoard/0.1" },
      signal: AbortSignal.timeout(WAIT_MS),
    });
    if (!response.ok) return null;

    const body: unknown = await response.json();
    const work = typeof body === "object" && body !== null && "message" in body ? body.message : null;
    if (typeof work !== "object" || work === null) return null;

    const title = citationTitle(work as CrossrefWork);
    return title ? { title } : null;
  } catch {
    return null;
  }
}
