// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { THEME_KEY, THEME_SCRIPT } from "./theme";

const isDark = () => document.documentElement.classList.contains("dark");

describe("the theme script in the page's head", () => {
  let device: { matches: boolean; addEventListener: (type: string, listener: () => void) => void };
  let deviceTurns: (dark: boolean) => void;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = "";
    const listeners: (() => void)[] = [];
    device = { matches: false, addEventListener: (_type, listener) => listeners.push(listener) };
    deviceTurns = (dark) => {
      device.matches = dark;
      for (const listener of listeners) listener();
    };
    vi.stubGlobal("matchMedia", () => device);
  });
  afterEach(() => vi.unstubAllGlobals());

  const run = () => new Function(THEME_SCRIPT)();

  it("follows the device, also when it turns dark while the page is open", () => {
    run();
    expect(isDark()).toBe(false);
    deviceTurns(true);
    expect(isDark()).toBe(true);
    deviceTurns(false);
    expect(isDark()).toBe(false);
  });

  it("keeps to a choice made here, whatever the device does", () => {
    localStorage.setItem(THEME_KEY, "light");
    run();
    deviceTurns(true);
    expect(isDark()).toBe(false);
  });

  it("takes a choice made in another tab", () => {
    run();
    localStorage.setItem(THEME_KEY, "dark");
    window.dispatchEvent(new StorageEvent("storage", { key: THEME_KEY }));
    expect(isDark()).toBe(true);
    localStorage.setItem(THEME_KEY, "light");
    window.dispatchEvent(new StorageEvent("storage", { key: "something else" }));
    expect(isDark()).toBe(true);
  });

  it("prints on white paper, and is dark again after", () => {
    localStorage.setItem(THEME_KEY, "dark");
    run();
    window.dispatchEvent(new Event("beforeprint"));
    expect(isDark()).toBe(false);
    window.dispatchEvent(new Event("afterprint"));
    expect(isDark()).toBe(true);
  });
});
