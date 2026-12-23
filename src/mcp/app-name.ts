// An agent on this computer works with the person's own session, so nothing about its requests says
// that an agent made them. It says so itself, and the card's history keeps the name.

const HEADER = "x-app-name";

/** A name as a header can hold it: letters lose their accents, and other characters are left out. */
function plain(name: string): string {
  const letters = name.normalize("NFD").replace(/\p{M}+/gu, "");
  return letters.replace(/[^!-~]+/g, " ").trim().slice(0, 60);
}

/** A `fetch` that sends the app's name with every request, once `appName` has one to give. */
export function fetchAs(appName: () => string | undefined): typeof fetch {
  return (input, init) => {
    const name = plain(appName() ?? "");
    if (!name) return fetch(input, init);
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    headers.set(HEADER, name);
    return fetch(input, { ...init, headers });
  };
}
