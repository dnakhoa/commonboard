/** "New column", or "New column 2" when the board has one by that name. */
export function freeName(name: string, taken: string[]): string {
  const lower = new Set(taken.map((each) => each.toLowerCase()));
  for (let n = 1; ; n++) {
    const free = n === 1 ? name : `${name} ${n}`;
    if (!lower.has(free.toLowerCase())) return free;
  }
}
