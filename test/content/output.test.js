// Asserts invariants about the built site. Requires `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const SITE = '_site';

if (!existsSync(SITE)) {
  throw new Error(`${SITE}/ not found — run \`npm run build\` before these tests`);
}

const html = readdirSync(SITE, { recursive: true })
  .map(String)
  .filter((f) => f.endsWith('.html'))
  .map((f) => path.join(SITE, f));

const read = (f) => readFileSync(f, 'utf8');

// Third-party pages copied verbatim from `static/` aren't ours to validate.
const OURS = html.filter((f) => !/_site\/(ski-free|wind|graph|impress)\//.test(f));

test('build produced the expected number of pages', () => {
  assert.ok(html.length > 90, `only ${html.length} html files in ${SITE}/`);
});

test('no page renders "Invalid Date" or a bare undefined', () => {
  const bad = OURS.filter((f) => /Invalid Date|>undefined</.test(read(f)));
  assert.deepEqual(bad, []);
});

test('every page has <html lang> and a non-empty <title>', () => {
  const bad = OURS.flatMap((f) => {
    const s = read(f);
    const errs = [];
    if (!/<html[^>]+lang=/.test(s)) errs.push(`${f}: missing <html lang>`);
    if (!/<title>[^<]+<\/title>/.test(s)) errs.push(`${f}: missing or empty <title>`);
    return errs;
  });
  assert.deepEqual(bad, []);
});

test('content pages emit a meta description', () => {
  const bad = OURS
    .filter((f) => !f.includes('/presentations/'))
    .filter((f) => !/<meta name="description" content="[^"]+"/.test(read(f)));
  assert.deepEqual(bad, []);
});

test('front-end JS is self-hosted, not loaded from a CDN', () => {
  const bad = OURS.filter((f) => /<script[^>]+src="https?:\/\//.test(read(f)));
  assert.deepEqual(bad, []);
});

test('the TIL feed excludes the TIL index and matches the index order', () => {
  const rss = read(path.join(SITE, 'til', 'rss.xml'));
  const feed = [...rss.matchAll(/<link>https:\/\/jamesjnadeau\.com(\/til\/[^<]+)<\/link>/g)]
    .map((m) => m[1]);

  assert.ok(!feed.includes('/til/'), 'the TIL index must not appear in its own feed');
  assert.ok(feed.length > 0, 'feed has no items');

  const index = read(path.join(SITE, 'til', 'index.html'));
  const listed = [...index.matchAll(/href="(\/til\/[^"]+\/)"/g)].map((m) => m[1]);

  assert.deepEqual(
    feed,
    listed.slice(0, feed.length),
    'RSS order diverges from the /til/ index order',
  );
});

// /projects/contenttools/: the demo's sample post is rendered at build time
// from the same file the editor fetches, and a reader loads none of the editor.
const CT_PAGE = path.join(SITE, 'projects', 'contenttools', 'index.html');

test('the ContentTools page renders the sample post at build time', () => {
  const s = read(CT_PAGE);
  assert.match(s, /<h2[^>]*>We don(&#39;|')t make mistakes<\/h2>/);
  assert.match(s, /data-src="\/files\/contenttools-demo\/happy-little-post\.md"/);
  assert.ok(existsSync(path.join(SITE, 'files', 'contenttools-demo', 'happy-little-post.md')));
});

test('the ContentTools page loads no editor until asked', () => {
  const s = read(CT_PAGE);
  assert.doesNotMatch(s, /<script[^>]+src="\/cms\//);
  assert.doesNotMatch(s, /<link[^>]+href="\/cms\//);
  assert.doesNotMatch(s, /name="cms:entry"/);
});

test('the projects index links the ContentTools page', () => {
  assert.match(read(path.join(SITE, 'projects', 'index.html')), /href="\/projects\/contenttools\/"/);
});

// The demo on /projects/contenttools/ imports these two from /cms/ when a
// visitor presses Start. Every module they reach, statically or by import(),
// must have shipped beside them: a missing chunk 404s only on that click.
test('the ContentTools demo modules shipped with everything they import', () => {
  const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*)["'](\.{1,2}\/[^"']+)["']/g;
  const seen = new Set();
  const missing = [];
  const walk = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    if (!existsSync(file)) {
      missing.push(file);
      return;
    }
    for (const [, spec] of read(file).matchAll(SPEC)) {
      walk(path.resolve(path.dirname(file), spec));
    }
  };
  walk(path.resolve(SITE, 'cms', 'element.js'));
  walk(path.resolve(SITE, 'cms', 'markdown.js'));
  assert.deepEqual(missing, []);
  assert.ok(seen.size > 2, 'expected the entries to import chunks');
});
