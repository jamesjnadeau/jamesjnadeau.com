// The ContentTools demo's line diff (static/js/line-diff.js). Pure string
// functions, so they run here without a browser or the editor package.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffLines, summarize, stats, hunks } from '../../static/js/line-diff.js';

const ten = Array.from({ length: 10 }, (_, i) => `l${i + 1}`).join('\n');

test('one edited line is one change', () => {
  const ops = diffLines('a\nb\nc', 'a\nB\nc');
  assert.deepEqual(summarize(ops), { changed: 1, added: 0, removed: 0 });
  assert.deepEqual(stats(ops), { added: 1, removed: 1 });
});

test('an inserted line is only an addition, not a cascade', () => {
  const ops = diffLines('a\nc\nd\ne', 'a\nb\nc\nd\ne');
  assert.deepEqual(summarize(ops), { changed: 0, added: 1, removed: 0 });
});

test('identical text has no hunks', () => {
  assert.deepEqual(hunks(diffLines(ten, ten)), []);
  assert.deepEqual(summarize(diffLines(ten, ten)), { changed: 0, added: 0, removed: 0 });
});

test('three removed next to one added: 1 changed, 2 removed', () => {
  assert.deepEqual(summarize(diffLines('a\nx\ny\nz\nb', 'a\nq\nb')), { changed: 1, added: 0, removed: 2 });
});

test('a trailing newline difference counts', () => {
  const s = summarize(diffLines('a\n', 'a'));
  assert.equal(s.changed + s.added + s.removed, 1);
});

test('everything removed', () => {
  assert.deepEqual(stats(diffLines('a\nb', '')), { added: 1, removed: 2 }); // '' is one empty line
});

test('three lines of context and a unified header', () => {
  const h = hunks(diffLines(ten, ten.replace('l5', 'L5')));
  assert.equal(h.length, 1);
  assert.equal(h[0].header, '@@ -2,7 +2,7 @@');
  assert.deepEqual(h[0].lines.filter((l) => l.type !== 'same').map((l) => l.type + l.text), ['dell5', 'addL5']);
});

test('nearby changes share a hunk', () => {
  const b = ten.replace('l3', 'L3').replace('l8', 'L8');
  assert.equal(hunks(diffLines(ten, b)).length, 1);
});
