// @vitest-environment happy-dom
import { act, useLayoutEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { trimmed, useDraft } from "./use-draft";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const onSave = vi.fn<(text: string) => void>();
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

beforeEach(() => {
  onSave.mockReset();
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(() => root.unmount()));

describe("useDraft", () => {
  it("saves when the field is left, once", async () => {
    await show("Old");
    await type("New");
    await leave();
    await close();
    expect(onSave.mock.calls).toEqual([["New"]]);
  });

  it("saves what was being typed when the field is taken away", async () => {
    await show("");
    await type("Typed, then Esc");
    await close();
    expect(onSave.mock.calls).toEqual([["Typed, then Esc"]]);
  });

  it("saves nothing when nothing changed", async () => {
    await show("Same");
    await leave();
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
    expect(onSave.mock.calls).toEqual([["one"], ["one two"]]);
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
});
