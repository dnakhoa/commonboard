// Two people's changes to the same notes, put together.

/** The lines one text changes in another: from `start` up to `end` they become `lines`. */
type Change = { start: number; end: number; lines: string[] };

function changeIn(before: string[], after: string[]): Change {
  const most = Math.min(before.length, after.length);
  let start = 0;
  while (start < most && before[start] === after[start]) start++;
  let same = 0;
  while (same < most - start && before[before.length - 1 - same] === after[after.length - 1 - same]) same++;
  return { start, end: before.length - same, lines: after.slice(start, after.length - same) };
}

/**
 * What the notes say when `mine` and `theirs` were both written from `before`. Changes to different
 * lines are both made. Where they changed the same lines, theirs stay and mine come after them, and
 * `overlap` says so: nothing anyone wrote is lost.
 */
export function joinNotes(before: string, mine: string, theirs: string): { notes: string; overlap: boolean } {
  if (theirs === before || theirs === mine) return { notes: mine, overlap: false };
  if (mine === before) return { notes: theirs, overlap: false };
  const lines = before.split("\n");
  const [a, b] = [changeIn(lines, mine.split("\n")), changeIn(lines, theirs.split("\n"))];
  const both = (first: Change, second: Change) =>
    [...lines.slice(0, first.start), ...first.lines, ...lines.slice(first.end, second.start), ...second.lines, ...lines.slice(second.end)].join("\n");
  if (b.end <= a.start) return { notes: both(b, a), overlap: false };
  if (a.end <= b.start) return { notes: both(a, b), overlap: false };

  const [start, end] = [Math.min(a.start, b.start), Math.max(a.end, b.end)];
  const across = (change: Change) => [...lines.slice(start, change.start), ...change.lines, ...lines.slice(change.end, end)];
  const kept = across(b);
  const added = across(a).filter((line) => !kept.includes(line));
  return { notes: [...lines.slice(0, start), ...kept, ...added, ...lines.slice(end)].join("\n"), overlap: true };
}
