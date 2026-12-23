// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Garden, gardenAt } from "@/lib/home/garden-life";
import { moonFace } from "@/lib/home/moon";
import { LivingGarden } from "./living-garden";
import { RAKED_MS } from "./raked-sand";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const ZONE = "Pacific/Auckland";
const QUARTER = 15 * 60_000;
/** Midnight in Auckland on a summer's day, an autumn's and a winter's. */
const SUMMER = Date.parse("2027-01-10T11:00:00Z");
const WINTER = Date.parse("2027-07-10T12:00:00Z");

let root: Root;
let page: HTMLDivElement;
let seen: DocumentVisibilityState;
let scroll: (onScreen: boolean) => void;

/** The first quarter hour from `start` whose garden, and the next one's, are as asked. */
function find(start: number, now: (garden: Garden) => boolean, next: (garden: Garden) => boolean = () => true) {
  for (let at = start; at < start + 60 * 96 * QUARTER; at += QUARTER) {
    if (now(gardenAt(new Date(at), ZONE)) && next(gardenAt(new Date(at + QUARTER), ZONE))) return at;
  }
  throw new Error("No such quarter hour.");
}

async function open(at: number) {
  vi.setSystemTime(at);
  await act(async () => root.render(<LivingGarden served={at} timeZone={ZONE} />));
}
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const has = (selector: string) => page.querySelector(selector) !== null;
const tree = () => page.querySelector('img[src*="/tree-"]')?.getAttribute("src");
/** The browser saying a fade out is over. */
const fadeOut = () =>
  act(async () => {
    for (const going of page.querySelectorAll(".lg-going")) going.dispatchEvent(new Event("animationend", { bubbles: true }));
  });

beforeEach(() => {
  vi.useFakeTimers();
  seen = "visible";
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => seen);
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(report: (entries: { isIntersecting: boolean }[]) => void) {
        scroll = (onScreen) => report([{ isIntersecting: onScreen }]);
      }
      observe() {}
      disconnect() {}
    },
  );
  page = document.createElement("div");
  root = createRoot(page);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("LivingGarden", () => {
  it("grows the season's tree", async () => {
    await open(SUMMER);
    expect(tree()).toContain("/tree-summer.svg");
    await open(WINTER);
    expect(tree()).toContain("/tree-winter.svg");
  });

  it("lets a visitor come, stay for its quarter hour and leave, with nobody touching anything", async () => {
    await open(find(SUMMER, ({ visitor }) => visitor === null, ({ visitor }) => visitor === "heron"));
    expect(has(".lg-heron")).toBe(false);
    await pass(QUARTER);
    expect(has(".lg-heron")).toBe(true);

    await open(find(SUMMER, ({ visitor }) => visitor === "heron", ({ visitor }) => visitor === null));
    expect(has(".lg-heron")).toBe(true);
    await pass(QUARTER);
    // It fades out where it stands, then it is gone.
    expect(has(".lg-going .lg-heron")).toBe(true);
    await fadeOut();
    expect(has(".lg-heron")).toBe(false);
  });

  it("lets a shower pass", async () => {
    await open(find(SUMMER, ({ falling }) => falling === "rain"));
    expect(has(".lg-rain")).toBe(true);
    expect(has(".lg-grey")).toBe(true);
    await pass(QUARTER);
    await fadeOut();
    expect(has(".lg-rain")).toBe(false);
    expect(has(".lg-grey")).toBe(false);
  });

  it("has frost on the ground on a frosty morning only", async () => {
    await open(find(WINTER, ({ frost }) => frost));
    expect(has('img[src$="/frost.svg"]')).toBe(true);
    await open(SUMMER);
    await fadeOut();
    expect(has('img[src$="/frost.svg"]')).toBe(false);
  });

  it("has a white heron cross the first sun of the year, and no other", async () => {
    await open(Date.parse("2026-12-31T20:00:00Z")); // nine in the morning on 1 January
    expect(has(".lg-first-day .lg-kotuku")).toBe(true);
    await open(Date.parse("2027-01-01T20:00:00Z"));
    expect(has(".lg-kotuku")).toBe(false);
    expect(has(".lg-first-day")).toBe(false);
  });

  it("hangs tonight's moon, turned the way it is seen from there", async () => {
    const moon = () => page.querySelector(".zs-moon");
    await open(Date.parse("2026-12-24T09:00:00Z"));
    expect(moon()?.getAttribute("src")).toContain("/moon-full.svg");
    // A half moon that is growing: lit on the left in Auckland, on the right in London.
    const growing = Date.parse("2026-12-16T09:00:00Z");
    expect(moonFace(gardenAt(new Date(growing), ZONE).moon)).toBe("half");
    await open(growing);
    expect(moon()?.classList.contains("lg-turned")).toBe(false);
    await act(async () => root.render(<LivingGarden served={growing} timeZone="Europe/London" />));
    expect(moon()?.classList.contains("lg-turned")).toBe(true);
    // And none at all when it is new.
    await open(Date.parse("2026-12-09T01:00:00Z"));
    expect(moon()).toBeNull();
  });

  it("stands something in the garden on its few days", async () => {
    await open(Date.parse("2026-12-24T00:00:00Z"));
    expect(has('img[src$="/pohutukawa-small.svg"]')).toBe(true);
    await open(Date.parse("2027-01-04T00:00:00Z"));
    expect(has('img[src*="pohutukawa-small"]')).toBe(false);
  });

  it("rakes a ripple in the sand where it is clicked, which goes by itself", async () => {
    await open(SUMMER);
    const sand = page.querySelector<HTMLElement>(".lg-sand")!;
    // The stage at three screen pixels per art pixel.
    vi.spyOn(sand, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1440, 69));
    const click = (clientX: number, clientY: number) =>
      act(async () => sand.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX, clientY })));
    const ripples = () => page.querySelectorAll(".lg-raked > svg");

    await click(900, 30);
    expect(ripples()).toHaveLength(1);
    // Its middle, thirteen art pixels in from its left edge, is on art pixel 300.
    expect((ripples()[0] as unknown as HTMLElement).style.left).toContain("287");
    for (let n = 0; n < 9; n++) await click(600 + n * 30, 30);
    expect(ripples().length).toBeLessThanOrEqual(5);
    await pass(RAKED_MS);
    expect(ripples()).toHaveLength(0);
  });

  it("rests while the tab is hidden: nothing moves and no timer runs", async () => {
    await open(SUMMER);
    expect(has("[data-resting]")).toBe(false);
    expect(vi.getTimerCount()).toBe(1);
    await act(async () => {
      seen = "hidden";
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(has("[data-resting]")).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rests while it is scrolled off the screen, and catches up with the clock on the way back", async () => {
    await open(find(SUMMER, ({ visitor }) => visitor === null, ({ visitor }) => visitor === "heron"));
    await act(async () => scroll(false));
    expect(has("[data-resting]")).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    await pass(QUARTER + 60_000);
    expect(has(".lg-heron")).toBe(false);
    await act(async () => scroll(true));
    await pass(0);
    expect(has("[data-resting]")).toBe(false);
    expect(has(".lg-heron")).toBe(true);
  });

  it("is only decoration: hidden from screen readers", async () => {
    await open(SUMMER);
    expect(page.querySelector(".zs")?.getAttribute("aria-hidden")).toBe("true");
    expect(page.textContent).toBe("");
  });
});
