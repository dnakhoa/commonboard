import { describe, expect, it } from "vitest";
import { MAX_FILE_BYTES, fileAddedOn, fileBadge, fileSize, opensInBrowser, tooBigReason } from "./files";

describe("a file on a card, described", () => {
  it("gives its size in the unit a person reads", () => {
    expect(fileSize(512)).toBe("512 B");
    expect(fileSize(84 * 1024)).toBe("84 KB");
    expect(fileSize(1.8 * 1024 * 1024)).toBe("1.8 MB");
    expect(fileSize(212 * 1024 * 1024)).toBe("212 MB");
    expect(fileSize(MAX_FILE_BYTES)).toBe("25 MB");
  });

  it("refuses a file over 25 MB in one sentence, and takes one at the limit", () => {
    expect(tooBigReason("dataset-full.zip", 212 * 1024 * 1024)).toBe(
      "dataset-full.zip is 212 MB. A file can be up to 25 MB.",
    );
    expect(tooBigReason("paper.pdf", MAX_FILE_BYTES)).toBeNull();
  });

  it("badges a file with up to three letters of its extension", () => {
    expect(fileBadge("Ahadi-2023.pdf")).toBe("PDF");
    expect(fileBadge("reading-notes.docx")).toBe("DOC");
    expect(fileBadge("photo.JPEG")).toBe("JPG");
    expect(fileBadge("results.parquet")).toBe("PAR");
    expect(fileBadge("Makefile")).toBe("");
    expect(fileBadge(".env")).toBe("");
    expect(fileBadge("notes.")).toBe("");
  });

  it("opens pictures, PDFs, text, sound and video in the browser, and downloads the rest", () => {
    expect(opensInBrowser("application/pdf")).toBe(true);
    expect(opensInBrowser("image/png")).toBe(true);
    expect(opensInBrowser("text/plain; charset=utf-8")).toBe(true);
    expect(opensInBrowser("video/mp4")).toBe(true);
    expect(opensInBrowser("image/svg+xml")).toBe(false);
    expect(opensInBrowser("text/html")).toBe(false);
    expect(opensInBrowser("application/zip")).toBe(false);
    expect(opensInBrowser("")).toBe(false);
  });

  it("says when it was added, in the board's time zone", () => {
    const now = new Date("2026-12-09T10:00:00Z");
    expect(fileAddedOn("2026-12-09T01:00:00Z", now, "Australia/Sydney")).toBe("Today");
    expect(fileAddedOn("2026-12-08T09:00:00Z", now, "Australia/Sydney")).toBe("8 Dec");
    // 23:30 on the 8th in UTC is already the 9th in Sydney.
    expect(fileAddedOn("2026-12-08T23:30:00Z", now, "Australia/Sydney")).toBe("Today");
    expect(fileAddedOn("2025-12-08T09:00:00Z", now, "Australia/Sydney")).toBe("8 Dec 2025");
  });
});
