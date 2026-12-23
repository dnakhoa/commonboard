// How a list of a board's parts (its columns, fields, labels) looks once a change to it is saved,
// so Edit board can show the change at once and the next one starts from it.

/** Some of a part set to something else, the part put before another (or last), or taken away. */
export type ListChange<T> = { id: string } & ({ set: Partial<T> } | { before: string | null } | { gone: true });

export function withListChange<T extends { id: string }>(list: T[], change: ListChange<T>): T[] {
  const { id } = change;
  if ("set" in change) return list.map((each) => (each.id === id ? { ...each, ...change.set } : each));
  const rest = list.filter((each) => each.id !== id);
  const moved = list.find((each) => each.id === id);
  if ("gone" in change || !moved) return rest;
  const at = rest.findIndex((each) => each.id === change.before);
  return rest.toSpliced(at < 0 ? rest.length : at, 0, moved);
}
