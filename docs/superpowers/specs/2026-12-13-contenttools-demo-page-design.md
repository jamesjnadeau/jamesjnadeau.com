# ContentTools project page with a live demo

Status: draft for James's review (2026-12-13)

## Intent

A new page on jamesjnadeau.com about James's fork of ContentTools
(<https://github.com/jamesjnadeau/ContentTools>, `@jamesjnadeau/content-tools`
2.0.0-rc.5). It has a write-up in the same voice as the other project pages,
followed by a live demo that shows what makes the fork different from the
editor it was forked from. A visitor presses a button, edits a short sample
post in place, saves, and sees what the save would have produced: the new
Markdown file, a line diff against the original, and the pull request it
would have opened. Nothing is saved or sent anywhere.

The point is the fork's central claim: **editing one paragraph produces a
one-line diff**, because blocks nobody touched are copied back from the
original bytes. A visitor should be able to see that for themselves in under
a minute.

## Goals

- A projects page at `/projects/contenttools/`, linked from the
  **Examples/Misc/HackVT** list on `/projects/` (`content/projects/index.pug`).
- A write-up in James's voice (see Design → Page for his points): why he
  forked it, how (LLM-assisted migration), what changed, what he thinks of
  it, and the honest caveat about the git workflow. Links to the repo.
- The demo, below the write-up:
  - **Start editing** loads the editor and makes the sample post editable,
    using the markdown-mode toolbox.
  - **Save** (the editor's own save/stop control) shows three tabs:
    **Markdown** (the full new file), **Diff** (a line diff against the
    original, with a "N lines changed" summary) and **Pull request** (a mock
    card, below).
  - **Reset** puts the original post back and clears the output.
  - Saving more than once is allowed. Each save is diffed against the
    original file, so the diff is cumulative.
  - A visible line saying nothing is saved and nothing leaves the browser.
- A reader who never presses the button downloads none of the editor.

## Non-goals

- No real save, no GitHub calls, no sign-in, nothing in
  `sessionStorage`/`localStorage`.
- No image uploads (see the calls below).
- Not a showcase of every markdown construct. The fork's playground already
  covers read-only blocks, shortcodes, and so on.
- No changes to the site's in-page authoring editor (`static/cms/boot.js`,
  `edit.js`).

## Anti-goals (would be a failure even if it works)

- The demo makes the site think the visitor is an author: anything that sets
  `window.cmsAuthoring`, writes a ContentTools token, or brings up the real
  authoring bar.
- A visitor who never presses the button pays for the editor (bundle size,
  layout shift, console errors).
- The diff misreports. For example, a naive index-by-index line comparison
  lights up every line after an inserted paragraph, which undercuts the very
  claim being demonstrated.
- The mock PR card looks like a real PR was opened.

## Constraints (found in recon)

- **The authoring editor can't be the demo.** The site's in-page surface
  (`edit.js` via `static/cms/boot.js`) only offers the pencil when a token is
  present. Even with `?cms-edit`, editing needs a GitHub token. The demo
  therefore uses the package's public pieces instead:
  - `dist/element.js`: `<content-tools-editor mode="markdown">`
    (docs/element.md, docs/markdown-mode.md in the fork).
  - `dist/markdown.js`: `MarkdownDocument.parse(source)`, `doc.toHTML()`,
    `doc.update(html)` → the new file, with untouched blocks byte-identical.
    About 97 kB gzipped.
  - The fork's `playground/markdown.html` already wires these together (it
    is not in the published package; use it as reference only).
- **One editor per page.** `EditorApp`/`ContentEdit.Root` are singletons; a
  second editor goes inert with `ct-error`. A Markdown page in
  `content/projects/` gets `cmsEntry`, and for a signed-in author `main.pug`
  loads `boot.js` → `edit.js` on it. **So this page is Pug**
  (`content/projects/contenttools.pug`), which never gets `cmsEntry`. The
  cost: James edits this page's words through `/admin/pug/`
  (`projects-pug`), not in place.
