// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BESIDE_MS, IN_USE_MS, JUST_READ_MS, KeepFresh, NOBODY_MS } from "./keep-fresh";

const read = vi.hoisted(() => vi.fn<() => Promise<void>>());
vi.mock("./keep-fresh-action", () => ({ readAgainAction: read }));
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

let root: Root;
let seen: DocumentVisibilityState;
let inUse: boolean;

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const comeBack = () =>
  act(async () => {
    inUse = true;
    window.dispatchEvent(new Event("focus"));
  });
const useAnotherWindow = () =>
  act(async () => {
    inUse = false;
    window.dispatchEvent(new Event("blur"));
  });
const see = (state: DocumentVisibilityState) =>
  act(async () => {
    seen = state;
    document.dispatchEvent(new Event("visibilitychange"));
  });

beforeEach(async () => {
  vi.useFakeTimers();
  read.mockReset().mockResolvedValue();
  seen = "visible";
  inUse = true;
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => seen);
  vi.spyOn(document, "hasFocus").mockImplementation(() => inUse);
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<KeepFresh />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("KeepFresh", () => {
  it("reads the page again when someone comes back to it, once", async () => {
    await useAnotherWindow();
    await see("hidden");
    await pass(JUST_READ_MS);
    await see("visible");
    await comeBack();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("leaves a page alone that was read a moment ago", async () => {
    await pass(JUST_READ_MS - 1);
    await comeBack();
    expect(read).not.toHaveBeenCalled();
  });

  it("reads now and then while it is being used, and sooner beside another window", async () => {
    await pass(IN_USE_MS);
    expect(read).toHaveBeenCalledTimes(1);
    await useAnotherWindow();
    await pass(IN_USE_MS);
    expect(read).toHaveBeenCalledTimes(1 + IN_USE_MS / BESIDE_MS);
  });

  it("stops once nobody has been there for a while, and starts again when someone is", async () => {
    await useAnotherWindow();
    await pass(NOBODY_MS);
    const reads = read.mock.calls.length;
    await pass(IN_USE_MS);
    expect(read).toHaveBeenCalledTimes(reads);
    await act(async () => void window.dispatchEvent(new Event("keydown")));
    await pass(BESIDE_MS);
    expect(read).toHaveBeenCalledTimes(reads + 1);
  });

  it("doesn't read a page nobody can see", async () => {
    await useAnotherWindow();
    await see("hidden");
    await pass(BESIDE_MS * 4);
    expect(read).not.toHaveBeenCalled();
  });

  it("waits for one read before starting another", async () => {
    let answer = () => {};
    read.mockImplementation(() => new Promise<void>((resolve) => (answer = resolve)));
    await useAnotherWindow();
    await pass(BESIDE_MS * 3);
    expect(read).toHaveBeenCalledTimes(1);
    await act(async () => answer());
    await pass(BESIDE_MS);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("tries again after a read that failed", async () => {
    read.mockRejectedValueOnce(new Error("No answer"));
    await useAnotherWindow();
    await pass(BESIDE_MS * 2);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("stops when the page is left", async () => {
    await useAnotherWindow();
    await act(async () => root.render(null));
    await pass(BESIDE_MS * 2);
    await comeBack();
    expect(read).not.toHaveBeenCalled();
  });
});
