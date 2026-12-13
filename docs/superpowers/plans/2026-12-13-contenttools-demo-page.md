# ContentTools page and live demo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `/projects/contenttools/`: James's write-up about his ContentTools fork, plus a demo that edits a sample post and shows the Markdown, a line diff and a mock pull request without saving anything.

**Architecture:**
- The page is Pug, so it never gets `cmsEntry`.
- A small module, loaded on every page, listens for clicks on `[data-ct-demo]`. Only on a click does it lazily import the package's `element.js` and `markdown.js` from `/cms/`.
- The sample post is one Markdown file. It is rendered at build time for the first view, and fetched at runtime for the editor.
- The diff is a small dependency-free ES module, shared by the browser and `node:test`.

**Tech Stack:** Eleventy 3 + Pug, Bootstrap 5, `@jamesjnadeau/content-tools` 2.0.0-rc.5 (`dist/element.js`, `dist/markdown.js`), markdown-it 14 (build-time render), `node:test`, Puppeteer.

**Spec:** `docs/superpowers/specs/2026-12-13-contenttools-demo-page-design.md`

## Global Constraints

- Read `AGENT.md` first. Front-matter keys are lower case. `description:` is unique and not placeholder text; quote it if it contains `: `.
- No CDN `<script>`s. Third-party JS comes from `node_modules` via passthrough.
- Commits: emoji prefix, present tense, ≤72-char subject (`✨` feature, `✅` tests, `📝` docs).
- A reader who never presses the button loads nothing from `/cms/` and no content-tools CSS.
- Nothing writes to `sessionStorage` or `localStorage`, nothing sets `window.cmsAuthoring`, and there are no network calls besides the same-origin `/cms/*` imports and the sample `.md` fetch.
- Every piece of visitor-controlled text (Markdown, diff lines) is rendered with `textContent`, never `innerHTML`.
- Fixed names:
  - Sample file: `static/files/contenttools-demo/happy-little-post.md`, served as `/files/contenttools-demo/happy-little-post.md`.
  - Mock PR branch `cms/demo/happy-little-post`, base `master`, label `cms/in-review`, title `Update happy-little-post`, file `content/demo/happy-little-post.md`.
- Mock PR copy must say it is an illustration, for example: "If this were a real site, Submit would open this pull request. Nothing was sent." No link to GitHub.
- The sandbox has no `NODE_AUTH_TOKEN`, so the real package can't be installed here. Tasks 3–5 are verified in CI. Task 1 and the `test:content` parts of Task 2 run anywhere, using the stub package described in the `jamesjnadeau-site-editing` skill.

## Review Focus

1. **Double Start:** a double click on Start must give one editor. A second `<content-tools-editor>` goes inert with `ct-error` (one-per-page rule). → Task 4 guard plus a Task 5 test.
2. **Leaving mid-edit by Barba:** disconnecting the element saves and fires `ct-saved` on a detached element. That must not throw or render into a page that is gone. → Task 4 generation counter plus a Task 5 test.
3. **The editor fails to load** (offline, 404 chunk): the visitor sees a message and the button works again. → Task 4 plus a Task 5 test using request interception.
4. **Visitor deletes everything:** `doc.update` on an empty region writes no empty blocks. The diff shows only removals, with no crash. → Task 1 test (all-removed) plus a Task 5 test.
5. **Pasted or typed HTML-looking text** (`<img onerror>`): it shows as literal text in the Markdown and Diff tabs. → Task 5 test.

---

### Task 1: Line diff module