- **Assets.** `.eleventy.js` currently copies only `edit.js`, `shell.js`,
  `chunks/`, `images/` and `content-tools-content.min.css` from
  `node_modules/@jamesjnadeau/content-tools/dist` into `/cms/`. Add
  `element.js` and `markdown.js`. Their lazy chunks should already be in
  `dist/chunks/`. **Unverified:** the sandbox has no `read:packages` token,
  only a stub package. The builder must confirm against the real package
  which files `element.js`/`markdown.js` import (chunks, chrome CSS, images)
  and copy exactly those.
- **Barba.** `main.pug` runs Barba page transitions for non-authors and swaps
  `#container` without a page load, so a `<script>` inside the page body does
  not run when the visitor arrives by clicking a link. The demo must work
  both on a direct load and after a Barba transition.
- **PurgeCSS** runs in production builds. Any class that exists only in
  JS-built markup (diff lines, tab states) must survive. Either keep it in the
  page's markup, or skip/safelist it the way `skippedContentGlobs` does for
  `_site/cms/**`.
- **Front matter**: lower-case keys, a unique, non-placeholder `description:`,
  quoted if it contains `: ` (AGENT.md).
- **No CDN scripts** (`test:content` asserts this). Everything comes from
  `node_modules` via passthrough.
- The library writes its editor chrome into the element's shadow root.
  Content styles come from `content-tools-content.min.css`. The site already
  copies it, but no reader-facing page links it, so the demo has to link it
  itself (see Demo flow).

## Approaches considered

- **A. Self-contained demo on the page using `element.js` + `markdown.js`
  (chosen).** Uses only the package's public API, nothing pretends anyone
  is signed in, and nothing loads until the button is pressed. It shows the
  editor and the Markdown/diff engine, not the real Submit bar.
- B. Run the real in-page editor (`edit.js`) against a fake GitHub. Rejected:
  the bar only appears with a token in the tab, which would make the site
  treat the visitor as an author everywhere, and it depends on internals
  that can change between release candidates.
- C. Embed the fork's playground in an iframe. Rejected: it isn't in the
  published package, so it would have to be built from the fork and
  vendored, and it looks like a developer test page rather than the site.

James picked A.

## Design

### Page

`content/projects/contenttools.pug`, `layouts/main.pug`, front matter
`title`, `description`. Short `h1` ("ContentTools 2" or similar). Write-up
first, then a `Try it` section with the demo. Content is written in James's
voice (casual, first person, short paragraphs, like
`content/projects/speak_and_spell.md`).

**What the write-up says (James, 2026-12-13, in his words):**

> I loved this editor, but the fact that it was written in coffee script and
> didn't seem to be supported anymore made it difficult for me to use with
> projects for others. I saw an opportunity to use LLM assisted development
> to migrate this project to more modern tools. I find this UI/UX to be
> excellent, and I love using it to edit pages and content. It does take a
> bit for others to get used to this type of workflow with git involved.

Build the write-up around those points, in this order:

1. Why: he loved the editor, but it was CoffeeScript and unmaintained, so he
   couldn't use it on projects for other people.
2. How: he migrated it to modern tools with LLM-assisted development.
3. What changed: from the fork's README. Use only facts from it:
   TypeScript/ES modules/Vite, markdown mode with byte-preserving saves, a
   git-backed CMS where a save becomes a pull request, editing on the
   published page, rc.5 status.
