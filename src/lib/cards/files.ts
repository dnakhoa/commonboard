// Files on a card: the limits, and how a file is described on the card. The database and the
// storage bucket hold the same limits (20261212000000_card_files.sql); these are what a person
// reads before anything is sent.

/** The private storage bucket a card's files are kept in. */
export const CARD_FILES_BUCKET = "card-files";

/** 25 MB, the bucket's own limit. */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

export const MAX_FILES_PER_CARD = 20;

export const TOO_MANY_FILES = `A card can have up to ${MAX_FILES_PER_CARD} files.`;

/** "512 B", "84 KB", "1.8 MB", "212 MB". */
export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = Math.round(bytes / 1024);
  if (kb < 1000) return `${kb} KB`;
  const mb = bytes / (1024 * 1024);
  return mb < 9.95 ? `${mb.toFixed(1)} MB` : `${Math.round(mb)} MB`;
}

/** Why a file can't go on a card because of its size, or null when it can. */
export function tooBigReason(name: string, bytes: number): string | null {
  if (bytes <= MAX_FILE_BYTES) return null;
  return `${name} is ${fileSize(bytes)}. A file can be up to ${fileSize(MAX_FILE_BYTES)}.`;
}

const SHORT_EXTENSIONS: Readonly<Record<string, string>> = {
  docx: "DOC",
  xlsx: "XLS",
  pptx: "PPT",
  jpeg: "JPG",
  tiff: "TIF",
  heic: "HEI",
  webp: "WEB",
  html: "HTM",
  json: "JSN",
  epub: "EPB",
};

/**
 * Up to three letters for a file's badge, from its extension: "PDF", "DOC" for a .docx. Empty
 * when the name has no extension worth showing.
 */
export function fileBadge(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return "";
  const extension = name.slice(dot + 1).toLowerCase();
  if (!/^[a-z0-9]{1,8}$/.test(extension)) return "";
  return (SHORT_EXTENSIONS[extension] ?? extension.slice(0, 3)).toUpperCase();
}

/**
 * True for the kinds a browser shows well in a tab of its own: pictures, PDFs, plain text, sound
 * and video. Anything else downloads under its own name.
 */
export function opensInBrowser(contentType: string): boolean {
  const type = contentType.split(";")[0].trim().toLowerCase();
  if (type === "image/svg+xml") return false;
  return (
    type === "application/pdf" ||
    type === "text/plain" ||
    type.startsWith("image/") ||
    type.startsWith("audio/") ||
    type.startsWith("video/")
  );
}

/** "Today", or the day the file was added in `timeZone`: "8 Dec", or "8 Dec 2025" in another year. */
export function fileAddedOn(instant: string, now: Date, timeZone: string): string {
  const day = (date: Date) =>
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  const added = new Date(instant);
  if (day(added) === day(now)) return "Today";
  const sameYear = day(added).slice(0, 4) === day(now).slice(0, 4);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
    timeZone,
  }).format(added);
}
