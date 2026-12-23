// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WeekPath } from "./week-path";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const done = (id: string, title: string, board: string) => ({ id, title, board: { name: board } });
const WEEK = [
  { day: "2026-12-14", name: "Monday", cards: [done("a", "Book the storage unit", "Office move"), done("b", "Send the expenses", "People")] },
  { day: "2026-12-16", name: "Wednesday", cards: [done("c", "Check the fire exits", "Office move")] },
  { day: "2026-12-18", name: "Friday", cards: [done("d", "Sign off the floor plan", "Office move")] },
];
/** Long enough for the crane to walk the whole of it. */
const A_WALK = 10_000;

let root: Root;
let page: HTMLDivElement;
let still: boolean;
let scroll: (onScreen: boolean) => void;

const open = () => act(async () => root.render(<WeekPath days={WEEK} />));
/** Time passing a tenth of a second at a time: each stride is set going by the one before it. */
async function pass(ms: number) {
  for (let left = ms; left >= 0; left -= 100) await act(() => vi.advanceTimersByTimeAsync(Math.min(left, 100)));
}
/** The day the crane is at: along the path, and beside the days, which always agree. */
function crane() {
  const across = WEEK[Number(page.querySelector<HTMLElement>(".wp-measure")!.style.getPropertyValue("--at"))].name;
  const down = page.querySelector(".wp-landed")!.closest("li")!.querySelector("button")!.textContent;
  expect(down).toBe(across);
  return across;
}
const press = (name: string) =>
  act(async () => page.querySelector<HTMLButtonElement>(`button[aria-label="Walk to ${name}"]`)!.click());

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  still = false;
  vi.spyOn(window, "matchMedia").mockImplementation(() => ({ matches: still }) as MediaQueryList);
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

describe("WeekPath", () => {
  it("lists every card under its day, with its board, and counts nothing", async () => {
    await open();
    const days = [...page.querySelectorAll(".wp-day")].map((day) => [
      day.querySelector("button")!.textContent,
      ...[...day.querySelectorAll("ul > li")].map((card) => card.textContent),
    ]);
    expect(days).toEqual([
      ["Monday", "Book the storage unit Office move", "Send the expenses People"],
      ["Wednesday", "Check the fire exits Office move"],
      ["Friday", "Sign off the floor plan Office move"],
    ]);
    expect(page.textContent).not.toMatch(/\d/);
  });

  it("walks from the first day to the last, a day at a time, and stops there", async () => {
    await open();
    expect(crane()).toBe("Monday");
    await pass(2000);
    expect(crane()).toBe("Wednesday");
    await pass(A_WALK);
    expect(crane()).toBe("Friday");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("walks a week's path once: back on Home, the crane is already there", async () => {
    await open();
    await pass(A_WALK);
    await act(async () => root.render(null));
    await open();
    expect(crane()).toBe("Friday");
  });

  it("goes to a day that is pressed", async () => {
    await open();
    await pass(A_WALK);
    await press("Monday");
    await pass(A_WALK);
    expect(crane()).toBe("Monday");
  });

  it("turns round at once when another day is pressed on the way", async () => {
    await open();
    await pass(1500);
    expect(crane()).toBe("Wednesday");
    await press("Monday");
    await pass(0);
    expect(crane()).toBe("Monday");
  });

  it("waits to set out until it can be seen", async () => {
    await open();
    await act(async () => scroll(false));
    await pass(A_WALK);
    expect(crane()).toBe("Monday");
    expect(vi.getTimerCount()).toBe(0);
    await act(async () => scroll(true));
    await pass(A_WALK);
    expect(crane()).toBe("Friday");
  });

  it("with reduced motion is simply where it is going", async () => {
    still = true;
    await open();
    expect(crane()).toBe("Friday");
    await press("Wednesday");
    expect(crane()).toBe("Wednesday");
    expect(vi.getTimerCount()).toBe(0);
  });
});
