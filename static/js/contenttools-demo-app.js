// The live demo on /projects/contenttools/ (content/projects/contenttools.pug).
//
// Imported by /js/contenttools-demo.js on the first click of a [data-ct-demo]
// button; that file is the only part every page loads. The editor
// (/cms/element.js), the markdown engine (/cms/markdown.js) and the sample
// post are fetched only when Start is pressed.
//
// Nothing is saved. A save renders what it would have produced, the new
// Markdown file, a diff against the original and a mock pull request, and
// never touches storage, GitHub or window.cmsAuthoring.
// docs/superpowers/specs/2026-12-13-contenttools-demo-page-design.md

import { diffLines, summarize, stats, hunks } from '/js/line-diff.js';

const CONTENT_CSS = '/cms/content-tools-content.min.css';

/** Read by test/cms/demo.test.js. */
const status = { state: 'idle', saves: 0 };
window.ctDemo = status;

// The page the demo is running on. Barba replaces #container, so a stage that
// is no longer connected means the visitor left, and the demo starts over.
let current = null; // {stage, el, doc}
let generation = 0;

const $ = (id) => document.getElementById(id);

function setState(state, message = '') {
  status.state = state;
  const out = $('ct-demo-status');
  if (out) out.textContent = message;
}

function linkContentStyles() {
  if (document.querySelector(`link[href="${CONTENT_CSS}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = CONTENT_CSS;
  document.head.append(link);
}

async function load(stage) {
  const [, { MarkdownDocument }, source] = await Promise.all([
    import('/cms/element.js'),
    import('/cms/markdown.js'),
    fetch(stage.dataset.src).then((r) => {
      if (!r.ok) throw new Error(`${r.status} fetching ${stage.dataset.src}`);
      return r.text();
    }),
  ]);
  return MarkdownDocument.parse(source);
}

/** Builds a fresh editor over `doc` in `stage` and starts it. */
function mount(stage, doc) {
  const mine = ++generation;
  const el = document.createElement('content-tools-editor');
  el.setAttribute('mode', 'markdown');
  el.setAttribute('regions', '[data-editable]');
  el.setAttribute('naming-prop', 'data-name');
  // The built-in switch: the green tick that saves and the cross that cancels
  // are what a real author presses, so the demo uses them too.
  el.setAttribute('ignition', '');
  // Nothing here is ever saved, so leaving mid-edit loses nothing a real
  // save would have kept: no "leave this page?" prompt.
  el.unsavedTest = () => false;
  const region = document.createElement('div');
  region.dataset.editable = '';
  region.dataset.name = 'body';
  region.innerHTML = doc.toHTML(); // the sample post: our own file, not visitor input
  el.append(region);

  el.addEventListener('ct-saved', () => {
    // A Reset or leaving the page disconnects the element, which saves; that
    // save belongs to an editor nobody is looking at any more.
    if (mine !== generation || !el.isConnected) return;
    render(doc, el.editorApp.regions().body.html());
  });
  el.addEventListener('ct-started', () => {
    // Also fires when the visitor uses the switch's pencil instead of our button.
    if (mine !== generation || !el.isConnected) return;
    el.editorApp.ignition()?.state('editing');
    setState('editing');
    editingButtons();
  });
  el.addEventListener('ct-stopped', () => {
    if (mine !== generation || !el.isConnected) return;
    if (status.state === 'editing') setState('stopped'); // cancelled with the cross
    startButton().textContent = 'Edit again';
    startButton().disabled = false;
  });

  stage.replaceChildren(el);

  // Barba's entrance animation (animate.css, fill-mode both) leaves a
  // transform on the page container, which would make the editor's
  // position: fixed controls (toolbox, switch) scroll with the page instead of
  // staying in the window. Drop the fill, not the animation: Barba's leave
  // transition waits for an animationend on this element.
  const container = stage.closest('[data-barba="container"]');
  if (container) {
    container.style.animationFillMode = 'none';
    // A visitor fast enough to press Start mid-entrance: end it now.
    for (const animation of container.getAnimations()) animation.finish();
  }

  // The switch's default corner (top left) is under this site's fixed header;
  // move it just below the header.
  el.adoptStyles('.ct-widget.ct-ignition { top: 96px; }');

  // No image tool: it needs an uploader, and a blob: URL in the Markdown
  // would be a lie about what a save produces.
  const tools = el.editorApp.toolbox().tools()
    .map((group) => group.filter((tool) => tool !== 'image'))
    .filter((group) => group.length);
  el.tools = tools;

  begin(el);
  current = { stage, el, doc };
  setState('editing');
  editingButtons();
  resetButton().hidden = false;
}

const startButton = () => document.querySelector('[data-ct-demo="start"]');
const resetButton = () => document.querySelector('[data-ct-demo="reset"]');

/** While editing, the page button saves. The switch's tick and cross are
 *  plain divs a keyboard can't reach, so this is the keyboard's way out. */
function editingButtons() {
  startButton().textContent = 'Save';
  startButton().disabled = false;
}

/** Starts editing. Starting from code, not the pencil, leaves the switch
 *  showing the pencil; put it in its editing state so the tick and cross
 *  are there to press. */
function begin(el) {
  el.start();
  el.editorApp.ignition()?.state('editing');
}

async function start() {
  const stage = $('ct-demo-stage');
  if (!stage) return;
  if (current && !current.stage.isConnected) current = null;

  if (current) {
    if (current.el.editorApp.isEditing()) {
      current.el.stop(true); // Save
    } else {
      // Edit again, on the same element, so the next save is still compared
      // with the original file.
      begin(current.el);
      setState('editing');
      editingButtons();
    }
    return;
  }
  if (stage.dataset.loading) return; // a second click while the first loads

  stage.dataset.loading = 'true';
  setState('loading', 'Loading the editor…');
  startButton().disabled = true;
  try {
    linkContentStyles();
    const doc = await load(stage);
    if (!stage.isConnected) return; // left while it loaded
    mount(stage, doc);
  } catch (error) {
    console.error('ContentTools demo:', error);
    setState('error', "Couldn't load the editor. Check your connection and try again.");
    startButton().disabled = false;
  } finally {
    delete stage.dataset.loading;
  }
}

function reset() {
  if (!current || !current.stage.isConnected) return;
  const { stage, doc } = current;
  current = null;
  $('ct-demo-output').hidden = true;
  for (const id of ['ct-demo-markdown', 'ct-demo-diff', 'ct-demo-pr', 'ct-demo-summary']) {
    $(id).replaceChildren();
  }
  startButton().textContent = 'Start editing';
  mount(stage, doc);
}

function row(type, text) {
  const span = document.createElement('span');
  span.className = `ct-diff-${type}`;
  const prefix = { same: ' ', add: '+', del: '-', hunk: '' }[type];
  span.textContent = prefix + text;
  return span;
}

function diffBlock(blocks) {
  const pre = document.createElement('pre');
  pre.className = 'ct-diff';
  for (const h of blocks) {
    pre.append(row('hunk', h.header));
    for (const line of h.lines) pre.append(row(line.type, line.text));
  }
  return pre;
}

function render(doc, html) {
  const source = doc.source();
  const next = doc.update(html);
  const ops = diffLines(source, next);
  const blocks = hunks(ops);

  $('ct-demo-markdown').textContent = next;

  const { changed, added, removed } = summarize(ops);
  $('ct-demo-summary').textContent = next === source
    ? 'No changes'
    : `${changed} changed, ${added} added, ${removed} removed`;
  $('ct-demo-diff').replaceChildren(diffBlock(blocks));

  const raw = stats(ops);
  $('ct-demo-pr-added').textContent = `+${raw.added}`;
  $('ct-demo-pr-removed').textContent = `−${raw.removed}`;
  $('ct-demo-pr').replaceChildren(diffBlock(blocks));

  $('ct-demo-output').hidden = false;
  status.saves++;
  setState('saved', 'Saved, in your browser only. See what it produced below.');
}

/** Runs one [data-ct-demo] button's action. */
export function handle(action) {
  if (action === 'start') return start();
  if (action === 'reset') return reset();
}
