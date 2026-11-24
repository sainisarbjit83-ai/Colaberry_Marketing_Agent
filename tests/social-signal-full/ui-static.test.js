// UI redesign Phase 1, static checks (no browser): the page shell loads only local files, has no
// inline script or style the CSP would block, and every navigation tab has a registered view.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const PUBLIC = path.resolve(__dirname, '..', '..', 'demos', 'social-signal-discovery-full', 'public');
const html = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const files = walk(PUBLIC);
const read = (f) => fs.readFileSync(f, 'utf8');

test('ui static: every script and stylesheet is a local file that exists', () => {
  const refs = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith('data:'));
  assert.ok(refs.length >= 14, `expected the shell to load its scripts and styles, found ${refs.length}`);
  for (const ref of refs) {
    assert.match(ref, /^\/[\w./-]+$/, `${ref} must be a same-origin path`);
    assert.ok(fs.existsSync(path.join(PUBLIC, ref)), `${ref} is referenced but missing`);
  }
});

test('ui static: no external resources, inline scripts, inline handlers or style attributes', () => {
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/, 'inline <script> would be blocked by the CSP');
  assert.doesNotMatch(html, /\son[a-z]+="/i, 'inline event handlers would be blocked by the CSP');
  assert.doesNotMatch(html, /\sstyle="/i, 'style attributes would be blocked by the CSP');
  assert.doesNotMatch(html, /(?:src|href)="(?:https?:)?\/\//i, 'no externally hosted resource in the page');
  for (const f of files.filter((x) => x.endsWith('.css'))) {
    const css = read(f);
    assert.doesNotMatch(css, /@import|url\(\s*['"]?(?:https?:)?\/\//i, `${path.basename(f)} must not load external CSS or fonts`);
  }
  for (const f of files.filter((x) => x.endsWith('.js'))) {
    assert.doesNotMatch(read(f), /fetch\(\s*['"`]https?:/i, `${path.basename(f)} must not call an external URL`);
  }
});

test('ui static: twelve tabs in four groups, each with a registered view and unique address', () => {
  const groups = [...html.matchAll(/class="nav-group-label"[^>]*>([^<]+)</g)].map((m) => m[1]);
  assert.deepEqual(groups, ['Research', 'Review', 'Test bench', 'System']);
  const tabs = [...html.matchAll(/<a href="#(\w+)" data-view="(\w+)"[^>]*>/g)].map((m) => ({ href: m[1], view: m[2] }));
  assert.equal(tabs.length, 12);
  assert.equal(new Set(tabs.map((t) => t.view)).size, 12, 'every tab has its own address');
  for (const t of tabs) assert.equal(t.href, t.view, `#${t.href} must route to view "${t.view}"`);
  const js = files.filter((x) => x.endsWith('.js')).map(read).join('\n');
  for (const t of tabs) {
    const registered = new RegExp(`SSD\\.views\\.${t.view}\\s*=`).test(js);
    assert.ok(registered, `view "${t.view}" has a tab but is not registered`);
  }
  // The eight original addresses keep working (bookmarks, docs and the walkthrough test use them).
  for (const old of ['overview', 'research', 'trace', 'memory', 'knowledge', 'evaluation', 'guardrails', 'prompt']) {
    assert.ok(tabs.some((t) => t.view === old), `original address #${old} is kept`);
  }
});

test('ui static: dark theme redefines the color tokens, and the shell stays inside the size limits', () => {
  const css = read(path.join(PUBLIC, 'styles.css'));
  assert.match(css, /@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-theme="light"\]\)/);
  assert.match(css, /:root\[data-theme="dark"\]/);
  assert.match(css, /body \{[^}]*background: var\(--bg\)/);
  for (const f of files.filter((x) => /\.(js|css|html)$/.test(x))) {
    const lines = read(f).split('\n').length;
    assert.ok(lines <= 500, `${path.relative(PUBLIC, f)} has ${lines} lines (hard ceiling 500)`);
  }
});
