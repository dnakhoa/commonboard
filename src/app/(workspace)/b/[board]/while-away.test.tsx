// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WhileAway } from "./while-away";

vi.mock("./while-away-action", () => ({
  whileAwayAction: async () => ({ now: new Date().toISOString(), cards: [] }),
}));

const MINUTE = 60_000;
const START = Date.parse("2026-12-24T09:00:00Z");
let root: Root;

const show = (read: object) =>
  act(async () => root.render(<WhileAway boardId="b1" read={read} people={[]} onOpen={() => {}} />));
const seen = () => localStorage.getItem("cb-seen:b1");

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers({ now: START, toFake: ["Date"] });
  localStorage.setItem("cb-seen:b1", new Date(START - 60 * MINUTE).toISOString());
  root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  document.body.replaceChildren();
});

describe("what has been seen of a board", () => {
  it("is what was on it when it was last read, not when it was left", async () => {
    await show({});
    vi.setSystemTime(START + 5 * MINUTE);
    await show({});
    // Nobody touched it for an hour, so it wasn't read again.
    vi.setSystemTime(START + 65 * MINUTE);
    await act(async () => root.unmount());
    expect(seen()).toBe(new Date(START + 5 * MINUTE).toISOString());
  });
});
