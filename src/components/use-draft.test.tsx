// @vitest-environment happy-dom
import { act, useLayoutEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { trimmed, useDraft } from "./use-draft";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const onSave = vi.fn<(text: string, startedFrom: string) => void | Promise<boolean>>();
let root: Root;
let field: ReturnType<typeof useDraft>;

function Field({ saved, tidy }: { saved: string; tidy?: (typed: string) => string | null }) {
  const shown = useDraft(saved, onSave, tidy);
  useLayoutEffect(() => {
    field = shown;
  });
  return <input value={shown.draft} readOnly />;
}

const show = (saved: string, tidy?: (typed: string) => string | null) =>
  act(() => root.render(<Field saved={saved} tidy={tidy} />));
const type = (text: string) => act(() => field.setDraft(text));
const leave = () => act(() => field.commit());
/** The panel the field is in closes, with the field still focused. */
const close = () => act(() => root.render(null));
/** The page goes out of sight with the field still focused: another tab, another app. */
const hide = () =>
  act(() => {
    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
  });
/** The page is reloaded or closed. True when the browser is told to ask first. */
const quit = async () => {
  const event = new Event("beforeunload", { cancelable: true });
  await act(() => window.dispatchEvent(event));
  return event.defaultPrevented;
};

beforeEach(() => {
  onSave.mockReset();
  root = createRoot(document.createElement("div"));
});
afterEach(async () => {
  await act(() => root.unmount());
  vi.restoreAllMocks();
});

describe("useDraft", () => {
  it("saves when the field is left, once", async () => {
    await show("Old");
    await type("New");
    await leave();
    await close();
    expect(onSave.mock.calls).toEqual([["New", "Old"]]);
  });

  it("saves what was being typed when the field is taken away", async () => {
    await show("");
    await type("Typed, then Esc");
    await close();
    expect(onSave.mock.calls).toEqual([["Typed, then Esc", ""]]);
  });

  it("saves what was being typed when the page goes out of sight, once", async () => {
    await show("");
    await type("Typed, then another app");
    await hide();
    await hide();
    await leave();
    expect(onSave.mock.calls[0]).toEqual(["Typed, then another app", ""]);
    await close();
    await quit();
    expect(onSave.mock.calls.filter(([, from]) => from === "")).toHaveLength(1);
  });

  it("asks before the page is closed on something unsaved, and saves it meanwhile", async () => {
    await show("Old");
    expect(await quit()).toBe(false);
    await type("New");
    expect(await quit()).toBe(true);
    expect(onSave.mock.calls).toEqual([["New", "Old"]]);
    expect(await quit()).toBe(false);
  });

  it("asks again about what couldn't be saved", async () => {
    onSave.mockResolvedValue(false);
    await show("Old");
    await type("New");
    await leave();
    expect(await quit()).toBe(true);
    expect(onSave.mock.calls).toEqual([["New", "Old"], ["New", "Old"]]);
  });

  it("doesn't ask about a name left blank, which goes back to the saved one", async () => {
    await show("Name", trimmed);
    await type("  ");
    expect(await quit()).toBe(false);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("saves nothing when nothing changed", async () => {
    await show("Same");
    await leave();
    await hide();
    await close();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("keeps what is typed while the last save is read back", async () => {
    await show("");
    await type("one");
    await leave();
    await type("one two");
    await show("one");
    expect(field.draft).toBe("one two");
    await close();
    expect(onSave.mock.calls).toEqual([["one", ""], ["one two", "one"]]);
  });

  it("follows a change made elsewhere when nothing is unsaved", async () => {
    await show("Old");
    await show("Renamed elsewhere");
    expect(field.draft).toBe("Renamed elsewhere");
    await close();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("goes back to the saved name when it is left blank", async () => {
    await show("Name", trimmed);
    await type("   ");
    await leave();
    expect(field.draft).toBe("Name");
    await type(" ");
    await close();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("keeps what couldn't be saved, and sends it again", async () => {
    const answer = Promise.withResolvers<boolean>();
    onSave.mockReturnValueOnce(answer.promise);
    await show("Old");
    await type("New");
    await leave();
    await show("New"); // as it shows while it is being saved
    await act(async () => answer.resolve(false));
    await show("Old"); // it didn't go through
    expect(field.draft).toBe("New");
    await close();
    expect(onSave.mock.calls).toEqual([["New", "Old"], ["New", "Old"]]);
  });

  it("says what the typing began from, not what someone else saved during it", async () => {
    await show("Old");
    await type("Mine");
    await show("Theirs");
    await leave();
    expect(onSave.mock.calls).toEqual([["Mine", "Old"]]);
  });
});
