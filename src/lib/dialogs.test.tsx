// @vitest-environment happy-dom
import { afterEach, expect, it } from "vitest";
import { isDialogOpen } from "./dialogs";

afterEach(() => {
  document.body.innerHTML = "";
});

it("sees a dialog on the page in view", () => {
  document.body.innerHTML = '<main><div role="dialog">Card</div></main>';
  expect(isDialogOpen()).toBe(true);
});

it("passes over the panel left open on the page before this one", () => {
  document.body.innerHTML = '<main style="display: none !important"><div role="dialog">Card</div></main><main>List</main>';
  expect(isDialogOpen()).toBe(false);
});

it("sees nothing where there is nothing", () => {
  expect(isDialogOpen()).toBe(false);
});
