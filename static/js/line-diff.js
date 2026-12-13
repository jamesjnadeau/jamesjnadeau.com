// A small line diff for the ContentTools demo on /projects/contenttools/.
//
// Shared by the demo (static/js/contenttools-demo.js, served as /js/) and by
// test/content/line-diff.test.js, so it is a plain ES module with no imports.
// The sample post is a few dozen lines, so an O(n·m) LCS table is plenty.

/**
 * @typedef {{type: 'same'|'add'|'del', text: string, aLine: number|null, bLine: number|null}} Op
 */

/** Line-by-line diff of `a` into `b`. Lines are 1-based; a trailing newline
 *  yields a final empty line, so it shows up as a difference. Within a changed
 *  run, deletions come before additions. */
export function diffLines(a, b) {
  const A = a.split('\n');
  const B = b.split('\n');
  const n = A.length;
  const m = B.length;
  // lcs[i][j]: length of the longest common subsequence of A[i:] and B[j:].
  const lcs = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = A[i] === B[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  /** @type {Op[]} */
  const ops = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && A[i] === B[j]) {
      ops.push({ type: 'same', text: A[i], aLine: i + 1, bLine: j + 1 });
      i++;
      j++;
    } else if (i < n && (j >= m || lcs[i + 1][j] >= lcs[i][j + 1])) {
      ops.push({ type: 'del', text: A[i], aLine: i + 1, bLine: null });
      i++;
    } else {
      ops.push({ type: 'add', text: B[j], aLine: null, bLine: j + 1 });
      j++;
    }
  }
  return ops;
}

/** Raw counts, the way GitHub shows `+added −removed`. */
export function stats(ops) {
  let added = 0;
  let removed = 0;
  for (const op of ops) {
    if (op.type === 'add') added++;
    else if (op.type === 'del') removed++;
  }
  return { added, removed };
}

/** Counts for people: in each run of k removed and m added lines with nothing
 *  unchanged between them, min(k, m) lines changed and the rest were removed
 *  or added. */
export function summarize(ops) {
  const out = { changed: 0, added: 0, removed: 0 };
  let k = 0;
  let m = 0;
  const flush = () => {
    const c = Math.min(k, m);
    out.changed += c;
    out.removed += k - c;
    out.added += m - c;
    k = 0;
    m = 0;
  };
  for (const op of ops) {
    if (op.type === 'del') k++;
    else if (op.type === 'add') m++;
    else flush();
  }
  flush();
  return out;
}

/** Unified-diff hunks with `context` unchanged lines around each change;
 *  hunks whose context touches are merged. */
export function hunks(ops, context = 3) {
  const ranges = [];
  ops.forEach((op, idx) => {
    if (op.type === 'same') return;
    const start = Math.max(0, idx - context);
    const end = Math.min(ops.length - 1, idx + context);
    const last = ranges[ranges.length - 1];
    if (last && start <= last.end + 1) last.end = Math.max(last.end, end);
    else ranges.push({ start, end });
  });
  return ranges.map(({ start, end }) => {
    const slice = ops.slice(start, end + 1);
    const before = ops.slice(0, start);
    const side = (key, kinds) => {
      const len = slice.filter((op) => kinds.includes(op.type)).length;
      const first = slice.find((op) => op[key] !== null);
      // An empty side starts after the lines before it (GNU convention).
      const from = len ? first[key] : before.filter((op) => kinds.includes(op.type)).length;
      return `${from},${len}`;
    };
    return {
      header: `@@ -${side('aLine', ['same', 'del'])} +${side('bLine', ['same', 'add'])} @@`,
      lines: slice.map((op) => ({ type: op.type, text: op.text })),
    };
  });
}
