// Data for /projects/contenttools/ (contenttools.pug).
//
// The demo's sample post is one Markdown file under static/, served as-is at
// `src` and fetched by the editor when a visitor presses Start
// (static/js/contenttools-demo.js). Its first view is rendered here from the
// same file at build time, so the two can't drift apart.
import fs from 'node:fs';
import MarkdownIt from 'markdown-it';

const src = '/files/contenttools-demo/happy-little-post.md';
const file = new URL('../../static/files/contenttools-demo/happy-little-post.md', import.meta.url);

// Front matter is the editor's to keep, not the page's to show.
const body = fs.readFileSync(file, 'utf8').replace(/^---\n[\s\S]*?\n---\n/, '');

export default {
    ctDemo: {
        src,
        html: new MarkdownIt().render(body),
    },
};
