// @vitest-environment happy-dom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ColumnCards } from "./column-cards";

vi.mock("./actions", () => ({ quickAddCardAction: vi.fn() }));
vi.mock("./travel-actions", () => ({ addFromTemplateAction: vi.fn() }));

let root: Root;
let place: HTMLElement;
const onList = vi.fn<(titles: string[]) => Promise<string | null>>();
const field = () => place.querySelector("input")!;

beforeEach(async () => {
  onList.mockReset().mockResolvedValue(null);
  place = document.body.appendChild(document.createElement("div"));
  root = createRoot(place);
  await act(async () =>
    root.render(
      <ColumnCards
        columnId="todo"
        columnName="To do"
        open
        onOpenChange={() => {}}
        templates={{ all: [], line: () => "" }}
        onList={onList}
      >
        {null}
      </ColumnCards>,
    ),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  place.remove();
});

/** Pastes into the field, and says whether the browser was left to do it. */
async function paste(text: string) {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.assign(event, { clipboardData: { getData: () => text } });
  await act(async () => void field().dispatchEvent(event));
  return !event.defaultPrevented;
}

async function type(text: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(), text);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("Pasting into Add a card", () => {
  it("makes a card of each line of a list, without its dots and numbers", async () => {
    expect(await paste("- Pick a font\n2. Write the about page\n\n- [ ] Tell everyone")).toBe(false);
    expect(onList).toHaveBeenCalledExactlyOnceWith(["Pick a font", "Write the about page", "Tell everyone"]);
  });

  it("leaves one line, and a list pasted beside words already typed, to the browser", async () => {
    expect(await paste("Pick a font\n")).toBe(true);
    await type("Ask about");
    expect(await paste("the font\nthe colours")).toBe(true);
    expect(onList).not.toHaveBeenCalled();
  });

  it("says why a list was refused", async () => {
    onList.mockResolvedValue("Keep a card's title to 200 characters.");
    await paste("One\nTwo");
    expect(place.querySelector("[role=alert]")?.textContent).toBe("Keep a card's title to 200 characters.");
  });
});