**Files:**
- Create: `static/js/line-diff.js` (ES module, no imports)
- Test: `test/content/line-diff.test.js` (picked up by `test:content`'s `test/content/*.test.js` glob)

**Interfaces:**
- Produces:
  - `diffLines(a: string, b: string): Op[]`, where `Op = {type: 'same'|'add'|'del', text: string, aLine: number|null, bLine: number|null}`. Lines are 1-based. Split on `'\n'`, so a trailing newline yields a final `''` line.
  - `summarize(ops: Op[]): {changed: number, added: number, removed: number}`. A maximal run of k `del` next to m `add` (in either order, with no `same` between) counts min(k, m) as changed, and the remainder as removed or added.
  - `stats(ops: Op[]): {added: number, removed: number}`: raw counts, as on the PR card.
  - `hunks(ops: Op[], context = 3): {header: string, lines: {type, text}[]}[]`, where `header` is the `@@ -aStart,aLen +bStart,bLen @@` unified header. Hunks whose context overlaps are merged. Identical inputs give `[]`.

- [ ] **Step 1: Write the failing tests**

```js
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
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `node --test test/content/line-diff.test.js`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `static/js/line-diff.js`**

Use an LCS table over the line arrays; sample files are tiny, so an O(n·m) table is fine. Backtrack so that within a changed run, `del` lines come before `add` lines. Add a header comment saying the module is shared by the demo and `node:test`.

- [ ] **Step 4: Run the tests and see them pass**

Run: `node --test test/content/line-diff.test.js`
Expected: PASS, 8 tests.

- [ ] **Step 5: Commit** `✨ Add a line diff for the ContentTools demo`

---

### Task 2: Page, sample post and write-up (static, no editor yet)

**Files:**
- Create: `static/files/contenttools-demo/happy-little-post.md`
- Create: `content/projects/contenttools.pug`
- Create: `content/projects/contenttools.11tydata.js`
- Modify: `content/projects/index.pug`: under `h3.list-group-item Examples/Misc/HackVT`, as the first link: `a.list-group-item(href='/projects/contenttools/') ContentTools 2`
- Modify: `package.json`: add `"markdown-it": "^14.3.3"` to `dependencies` (the version Eleventy already pulls in). Not dev, because the Actions build omits dev deps.
- Modify: `test/urls.json`: add `"/projects/contenttools/"`
- Test: `test/content/output.test.js` (add tests)

**Interfaces:**
- Produces:
  - Template data `ctDemo = {src: '/files/contenttools-demo/happy-little-post.md', html: string}` for this page only, from `contenttools.11tydata.js` (Eleventy's template data file). It reads the file, strips front matter (the `---` block), and renders with `markdown-it` (default options).
  - Page markup, used by Task 4:
    - `section#ct-demo`
    - `div#ct-demo-stage` (`data-src` = `ctDemo.src`; holds `!{ctDemo.html}`)
    - `button(data-ct-demo='start')` "Start editing"
    - `button(data-ct-demo='reset' hidden)` "Reset"
    - `p#ct-demo-status(role='status')`
    - `div#ct-demo-output(hidden)` with three Bootstrap nav-tabs: `#ct-demo-markdown` (`pre`), `#ct-demo-diff` (`div`), `#ct-demo-pr` (`div`)
  - Classes used later by JS (`ct-diff-add`, `ct-diff-del`, `ct-diff-same`, `ct-diff-hunk`) must exist somewhere in the Pug markup (e.g. a legend), so PurgeCSS keeps their rules.

- [ ] **Step 1: Write the sample file exactly**

```markdown
---
title: A Happy Little Post
date: 2026-12-13
---

## We don't make mistakes

We don't make mistakes, we just have **happy little accidents**. Just go out
and talk to a tree. Make friends with it.

## What you need

- A few tools
- A little instruction
- A vision in your mind

> You need the dark in order to show the light.

It's so important to do something every day that will make *you* happy.
Everyone is going to see things differently, and that's the way it should
be. Read more at [bobrosslipsum.com](https://www.bobrosslipsum.com/).
```

The first and last paragraphs are wrapped across lines on purpose: editing one leaves the other byte-identical in the diff.

- [ ] **Step 2: Write failing output tests** in `test/content/output.test.js`

```js
test('the ContentTools page renders the sample post at build time', () => {
  const s = read('_site/projects/contenttools/index.html');
  assert.match(s, /<h2[^>]*>We don(&#39;|')t make mistakes<\/h2>/);
  assert.match(s, /data-src="\/files\/contenttools-demo\/happy-little-post\.md"/);
  assert.ok(existsSync('_site/files/contenttools-demo/happy-little-post.md'));
});
test('the ContentTools page loads no editor until asked', () => {
  const s = read('_site/projects/contenttools/index.html');
  assert.doesNotMatch(s, /<script[^>]+src="\/cms\//);
  assert.doesNotMatch(s, /<link[^>]+href="\/cms\//);
  assert.doesNotMatch(s, /name="cms:entry"/);
});
test('the projects index links the ContentTools page', () => {
  assert.match(read('_site/projects/index.html'), /href="\/projects\/contenttools\/"/);
});
```

- [ ] **Step 3: Run them and see them fail**

Run: `npm run build && node --test test/content/output.test.js`
Expected: the 3 new tests FAIL.

- [ ] **Step 4: Write the page**
  - Front matter: only `title: ContentTools 2 | James J Nadeau` and `description: How and why I modernized the ContentTools WYSIWYG editor, with a live demo of its markdown saves.` The layout is global (`addGlobalData("layout", …)` in `.eleventy.js`), so don't add one.
  - `h1 ContentTools 2`.
  - Write-up: the spec's five points in order (Design → Page), in James's voice. Use his quoted sentences lightly edited; don't add opinions. Link the repo (`https://github.com/jamesjnadeau/ContentTools`), `/admin/` and `/projects/vermont-football-officials.org/`.
  - `h2 Try it`, with one line telling the visitor what to do: "Change a word in the first paragraph, then press the green tick. Nothing is saved, and nothing leaves your browser."
  - Then the demo markup from Interfaces. The stage holds the build-time HTML, with a `min-height` set in the page's own styles.
  - Styling: Bootstrap utility classes where possible. Add a small `_contenttools-demo.scss` partial imported from `main.scss` only for the diff colours. The `_` prefix is required (AGENT.md).

- [ ] **Step 5: Run the tests and see them pass**

Run: `npm run build && npm run test:content && npm run test:html && npm run test:links`
Expected: the new tests PASS. `test:html` shows no errors in `_site/projects/contenttools/` (the existing `/reference/` errors are not ours). Links are OK.

- [ ] **Step 6: Commit** `✨ Add the ContentTools project page with its sample post`

---

### Task 3: Ship `element.js` and `markdown.js`

Needs the real package (`NODE_AUTH_TOKEN`); verified in CI if you don't have one.

**Files:**
- Modify: `.eleventy.js`: the content-tools `addPassthroughCopy` block (`cms/edit.js` … `cms/content-tools-content.min.css`)
- Test: `test/content/output.test.js`

**Interfaces:**
- Produces: `/cms/element.js` and `/cms/markdown.js`, importable from the site origin, with every file they import present under `/cms/`.

- [ ] **Step 1: Inspect the real dist**

Run: `grep -oE "(import|from)\s*\(?['\"][^'\"]+['\"]" node_modules/@jamesjnadeau/content-tools/dist/{element,markdown}.js | sort -u` and `grep -oE "url\([^)]*\)|new URL\([^)]*\)" node_modules/@jamesjnadeau/content-tools/dist/element.js | sort -u`
Record which relative paths they reference (expected: `./chunks/*`, maybe `./images/*` or fonts). If any is outside `chunks/` and `images/`, add it to the passthrough too.

- [ ] **Step 2: Write the failing test.** For each of `_site/cms/element.js` and `_site/cms/markdown.js`, the file exists, and every relative specifier in its static and dynamic imports resolves to an existing file under `_site/cms/`. Parse the specifiers with the regex from Step 1, resolved with `path.resolve(path.dirname(file), spec)`.

- [ ] **Step 3: Run it and see it fail** (`npm run build && node --test test/content/output.test.js`): element.js is missing.

- [ ] **Step 4: Add both files to the passthrough block**, and extend its comment: "element.js and markdown.js are the /projects/contenttools/ demo, loaded only when a visitor presses Start".

- [ ] **Step 5: Run it and see it pass.** Also run `node --test test/content/cms.test.js` to confirm the static/cms name-collision check still passes.

- [ ] **Step 6: Commit** `✨ Ship the ContentTools element and markdown modules`

---

### Task 4: The demo module

**Files:**
- Create: `static/js/contenttools-demo.js`
- Modify: `content/_includes/layouts/main.pug`: after the `script(src='/js/barba.umd.js')` line add `script(type='module' src='/js/contenttools-demo.js')`
- Test: Task 5 (browser). This task's own check is a manual run.

**Interfaces:**
- Consumes: `diffLines`, `summarize`, `stats`, `hunks` from `/js/line-diff.js` (Task 1), the page markup ids from Task 2, `/cms/element.js` and `/cms/markdown.js` (Task 3).
- Produces:
  - `window.ctDemo = {state: 'idle'|'loading'|'editing'|'saved'|'error', saves: number}` for the Task 5 test to poll.
  - Elements: the live `<content-tools-editor>` inside `#ct-demo-stage`. After a save, `#ct-demo-output` is visible, `#ct-demo-diff` contains `.ct-diff-summary` with the text `N changed, A added, R removed`, and the Markdown tab's `pre` holds the full new file.

- [ ] **Step 1: Delegated listener.** At module top level, register one `document.addEventListener('click', …)` for `[data-ct-demo]`. Do nothing else at load (no imports, no fetch). It is idempotent, because the module runs once per full page load and Barba never re-runs it.

- [ ] **Step 2: Start**, `async start(stage)`:
  - If `state` is `loading` or `editing`, return (Review Focus 1).
  - Otherwise set `loading` and disable the button.
  - Append `<link rel=stylesheet href=/cms/content-tools-content.min.css>` once.
  - `await Promise.all([import('/cms/element.js'), import('/cms/markdown.js'), fetch(stage.dataset.src).then(r => { if (!r.ok) throw …; return r.text(); })])`.
  - Parse the result with `MarkdownDocument.parse`. Build the element as the spec's Demo flow step 2 describes, and replace the stage's children with it.
  - After boot, set `el.tools` to `el.editorApp.toolbox().tools()` with `'image'` removed from each group (empty groups dropped).
  - Call `el.start()`, then set `editing`.
  - On any failure: show "Couldn't load the editor. Check your connection and try again." in `#ct-demo-status`, set `error`, re-enable the button, and leave the static render in place (Review Focus 3).

- [ ] **Step 3: Save.**
  - Keep `let generation = 0`. Each built element captures `const mine = ++generation`.
  - Its `ct-saved` handler returns early if `mine !== generation` or `!el.isConnected` (Review Focus 2).
  - Otherwise: `next = doc.update(el.editorApp.regions().body.html())`.
  - Render the Markdown `pre` (`textContent = next`).
  - Render the diff from `hunks(diffLines(doc.source(), next))`: one row per line with the class `ct-diff-{type}`, prefix `' '|'+'|'-'`, and text via `textContent`. Put the summary above it, or "No changes" when `next === doc.source()`.
  - Render the PR card with the fixed names from Global Constraints, the `stats()` `+A −R`, and the same diff.
  - Show the output, set `saved`, `saves++`, and relabel Start to "Edit again". Show Reset.
  - "Edit again" calls `el.start()` on the same element.

- [ ] **Step 4: Reset.** Increment `generation`, rebuild the element from the original `doc` (the same code path as Start, minus the import and fetch), clear and hide the output, and set `editing`.

- [ ] **Step 5: Manual check** (needs the real package):
  - `npm run build`, serve `_site`, and open `/projects/contenttools/`.
  - Press Start, edit paragraph 1, and press the tick. The Diff shows `1 changed, 0 added, 0 removed`.
  - Open `/projects/`, click the ContentTools link (a Barba transition), and press Start: it works.

- [ ] **Step 6: Commit** `✨ Add the ContentTools live demo`

---

### Task 5: Browser tests for the demo

**Files:**
- Create: `test/cms/demo.test.js` (runs under `test:cms`, which serves `_site` on :8080). Copy the `open()` helper and Barba wrapper pattern from `test/cms/edit.test.js`.
- Test: itself.

**Interfaces:**
- Consumes: `window.ctDemo` and the ids from Task 4, plus the sample text from Task 2.

- [ ] **Step 1: Write the tests.** Each one asserts `errors` (from `pageerror`) is `[]`, and that `sessionStorage.length === 0 && localStorage.length === 0` at the end.
  - `a reader loads nothing from /cms/ until Start`: open the page, and assert no request path starts with `/cms/`.
  - `editing one paragraph is a one-line diff`:
    - Press Start and wait for `ctDemo.state === 'editing'`.
    - Change the first paragraph's text by setting the ContentEdit element's content through `editorApp.regions().body.children`, the way the fork's playground drives it.
    - Call `el.stop(true)` and wait for `ctDemo.saves === 1`.
    - Assert `.ct-diff-summary` reads `1 changed, 0 added, 0 removed`.
    - Fetch the source `.md` in the test and assert the Markdown `pre` equals `src.replace(<old first line>, <new first line>)`. The paragraph is wrapped, so only its first source line may change if the edit is in that line; pick an edit that keeps the wrapping. If rc.5 rewraps a changed paragraph to one line, assert instead that exactly the paragraph's lines changed, and record the observed behaviour in the test's comment.
  - `adding a paragraph is only additions`: insert a paragraph after the last block, save, and assert `0 changed, N added, 0 removed` with N ≥ 1.
  - `deleting everything does not crash`: remove all children, save, and assert the summary has `0 added` and the Markdown `pre` still starts with the front matter.
  - `html-looking text stays text`: set a paragraph to `<img src=x onerror="window.pwned=1">`, save, and assert `window.pwned` is undefined and the Markdown `pre`'s `textContent` includes `<img`.
  - `the toolbox has no image tool`: assert `!el.editorApp.toolbox().tools().flat().includes('image')`.
  - `double click on Start gives one editor`: click twice, and assert exactly one `content-tools-editor` and no `ct-error` event.
  - `reset restores the original`: after a save, press Reset and assert the output is hidden and the stage text includes "happy little accidents".
  - `works after a Barba transition`: open `/projects/`, click the ContentTools link, wait for the URL to change, and assert `window.barbaStarted === true`. Press Start and assert the state reaches `editing`.
  - `leaving mid-edit by Barba throws nothing`: start editing, click a nav link, wait for the transition, and assert `errors` is `[]`.
  - `a failed load shows a message`: `page.setRequestInterception(true)`, abort `/cms/markdown.js`, press Start, assert the status text matches `/Couldn't load the editor/`, and assert the button is enabled.

- [ ] **Step 2: Run** `npm run build && npm run test:cms`. Expected: all pass. Where a test fails, fix the code in `static/js/contenttools-demo.js`, not the assertion. The exception is the rewrap case documented above.

- [ ] **Step 3: Run the full suite** `npm test` (builds, then content, html, links, a11y including the new URL, and cms). Expected: green apart from the pre-existing `/reference/` html-validate errors, if CI already tolerates them. Compare with `master`.

- [ ] **Step 4: Commit** `✅ Test the ContentTools demo in the browser`

---

## Finish

- Serve `_site` on a free port 4101–4119 (`npx http-server _site -p <port> -a 0.0.0.0 -c-1 --silent`), screenshot the page before and after a save, and give James `https://dev-<port>.media.jamesjnadeau.com/projects/contenttools/`.
- Report which checks ran here and which only CI can run (Tasks 3–5 without `NODE_AUTH_TOKEN`).
- Push and open a normal (non-draft) PR only when James says to. Write the body to a file and use `--body-file`.
