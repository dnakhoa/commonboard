// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Garden, gardenAt } from "@/lib/home/garden-life";
import { LivingGarden } from "./living-garden";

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
