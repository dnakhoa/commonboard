// An agent on this computer works with the person's own session, so nothing about its requests says
// that an agent made them. It says so itself, and the card's history keeps the name.

const HEADER = "x-app-name";

/** A `fetch` that sends the app's name with every request, once `appName` has one to give. */
export function fetchAs(appName: () => string | undefined): typeof fetch {
  return (input, init) => {
    // A header holds plain characters only.
    const name = appName()?.replace(/[^ -~]+/g, " ").trim().slice(0, 60);
    if (!name) return fetch(input, init);
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    headers.set(HEADER, name);
    return fetch(input, { ...init, headers });
  };
}
