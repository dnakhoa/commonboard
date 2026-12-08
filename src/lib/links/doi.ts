// DOIs: find one in pasted or shared text, turn it into a link, and write a short citation for a
// card's title from the work's record at Crossref. Pure; the lookup itself is in src/server/doi.ts.

/** A DOI: "10.", a registrant number, a slash, then the item's own part. */
const DOI = /^10\.\d{4,9}\/\S+$/;
/** A doi.org link, with or without its scheme: https://doi.org/…, http://dx.doi.org/…, doi.org/… */
const DOI_LINK = /^(?:https?:\/\/)?(?:dx\.|www\.)?doi\.org\/(\S+)$/i;
/** Any other web link. A DOI-like piece inside one is part of that site's path, not a DOI. */
const WEB_LINK = /^https?:\/\//i;
/** Punctuation that ends a sentence or wraps a DOI, never the last character of one. */
const TRAILING = new Set([".", ",", ";", ":", "!", "?", "'", '"', "’", "”", ">"]);
const CLOSERS: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
const LEADING = /^[(["'‘“<{]+/;
/** Characters a link can't carry as they are. */
const UNSAFE_IN_LINK = /[%"#?<>\\^`{|}\s]/g;

/**
 * The first DOI in `text`, or null when it holds none. Finds a bare DOI ("10.1145/3292500"),
 * one after "doi:", and one in a doi.org or dx.doi.org link; drops punctuation that follows it.
 */
export function findDoi(text: string): string | null {
  for (const word of text.split(/\s+/)) {
    const token = word.replace(LEADING, "");
    if (!token) continue;

    const link = DOI_LINK.exec(token);
    if (link) {
      const doi = cleanDoi(decodePath(link[1]));
      if (doi) return doi;
      continue;
    }
    if (WEB_LINK.test(token)) continue;

    const doi = cleanDoi(token.replace(/^doi:/i, ""));
    if (doi) return doi;
  }
  return null;
}

/** The link that opens a DOI. Characters a link can't carry as they are get percent-encoded. */
export function doiUrl(doi: string): string {
  return "https://doi.org/" + doi.replace(UNSAFE_IN_LINK, (character) => encodeURIComponent(character));
}

/** The parts of a Crossref work record a citation title is written from. */
export type CrossrefWork = {
  title?: string[];
  author?: { family?: string; given?: string; name?: string }[];
  issued?: CrossrefDate;
  published?: CrossrefDate;
  "published-print"?: CrossrefDate;
  "published-online"?: CrossrefDate;
};

type CrossrefDate = { "date-parts"?: (number | null)[][] };

/**
 * A short citation for a card's title: "Smith et al. 2021: The title" ("Smith 2021: …" for one
 * author, "Smith and Jones 2021: …" for two). Without a year it reads "Smith et al.: The title";
 * without authors it is just the title. Empty when the record has nothing to cite.
 */
export function citationTitle(work: CrossrefWork): string {
  const title = plainText(work.title?.[0] ?? "");
  const authors = (work.author ?? [])
    .map((author) => plainText(author.family || author.name || ""))
    .filter(Boolean);
  const year = yearOf(work);

  if (authors.length === 0) return title;

  const who =
    authors.length === 1 ? authors[0] : authors.length === 2 ? `${authors[0]} and ${authors[1]}` : `${authors[0]} et al.`;
  const source = year ? `${who} ${year}` : who;
  return title ? `${source}: ${title}` : source;
}

/** A DOI with the punctuation after it dropped, or null when what's left isn't a DOI. */
function cleanDoi(candidate: string): string | null {
  let doi = candidate;
  for (;;) {
    const last = doi.at(-1);
    if (last === undefined) break;
    if (TRAILING.has(last)) {
      doi = doi.slice(0, -1);
      continue;
    }
    // A closing bracket belongs to the DOI only when the DOI opened one: 10.1016/S0140-6736(20)30183-5.
    const opener = CLOSERS[last];
    if (opener && count(doi, opener) < count(doi, last)) {
      doi = doi.slice(0, -1);
      continue;
    }
    break;
  }
  return DOI.test(doi) ? doi : null;
}

function count(text: string, character: string): number {
  return text.split(character).length - 1;
}

/** A link's path with its percent-encoding undone, as far as it can be. */
function decodePath(path: string): string {
  const withoutQuery = path.replace(/[?#].*$/, "");
  try {
    return decodeURIComponent(withoutQuery);
  } catch {
    return withoutQuery;
  }
}

function yearOf(work: CrossrefWork): number | null {
  for (const date of [work.issued, work.published, work["published-print"], work["published-online"]]) {
    const year = date?.["date-parts"]?.[0]?.[0];
    if (typeof year === "number" && Number.isInteger(year) && year > 0) return year;
  }
  return null;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Crossref titles can carry markup (<i>, <sub>) and entities; a card title wants plain words. */
function plainText(text: string): string {
  return text
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
      if (name[0] === "#") {
        const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
      }
      return ENTITIES[name.toLowerCase()] ?? whole;
    })
    .replace(/\s+/g, " ")
    .trim();
}
