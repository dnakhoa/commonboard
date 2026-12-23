const KEY = "commonboard:before-focus";

/** Remembers the page someone goes to the focus room from, open card and all. */
export function rememberPlace() {
  const { pathname, search } = window.location;
  if (pathname !== "/focus") window.sessionStorage.setItem(KEY, pathname + search);
}

/** Where leaving the room goes back to: Home for someone who opened its address themselves. */
export function placeBefore(): string {
  return window.sessionStorage.getItem(KEY) ?? "/";
}
