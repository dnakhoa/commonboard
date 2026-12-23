/** "Tom", "Tom and Ines", "Tom, Ines and Mara". */
export function andNames(names: readonly string[]): string {
  if (names.length < 2) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
