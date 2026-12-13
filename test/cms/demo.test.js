// The live demo on /projects/contenttools/ (static/js/contenttools-demo*.js),
// driven in a real browser the way a visitor uses it: press Start, type, press
// the switch's green tick. Expects a server at TEST_BASE_URL (see `test:cms`).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';

const BASE = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:8080';
const PAGE = '/projects/contenttools/';
const SAMPLE = '/files/contenttools-demo/happy-little-post.md';

const browser = await puppeteer.launch({
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
after(() => browser.close());

async function open(path, { intercept } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  // Records whether the page started Barba (as in edit.test.js), and every
  // ct-error the editor raises.
  await page.evaluateOnNewDocument(() => {
    let barba;
    Object.defineProperty(window, 'barba', {
      configurable: true,
      get: () => barba,
      set(value) {
        const init = value.init;
        value.init = function (...args) {
          window.barbaStarted = true;
          return init.apply(this, args);
        };
        barba = value;
      },
    });
    window.ctErrors = [];
    document.addEventListener('ct-error', (e) => window.ctErrors.push(e.detail));
  });
  if (intercept) {
    await page.setRequestInterception(true);
    page.on('request', (r) => (intercept(new URL(r.url()).pathname) ? r.abort() : r.continue()));
  }
  const requests = [];
  const errors = [];
  page.on('request', (r) => requests.push(new URL(r.url()).pathname));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + path, { waitUntil: 'networkidle0' });
  return { page, requests, errors };
}

const state = (page) => page.evaluate(() => window.ctDemo?.state);
const waitState = (page, s) => page.waitForFunction((want) => window.ctDemo?.state === want, { timeout: 15000 }, s);

async function startEditing(page) {
  await page.click('[data-ct-demo="start"]');
  // window.ctDemo outlives a Barba swap, so also wait for this page's editor.
  await page.waitForFunction(() => window.ctDemo?.state === 'editing'
    && document.querySelector('#ct-demo-stage content-tools-editor'), { timeout: 15000 });
}

/** Clicks into block `index` of the editable region, at its start or end. */
async function caretIn(page, index, where = 'start') {
  const box = await page.evaluate((i) => {
    const el = document.querySelector('content-tools-editor [data-editable]').children[i];
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = el.getBoundingClientRect();
    return { x: r.left + 3, y: r.top + 10 };
  }, index);
  await page.mouse.click(box.x, box.y);
  // Control: Home/End alone stop at the visual line, not the paragraph.
  await page.keyboard.down('Control');
  await page.keyboard.press(where === 'start' ? 'Home' : 'End');
  await page.keyboard.up('Control');
}

/** Presses the switch's green tick, as a visitor would, and waits for the save. */
async function tick(page) {
  const saves = await page.evaluate(() => window.ctDemo.saves);
  const button = await page.evaluateHandle(() => document.querySelector('content-tools-editor')
    .shadowRoot.querySelector('.ct-ignition__button--confirm'));
  await button.click();
  await page.waitForFunction((n) => window.ctDemo.saves > n, { timeout: 10000 }, saves);
}

const text = (page, id) => page.$eval(`#${id}`, (e) => e.textContent);

async function clean(page, errors) {
  assert.deepEqual(errors, []);
  assert.deepEqual(await page.evaluate(() => window.ctErrors), []);
  assert.deepEqual(await page.evaluate(() => [sessionStorage.length, localStorage.length]), [0, 0],
    'the demo must not write to storage');
  assert.equal(await page.evaluate(() => window.cmsAuthoring), false);
}

test('a reader loads nothing from /cms/ until Start', async () => {
  const { page, requests, errors } = await open(PAGE);
  try {
    assert.deepEqual(requests.filter((p) => p.startsWith('/cms/')), []);
    assert.equal(requests.includes('/js/contenttools-demo-app.js'), false);
    assert.equal(await page.$('content-tools-editor'), null);
    await clean(page, errors);
  } finally {
    await page.close();
  }
});

test('editing one paragraph is a one-line diff', async () => {
  const { page, errors } = await open(PAGE);
  try {
    await startEditing(page);
    await caretIn(page, 1);
    await page.keyboard.type('Honestly, ');
    await tick(page);

    assert.equal(await text(page, 'ct-demo-summary'), '1 changed, 0 added, 0 removed');
    const src = await page.evaluate((u) => fetch(u).then((r) => r.text()), SAMPLE);
    assert.equal(await text(page, 'ct-demo-markdown'),
      src.replace("We don't make mistakes, we just", "Honestly, We don't make mistakes, we just"));
    assert.equal(await text(page, 'ct-demo-pr-added'), '+1');
    assert.equal(await text(page, 'ct-demo-pr-removed'), '−1');
    assert.equal(await page.$eval('#ct-demo-output', (e) => e.hidden), false);
    await clean(page, errors);
  } finally {
    await page.close();
  }
});

test('adding a paragraph is only additions', async () => {
  const { page, errors } = await open(PAGE);
  try {
    await startEditing(page);
    const last = await page.$eval('content-tools-editor [data-editable]', (r) => r.children.length - 1);
    await caretIn(page, last, 'end');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Happy painting, my friends.');
    await tick(page);

    assert.match(await text(page, 'ct-demo-summary'), /^0 changed, [1-9]\d* added, 0 removed$/);
    assert.match(await text(page, 'ct-demo-markdown'), /\n\nHappy painting, my friends\.\n$/);
    await clean(page, errors);
  } finally {
    await page.close();
  }
});

test('saving again is still compared with the original file', async () => {
  const { page, errors } = await open(PAGE);
  try {
    await startEditing(page);
    await caretIn(page, 1);
    await page.keyboard.type('Honestly, ');
    await tick(page);
    assert.equal(await page.$eval('[data-ct-demo="start"]', (b) => b.textContent), 'Edit again');

    await page.click('[data-ct-demo="start"]');
    await waitState(page, 'editing');
    await caretIn(page, 0, 'end');
    await page.keyboard.type('!');
    await tick(page);
    assert.equal(await text(page, 'ct-demo-summary'), '2 changed, 0 added, 0 removed');
    await clean(page, errors);
  } finally {
    await page.close();
  }
});

test('deleting everything does not crash', async () => {
  const { page, errors } = await open(PAGE);
  try {
    await startEditing(page);
    await page.evaluate(() => {
      const region = document.querySelector('content-tools-editor').editorApp.regions().body;
      for (const child of region.children.slice()) region.detach(child);
    });
    await tick(page);
    assert.match(await text(page, 'ct-demo-summary'), /^0 changed, 0 added, [1-9]\d* removed$/);
    assert.match(await text(page, 'ct-demo-markdown'), /^---\ntitle: A Happy Little Post\n/);
    await clean(page, errors);
  } finally {
    await page.close();
  }
});

test('html-looking text stays text', async () => {
  const { page, errors } = await open(PAGE);
  try {
    await startEditing(page);
    await caretIn(page, 1);
    await page.keyboard.type('<img src=x onerror="window.pwned=1"> ');
    await tick(page);
    assert.equal(await page.evaluate(() => window.pwned), undefined);
    assert.equal(await page.$('#ct-demo-output img, #ct-demo-diff img'), null);
    assert.match(await text(page, 'ct-demo-markdown'), /img src=x onerror/);
    await clean(page, errors);
  } finally {
    await page.close();
  }
});

test('the toolbox has no image tool', async () => {
  const { page, errors } = await open(PAGE);
  try {
    await startEditing(page);
    const tools = await page.evaluate(() => document.querySelector('content-tools-editor')
      .editorApp.toolbox().tools().flat());
    assert.ok(tools.includes('bold'));
    assert.equal(tools.includes('image'), false);
    await clean(page, errors);
  } finally {
    await page.close();
  }
});

test('a double click on Start gives one editor', async () => {
  const { page, errors } = await open(PAGE);
  try {
    await page.click('[data-ct-demo="start"]', { clickCount: 1 });
    await page.evaluate(() => document.querySelector('[data-ct-demo="start"]').click());
    await waitState(page, 'editing');
    assert.equal(await page.$$eval('content-tools-editor', (els) => els.length), 1);
    await clean(page, errors);
  } finally {
    await page.close();
  }
});

test('reset restores the original', async () => {
  const { page, errors } = await open(PAGE);
  try {
    await startEditing(page);
    await caretIn(page, 1);
    await page.keyboard.type('Honestly, ');
    await tick(page);
    await page.click('[data-ct-demo="reset"]');
    await waitState(page, 'editing');
    assert.equal(await page.$eval('#ct-demo-output', (e) => e.hidden), true);
    const stage = await text(page, 'ct-demo-stage');
    assert.match(stage, /happy little accidents/);
    assert.doesNotMatch(stage, /Honestly/);
    assert.equal(await page.$$eval('content-tools-editor', (els) => els.length), 1);
    await clean(page, errors);
  } finally {
    await page.close();
  }
});

test('works after a Barba transition', async () => {
  const { page, errors } = await open('/projects/');
  try {
    assert.equal(await page.evaluate(() => window.barbaStarted), true);
    await page.click(`a[href="${PAGE}"]`);
    await page.waitForSelector('#ct-demo [data-ct-demo="start"]', { timeout: 10000 });
    await page.waitForFunction((p) => location.pathname === p, {}, PAGE);
    await startEditing(page);
    await caretIn(page, 1);
    await page.keyboard.type('Honestly, ');
    await tick(page);
    assert.equal(await text(page, 'ct-demo-summary'), '1 changed, 0 added, 0 removed');
    await clean(page, errors);
  } finally {
    await page.close();
  }
});

test('leaving mid-edit by Barba throws nothing, and the demo starts over on return', async () => {
  const { page, errors } = await open(PAGE);
  try {
    await startEditing(page);
    await caretIn(page, 1);
    await page.keyboard.type('Honestly, ');
    // The header hides on scroll (headroom), so click the nav link the way
    // Barba sees any click, rather than at a point on screen.
    await page.evaluate(() => document.querySelector('a.nav-link[href="/projects/"]').click());
    await page.waitForFunction(() => location.pathname === '/projects/' && !document.getElementById('ct-demo')
      && document.querySelectorAll('[data-barba="container"]').length === 1, { timeout: 10000 });
    // Barba ignores clicks while its enter animation is still running.
    await new Promise((r) => setTimeout(r, 1000));
    await page.evaluate((p) => document.querySelector(`a[href="${p}"]`).click(), PAGE);
    await page.waitForSelector('#ct-demo [data-ct-demo="start"]', { timeout: 10000 });
    await startEditing(page);
    assert.equal(await page.$$eval('content-tools-editor', (els) => els.length), 1);
    await clean(page, errors);
  } finally {
    await page.close();
  }
});

test('a failed load shows a message and the button works again', async () => {
  const { page, errors } = await open(PAGE, { intercept: (p) => p === '/cms/markdown.js' });
  try {
    await page.click('[data-ct-demo="start"]');
    await waitState(page, 'error');
    assert.match(await text(page, 'ct-demo-status'), /Couldn't load the editor/);
    assert.equal(await page.$eval('[data-ct-demo="start"]', (b) => b.disabled), false);
    assert.equal(await page.$('content-tools-editor'), null);
    assert.match(await text(page, 'ct-demo-stage'), /happy little accidents/, 'the static post stays');
    // The failed import is logged by the demo, not thrown at the page.
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

// The switch's tick and cross are plain divs, so the page button is how a
// keyboard user saves.
test('a keyboard user can save with the page button', async () => {
  const { page, errors } = await open(PAGE);
  try {
    await startEditing(page);
    assert.equal(await page.$eval('[data-ct-demo="start"]', (b) => [b.textContent, b.disabled].join()), 'Save,false');
    await caretIn(page, 1);
    await page.keyboard.type('Honestly, ');
    await page.focus('[data-ct-demo="start"]');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.ctDemo.saves === 1, { timeout: 10000 });
    assert.equal(await text(page, 'ct-demo-summary'), '1 changed, 0 added, 0 removed');
    assert.equal(await page.$eval('[data-ct-demo="start"]', (b) => b.textContent), 'Edit again');
    await clean(page, errors);
  } finally {
    await page.close();
  }
});

// The page's #container keeps the transform its entrance animation left,
// which would pin the editor's fixed-position controls to it instead of the
// window.
test('the switch stays on screen while the page scrolls', async () => {
  const { page, errors } = await open(PAGE);
  try {
    await startEditing(page);
    for (const y of [0, 100000]) {
      await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
      const inView = await page.evaluate(() => {
        const r = document.querySelector('content-tools-editor').shadowRoot
          .querySelector('.ct-ignition__button--confirm').getBoundingClientRect();
        return r.top >= 0 && r.bottom <= window.innerHeight;
      });
      assert.equal(inView, true, `tick off screen at scrollY=${y}`);
    }
    await clean(page, errors);
  } finally {
    await page.close();
  }
});
