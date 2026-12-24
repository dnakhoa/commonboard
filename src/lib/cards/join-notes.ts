// Two people's changes to the same notes, put together.

/** The lines one text changes in another: from `start` up to `end` they become `lines`. */
type Change = { start: number; end: number; lines: string[] };

/** The most pairs of lines worth comparing; past it, everything between the first and last change is one. */
const MOST_PAIRS = 1_000_000;

/** Lines changed one for one are a change each, so an edit beside someone else's isn't on top of it. */
function lineByLine(change: Change): Change[] {
  const { start, end, lines } = change;
  if (end - start !== lines.length) return [change];
  return lines.map((line, i) => ({ start: start + i, end: start + i + 1, lines: [line] }));
}

/** Each change `after` makes to `before`, from the top: the lines they share are left out. */
function changesIn(before: string[], after: string[]): Change[] {
  const most = Math.min(before.length, after.length);
  let top = 0;
  while (top < most && before[top] === after[top]) top++;
  let foot = 0;
  while (foot < most - top && before[before.length - 1 - foot] === after[after.length - 1 - foot]) foot++;
  const [was, now] = [before.slice(top, before.length - foot), after.slice(top, after.length - foot)];
  if (was.length === 0 && now.length === 0) return [];
  if (was.length * now.length > MOST_PAIRS) {
    return lineByLine({ start: top, end: top + was.length, lines: now });
  }

  // The most lines the two share from here down, for every pair of places in them.
  const width = now.length + 1;
  const shared = new Uint32Array((was.length + 1) * width);
  for (let i = was.length - 1; i >= 0; i--) {
    for (let j = now.length - 1; j >= 0; j--) {
      shared[i * width + j] =
        was[i] === now[j]
          ? shared[(i + 1) * width + j + 1] + 1
          : Math.max(shared[(i + 1) * width + j], shared[i * width + j + 1]);
    }
  }

  const changes: Change[] = [];
  let [i, j] = [0, 0];
  while (i < was.length || j < now.length) {
    const [fromI, fromJ] = [i, j];
    while (i < was.length || j < now.length) {
      if (i < was.length && j < now.length && was[i] === now[j]) break;
      if (j === now.length || (i < was.length && shared[(i + 1) * width + j] >= shared[i * width + j + 1])) i++;
      else j++;
    }
    if (i > fromI || j > fromJ) {
      changes.push(...lineByLine({ start: top + fromI, end: top + i, lines: now.slice(fromJ, j) }));
    }
    while (i < was.length && j < now.length && was[i] === now[j]) {
      i++;
      j++;
    }
  }
  return changes;
}

const isSame = (a: Change, b: Change) =>
  a.start === b.start && a.end === b.end && a.lines.join("\n") === b.lines.join("\n");

/**
 * What the notes say when `mine` and `theirs` were both written from `before`. Changes to different
 * lines are all made. Where they changed the same lines, theirs stay and mine come after them, and
 * `overlap` says so: nothing anyone wrote is lost.
 */
export function joinNotes(before: string, mine: string, theirs: string): { notes: string; overlap: boolean } {
  if (theirs === before || theirs === mine) return { notes: mine, overlap: false };
  if (mine === before) return { notes: theirs, overlap: false };
  const lines = before.split("\n");
  const others = changesIn(lines, theirs.split("\n")).map((change) => ({ ...change, isMine: false }));
  const own = changesIn(lines, mine.split("\n"))
    .filter((change) => !others.some((other) => isSame(change, other)))
    .map((change) => ({ ...change, isMine: true }));
  // Two changes at the same place go theirs first, as they were saved first.
  const changes = [...others, ...own].sort((a, b) => a.start - b.start || a.end - b.end || Number(a.isMine) - Number(b.isMine));

  const notes: string[] = [];
  let [at, overlap] = [0, false];
  for (let k = 0; k < changes.length; ) {
    const { start } = changes[k];
    let { end } = changes[k];
    const here = [changes[k++]];
    while (k < changes.length && changes[k].start < end) {
      end = Math.max(end, changes[k].end);
      here.push(changes[k++]);
    }
    notes.push(...lines.slice(at, start));
    const kept: string[] = [];
    let from = start;
    const [their, my] = [here.filter((change) => !change.isMine), here.filter((change) => change.isMine)];
    for (const change of their.length > 0 ? their : my) {
      kept.push(...lines.slice(from, change.start), ...change.lines);
      from = change.end;
    }
    kept.push(...lines.slice(from, end));
    notes.push(...kept);
    if (their.length > 0 && my.length > 0) {
      overlap = true;
      notes.push(...my.flatMap((change) => change.lines).filter((line) => !kept.includes(line)));
    }
    at = end;
  }
  return { notes: [...notes, ...lines.slice(at)].join("\n"), overlap };
}
