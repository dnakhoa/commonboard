// @vitest-environment happy-dom
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { type ExternalToast, toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CardFile } from "@/server/card-files";
import { MAX_FILES_PER_CARD } from "@/lib/cards/files";
import { removeCardFileAction, startCardFileUploadAction } from "../../card-actions";
import { CardFiles } from "./card-files";

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { dismiss: vi.fn() }) }));
vi.mock("../../card-actions", () => ({
  addCardFileAction: vi.fn(),
  discardCardFileUploadAction: vi.fn(),
  removeCardFileAction: vi.fn(async () => ({ reason: null })),
  startCardFileUploadAction: vi.fn(),
}));

const file = (id: string, name: string) =>
  ({ id, name, sizeBytes: 2048, addedAt: "2026-12-24T00:00:00Z" }) as CardFile;
const pair = [file("a", "plan.png"), file("b", "quote.pdf")];
let root: Root;
const drop = createRef<((files: File[]) => void) | null>();

const show = (files: CardFile[]) =>
  act(async () =>
    root.render(
      <CardFiles
        files={files}
        cardId="card"
        timeZone="UTC"
        now={new Date("2026-12-24T01:00:00Z")}
        fileDropRef={drop}
        save={async (action) => (await action()).reason === null}
        onAdded={() => {}}
      />,
    ),
  );

const names = () => [...document.querySelectorAll("a")].map((link) => link.firstElementChild!.textContent);
const remove = (name: string) =>
  act(async () => document.querySelector<HTMLElement>(`[aria-label="Remove ${name}"]`)!.click());
/** What the toast for the nth removal was given. */
const offer = (n: number) =>
  vi.mocked(toast).mock.calls[n][1] as Required<ExternalToast> & { action: { onClick: () => void } };
const undo = (n: number) => act(async () => offer(n).action.onClick());
const toastGoes = (n: number) => act(async () => offer(n).onAutoClose({ id: n }));

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  let id = 0;
  vi.mocked(toast).mockImplementation(() => ++id);
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await show(pair);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  document.body.replaceChildren();
});

describe("taking a file off a card", () => {
  it("deletes it only once its Undo has gone", async () => {
    await remove("plan.png");
    expect(names()).toEqual(["quote.pdf"]);
    expect(removeCardFileAction).not.toHaveBeenCalled();
    await toastGoes(0);
    expect(removeCardFileAction).toHaveBeenCalledExactlyOnceWith("a");
  });

  it("puts it back on Undo, and deletes nothing after", async () => {
    await remove("plan.png");
    await undo(0);
    expect(names()).toEqual(["plan.png", "quote.pdf"]);
    await toastGoes(0);
    expect(removeCardFileAction).not.toHaveBeenCalled();
  });

  it("gives each of two its own Undo", async () => {
    await remove("plan.png");
    await remove("quote.pdf");
    expect(names()).toEqual([]);
    expect(removeCardFileAction).not.toHaveBeenCalled();
    await undo(0);
    await toastGoes(1);
    expect(names()).toContain("plan.png");
    expect(removeCardFileAction).toHaveBeenCalledExactlyOnceWith("b");
  });

  it("finishes by itself in a tab nobody is looking at, but not if they come back first", async () => {
    vi.useFakeTimers();
    const hidden = vi.spyOn(document, "hidden", "get");
    const look = (away: boolean) => {
      hidden.mockReturnValue(away);
      document.dispatchEvent(new Event("visibilitychange"));
    };
    await remove("plan.png");
    look(true);
    await act(async () => vi.advanceTimersByTime(9_000));
    look(false);
    await act(async () => vi.advanceTimersByTime(60_000));
    expect(removeCardFileAction).not.toHaveBeenCalled();
    look(true);
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(removeCardFileAction).toHaveBeenCalledExactlyOnceWith("a");
  });

  it("makes room on a full card for the files that follow", async () => {
    await show(Array.from({ length: MAX_FILES_PER_CARD }, (_, n) => file(`f${n}`, `${n}.png`)));
    await remove("3.png");
    vi.mocked(startCardFileUploadAction).mockResolvedValue({ reason: "Not in this test." } as never);
    await act(async () => drop.current!([new File(["x"], "new.txt")]));
    expect(removeCardFileAction).toHaveBeenCalledExactlyOnceWith("f3");
    expect(startCardFileUploadAction).toHaveBeenCalledOnce();
  });

  it("finishes when the card closes, and takes the offer away with it", async () => {
    await remove("plan.png");
    await act(async () => root.unmount());
    expect(removeCardFileAction).toHaveBeenCalledExactlyOnceWith("a");
    expect(toast.dismiss).toHaveBeenCalledWith(1);
  });
});
