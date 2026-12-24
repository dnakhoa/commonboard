// @vitest-environment happy-dom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PageAnnouncer } from "./page-announcer";

const at = vi.hoisted(() => ({ pathname: "/b/office" }));
vi.mock("next/navigation", () => ({ usePathname: () => at.pathname }));

let root: Root;
const place = document.createElement("div");
const said = () => place.querySelector("[aria-live]")?.textContent;

async function goTo(pathname: string) {
  at.pathname = pathname;
  await act(async () => root.render(<PageAnnouncer />));
}

beforeEach(async () => {
  vi.useFakeTimers();
  document.title = "Office move · CommonBoard";
  root = createRoot(place);
  await goTo("/b/office");
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
});

describe("PageAnnouncer", () => {
  it("leaves the first page to the screen reader", async () => {
    await act(async () => vi.advanceTimersByTime(5000));
    expect(said()).toBe("");
  });

  it("waits for the new page's title, and says nothing of the one being left", async () => {
    document.title = "";
    await goTo("/calendar");
    expect(said()).toBe("");

    await act(async () => {
      document.title = "Calendar · CommonBoard";
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(said()).toBe("Calendar · CommonBoard");
  });

  it("still speaks when the next board has the same name", async () => {
    await goTo("/b/office-2");
    expect(said()).toBe("");
    await act(async () => vi.advanceTimersByTime(1500));
    expect(said()).toBe("Office move · CommonBoard");
  });
});
