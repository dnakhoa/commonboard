// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type BoardSharing, WelcomeStrip } from "./share-board";

const leave = vi.hoisted(() => vi.fn<(boardId: string) => Promise<{ reason: string | null; note: string | null }>>());
vi.mock("./share-actions", () => ({ leaveBoardAction: leave, dismissWelcomeAction: async () => {} }));
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const sharing: BoardSharing = { boardId: "board-1", people: [], invites: [], myRole: "editor", addedBy: "Ines Marlow" };

let root: Root;
let page: HTMLElement;

const press = (name: string) =>
  act(async () => [...page.querySelectorAll("button")].find((button) => button.textContent === name)?.click());

beforeEach(async () => {
  leave.mockReset().mockResolvedValue({ reason: null, note: null });
  page = document.body.appendChild(document.createElement("div"));
  root = createRoot(page);
  await act(async () => root.render(<WelcomeStrip sharing={sharing} />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  page.remove();
});

describe("WelcomeStrip", () => {
  it("asks before it takes someone off a board they can't put themselves back on", async () => {
    await press("Leave board");
    expect(leave).not.toHaveBeenCalled();
    expect(page.textContent).toContain("invite you again");

    await press("Leave board");
    expect(leave).toHaveBeenCalledExactlyOnceWith("board-1");
  });

  it("goes back to the note when they stay", async () => {
    await press("Leave board");
    await press("Stay");
    expect(leave).not.toHaveBeenCalled();
    expect(page.textContent).toContain("Ines Marlow added you to this board.");
  });
});
