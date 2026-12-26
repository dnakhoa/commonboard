import { doiUrl, findDoi } from "@/lib/links/doi";

/** The longest card title the database keeps. */
export const MAX_TITLE = 200;

/** What another app shared, read from the address the share sheet opened. */
export type Shared = {
  /** The card title to start from: the shared title, else the text, else the link. */
  title: string;
  /** The DOI in what was shared, or null. */
  doi: string | null;
  /** The link to keep on the card: the DOI's doi.org link, else the shared web link, else null. */
  link: string | null;
  /** A title for a plain web link: the page's title when the sharing app sent one. */
  linkTitle: string;
};

type Query = Record<string, string | string[] | undefined>;

/**
 * Reads `title`, `text` and `url` as a share sheet sends them. Apps differ: some put the link in
 * `url`, some at the end of `text`, some send only `text`. The link is taken out of the text
 * before the text becomes a title.
 */
export function readShared(query: Query): Shared {
  const title = oneLine(first(query.title));
  const text = first(query.text);
  const url = first(query.url).trim();

  const doi = findDoi(url) ?? findDoi(text) ?? findDoi(title);
  const webLink = webLinkIn(url) ?? webLinkIn(text);
  const textWithoutLink = oneLine(webLink ? text.replace(webLink, " ").replace(/[,;:.\s]+$/u, "") : text);

  return {
    title: shorten(title || textWithoutLink || oneLine(url)),
    doi,
    link: doi ? doiUrl(doi) : webLink,
    linkTitle: webLink && !doi ? title : "",
  };
}

/** `text` cut to fit a card title, ending in an ellipsis when it was cut. */
export function shorten(text: string): string {
  return text.length <= MAX_TITLE ? text : `${text.slice(0, MAX_TITLE - 1).trimEnd()}…`;
}

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** The first http(s) link in `text`, without the punctuation that may follow it. */
function webLinkIn(text: string): string | null {
  for (const word of text.split(/\s+/)) {
    const link = trimEnd(word.replace(/^[(["'“<]+/, ""));
    if (/^https?:\/\/\S+$/i.test(link) && URL.canParse(link)) return link;
  }
  return null;
}

/** Drops sentence punctuation after a link; a closing bracket only when the link didn't open one. */
function trimEnd(link: string): string {
  let out = link;
  for (;;) {
    const last = out.at(-1);
    if (last && ".,;:!?'\"”>".includes(last)) out = out.slice(0, -1);
    else if (last === ")" && count(out, "(") < count(out, ")")) out = out.slice(0, -1);
    else if (last === "]" && count(out, "[") < count(out, "]")) out = out.slice(0, -1);
    else return out;
  }
}

function count(text: string, character: string): number {
  return text.split(character).length - 1;
}