4. What he thinks: the UI/UX is excellent and he loves using it, including
   on this site (`/admin/`) and vermont-football-officials.org (link to `/projects/vermont-football-officials.org/`,
   merged in #118).
5. The honest caveat: the git workflow takes others a while to get used to.
   That leads into the demo: "here's what a save turns into".

His sentences can be lightly edited for flow, but keep his claims and don't
add new opinions. No `[FILL IN]` markers are needed; the PR is a normal
(non-draft) PR for his review.

### Sample post

Decided by James: **a short made-up sample post**, with filler text from
<https://www.bobrosslipsum.com/> (Bob Ross quotes). The explanatory text
around the demo is normal prose, not lipsum.

A real Markdown file, served as-is: `static/files/contenttools-demo/happy-little-post.md`
(passthrough → `/files/contenttools-demo/happy-little-post.md`, fetched when
the button is pressed). It lives outside `content/`, so Eleventy never treats
it as a page or a CMS entry. Roughly:

```markdown
---
title: A Happy Little Post
date: 2026-12-13
---

## We don't make mistakes

We don't make mistakes, we just have **happy little accidents**. Just go
out and talk to a tree. Make friends with it.

## What you need

- A few tools
- A little instruction
- A vision in your mind

> You need the dark in order to show the light.

It's so important to do something every day that will make *you* happy.
Read more at [bobrosslipsum.com](https://www.bobrosslipsum.com/).
```

It should cover the constructs a visitor is likely to touch: headings,
paragraphs with bold/italic/link, a list, and a blockquote. At least one
untouched paragraph is wrapped across 2–3 source lines, so the diff shows
that an untouched wrapped paragraph is preserved. The text by the button
suggests a first edit, e.g. "change a word in the first paragraph, then press
the tick". That way the one-line diff is something the visitor is told to
look for, not a lucky outcome. The builder fixes the exact file in the plan.

### Demo flow

1. Before anything loads, the page shows the sample post rendered as static
   HTML, plus **Start editing** and the "nothing is saved" note. That HTML is
   **generated at build time from the same `.md` file**, using Eleventy's own
   Markdown rendering (e.g. its Render plugin's `renderFile`; markdown-it ships
   inside Eleventy, and the site has no direct markdown dependency). Never
   hand-copied, so it cannot drift from the file. Hold the container's height
   during the swap so there is no layout shift.
2. **Start editing**:
   - Inject `<link rel="stylesheet" href="/cms/content-tools-content.min.css">`
     once. The element puts only the editor chrome in its shadow root; the
     host page must link the content stylesheet (docs/element.md). Doing it
     here keeps it off readers.
   - Dynamic `import('/cms/element.js')` and `import('/cms/markdown.js')`.
   - Fetch the `.md` and run `MarkdownDocument.parse` on it.
   - Build `<content-tools-editor mode="markdown" regions="[data-editable]"
     naming-prop="data-name">` with `<div data-editable data-name="body">` +
     `doc.toHTML()` inside.
   - Swap it in and call `editor.start()`.
   - Show a loading state, and show a visible message if an import or the
     fetch fails.
3. **Saving.** The toolbox's own confirm (tick) is Save. It stops editing and
   fires `ct-saved`. The page button then reads **Edit again**, which calls
   `start()` on the same element, so the next save is still diffed against
   the original file. The element stays mounted between saves; don't use
   `ignition`, because the page button is the one affordance. On every
   `ct-saved`, including passive or empty ones (an empty `regions` is
   normal), read the whole region's HTML
   (`editor.editorApp.regions().body.html()`, as the playground does), compute
   `next = doc.update(html)`, and render the three tabs. If `next ===
   doc.source()`, say "No changes".
4. **Reset**: tear the element down and rebuild it from the original source.
   Disconnecting the element saves (docs/element.md), so ignore any
   `ct-saved` from an element that is no longer current (a generation
   counter). The same applies when the visitor navigates away mid-edit.
   Clear the output.

### Wiring and Barba

The demo code is an ES module, `static/js/contenttools-demo.js`, served as
`/js/contenttools-demo.js`. `main.pug` loads it on every page with
`type=module`. It is a few hundred bytes: one delegated click listener on
`document` for `[data-ct-demo]` buttons, and nothing else until a click. The
listener survives Barba swaps and works on a direct load. Everything heavy is
`import()`ed after the click. Run one test both ways: a direct load, and an
arrival by Barba transition (`test/cms/edit.test.js` already wraps
`barba.init`). `?cms-edit` on this page turns Barba off and loads nothing
else, because the page has no `cmsEntry`/`cmsStarter`; the demo should still
work there.

### Diff

A real line diff (LCS/Myers) between `doc.source()` and `next`, written as a
plain ES module, `static/js/line-diff.js`, with no new dependency. It is
importable by the demo and by `node:test`.

- **Style:** unified, with `-`/`+` lines and 3 lines of context.
- **Summary line:** "N changed, A added, R removed". A run of k removed lines
  next to m added lines counts as min(k, m) changed, and the rest as added or
  removed. A difference only in the trailing newline counts as a change.
- **PR card:** shows raw `+added −removed`, the way GitHub does, so its
  numbers can differ from the summary.
- Inserting a paragraph shows only added lines.

### Pull request tab (mock)

A card labelled as an illustration, e.g. "If this were a real site, Submit
would open this pull request". It shows:

- branch `cms/demo/happy-little-post` (the fork's real naming,
  `cms/<collection>/<slug>`, docs/cms.md)
- base `master`
- label `cms/in-review` (the fork's real review labels)
- title "Update happy-little-post"
- file `content/demo/happy-little-post.md` with `+N −M`
- the same diff

No link to GitHub and nothing that looks clickable as a real PR.

### Toolbox

Markdown mode's toolbox (17 tools: alignment and video are already removed by
the profile), **minus `image`**: the image tool needs an uploader, and a
`blob:` URL in the Markdown would be misleading. Do it at runtime: read the
default layout from `el.editorApp.toolbox().tools()`, remove `'image'`, and
set it via `el.tools`. Don't hardcode the tool ids.

### The mock file path

`content/demo/happy-little-post.md` and collection `demo` are display text
only. They are not a real CMS collection, so nothing is registered in
`static/cms-config.yml`. Leave a comment saying so, so nobody "fixes" it
into one.

## Calls the assistant made (James can overrule)

- The page is Pug, not Markdown (the one-editor rule), so it isn't editable
  in place.
- The sample is a file under `static/files/contenttools-demo/`, fetched at
  runtime, not inlined.
- No image tool in the demo.
- The diff is our own small function; no new dependency.
- The mock PR uses the fork's real branch and label names, with collection
  `demo`.
- A tiny delegated-click module loaded on every page handles Barba, instead
  of a script inside the page.
- The static first view is rendered at build time from the same `.md` file.
- Save = the toolbox tick; **Edit again** restarts on the same element.
- The content stylesheet is linked on Start, not on page load.
- Link text on `/projects/`: "ContentTools 2", href `/projects/contenttools/`.

## Testing

- `npm run build`, `test:content`, `test:html`, `test:links` as usual. Add
  `/projects/contenttools/` to `test/urls.json` so a11y and Lighthouse scan it.
- A Puppeteer test in `test/cms/` (it already drives the editor):
  - Load the page and press Start.
  - Change the first paragraph, either through the editor API as the
    playground does or with dispatched input events, since raw typing into a
    contenteditable is flaky.
  - Save. Assert the diff has exactly one changed line, and that the Markdown
    tab equals the fetched `.md` with `String.replace` applied to that line
    (not a hand-written expected string).
  - Insert a paragraph and assert the diff shows only additions.
  - Assert `image` is not in the toolbox.
  - Press Reset and assert the original is back.
  - Run it once on a direct load and once after a Barba transition.
- Check against the real package that every file `element.js` and
  `markdown.js` import exists in `_site/cms/` (a `test:content` output test).
  The first plan task is inspecting `dist/` for those imports, plus any font
  or `images/` references.
- A unit test for `static/js/line-diff.js` in `test/content/` (`node:test`).
  It has no package dependency, so it runs in the sandbox, and it should be
  written first.
- An assertion (output test) that the page HTML does not reference
  `/cms/element.js` or `/cms/markdown.js` in a `<script src>` that runs at
  load, so readers pay nothing.
- These need the real package (`NODE_AUTH_TOKEN`). In the sandbox they can't
  run, so CI is the check.

## Left to the builder

- The exact assets `element.js`/`markdown.js` need, from the real package.
- The Barba mechanism.
- Markup and styling of the tabs and diff (Bootstrap 5 classes, matching the
  site).
- Final wording of the write-up, kept to facts from the fork's docs.
