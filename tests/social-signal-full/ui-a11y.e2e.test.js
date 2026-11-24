// UI redesign Phase 6: accessibility and layout audit of every screen in headless Edge, with real
// data, at 1440px and 390px: one h1 and no skipped heading levels, named form controls and buttons,
// no duplicate ids, landmarks, no stray null/undefined text, no horizontal scroll, visible keyboard
// focus, reduced motion honored, and the capability statements present.
// Set SSD_SCREENSHOT_DIR to save a screenshot of every screen at both widths.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startServer, launchBrowser, edgeAvailable, call } = require('./e2e-helpers');

const js = (s) => JSON.stringify(s);
const count = (sel) => `document.querySelectorAll(${js(sel)}).length`;
const TABS = ['overview', 'research', 'live', 'results', 'review', 'memory', 'knowledge', 'scenarios', 'evaluation', 'trace', 'guardrails', 'prompt'];

// Runs inside the page; returns a list of problems found on the current screen.
const AUDIT = `(() => {
  const issues = [];
  const vis = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(vis);
  const h1 = hs.filter((x) => x.tagName === 'H1').length;
  if (h1 !== 1) issues.push('h1 count ' + h1);
  let prev = 0;
  for (const x of hs) { const l = Number(x.tagName[1]); if (prev && l > prev + 1) issues.push('heading skip h' + prev + ' to h' + l + ': ' + x.textContent.trim().slice(0, 40)); prev = l; }
  const byId = (id) => id && document.getElementById(id);
  const name = (el) => (el.getAttribute('aria-label') || '').trim()
    || (el.getAttribute('aria-labelledby') ? (byId(el.getAttribute('aria-labelledby')) || {}).textContent || '' : '').trim()
    || (el.id ? ((document.querySelector('label[for="' + CSS.escape(el.id) + '"]') || {}).textContent || '') : '').trim()
    || ((el.closest('label') || {}).textContent || '').trim();
  for (const el of [...document.querySelectorAll('input, select, textarea')].filter(vis)) if (!name(el)) issues.push('unnamed control: ' + el.outerHTML.slice(0, 90));
  for (const el of [...document.querySelectorAll('button, a[href]')].filter(vis)) if (!(el.textContent.trim() || el.getAttribute('aria-label'))) issues.push('unnamed ' + el.tagName + ': ' + el.outerHTML.slice(0, 90));
  const ids = [...document.querySelectorAll('[id]')].map((x) => x.id);
  const dup = [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];
  if (dup.length) issues.push('duplicate ids: ' + dup.join(', '));
  if (!document.querySelector('header') || !document.querySelector('nav') || !document.querySelector('main')) issues.push('landmark missing');
  // Measure the text on an attached, off-screen copy: a detached copy has no layout, so its text runs
  // together ("Groupsnull") and a stray word would slip past the word-boundary check.
  const c = document.querySelector('#view').cloneNode(true);
  c.querySelectorAll('pre').forEach((x) => x.remove());
  c.removeAttribute('id');
  c.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
  Object.assign(c.style, { position: 'absolute', left: '-99999px', top: '0', width: '1200px' });
  document.body.appendChild(c);
  const visibleText = c.innerText;
  c.remove();
  if (/\\bnull\\b|\\bundefined\\b|NaN|\\[object /.test(visibleText)) issues.push('stray null/undefined/NaN text');
  if (document.documentElement.scrollWidth > window.innerWidth + 1) issues.push('horizontal scroll: ' + document.documentElement.scrollWidth + 'px');
  // Content clipped at the screen edge (wider than the viewport but not inside a scroll area).
  const scrolls = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return true; } return false; };
  const clipped = [...document.querySelectorAll('#view *')].filter((el) => vis(el) && el.getBoundingClientRect().right > document.documentElement.clientWidth + 1 && !scrolls(el));
  if (clipped.length) issues.push('content past the right edge: ' + clipped.slice(0, 3).map((el) => el.tagName.toLowerCase() + (el.className ? '.' + String(el.className).split(' ')[0] : '')).join(', ') + (clipped.length > 3 ? ' and ' + (clipped.length - 3) + ' more' : ''));
  return issues;
})()`;

test('e2e ui a11y: every screen at desktop and phone width', { skip: !edgeAvailable() && 'Microsoft Edge not found (set EDGE_PATH)', timeout: 240000 }, async () => {
  const srv = await startServer();
  const b = await launchBrowser();
  const shots = process.env.SSD_SCREENSHOT_DIR;
  const snap = async (name) => {
    if (!shots) return;
    await new Promise((r) => setTimeout(r, 300));
    fs.mkdirSync(shots, { recursive: true });
    const { data } = await b.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    fs.writeFileSync(path.join(shots, `${name}.png`), Buffer.from(data, 'base64'));
  };
  const key = async (k, code, vk, shift = false) => {
    for (const type of ['keyDown', 'keyUp']) await b.send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk, modifiers: shift ? 8 : 0, ...(type === 'keyDown' && k === 'Enter' ? { text: String.fromCharCode(13) } : {}) });
  };
  const open = async (tab) => {
    await b.navigate(`${srv.base}/#${tab}`);
    await b.waitFor(`document.querySelector('.topnav a.active')?.dataset.view === ${js(tab)} && ${count('#view .page-head h1')} === 1 && ${count('#view .state.loading')} === 0`, `#${tab}`);
    if (tab === 'live') await b.waitFor(count('#live-replay [data-replay]'), 'replay rendered');
    if (tab === 'scenarios') {
      await b.evaluate(`document.querySelector('#run-all-scenarios').click()`);
      await b.waitFor(`document.querySelector('[data-run-all-summary]')?.dataset.runAllSummary === '10/10'`, 'scenarios run', 30000);
      await b.evaluate('window.scrollTo(0, 0)');
    }
    if (tab === 'evaluation') await b.waitFor(count('#evaluation-report'), 'evaluation shown');
    if (tab === 'research' && !(await b.evaluate(count('article.result')))) {
      // Audit the workspace with a run on screen too: results, review forms, replay and task state.
      await b.evaluate(`document.querySelector('#q').value = 'Which teams want AI training?'; document.querySelector('#kw').value = 'ai, training'; document.querySelector('#run-btn').click()`);
      await b.waitFor(`${count('article.result')} > 0 && ${count('.panel-center [data-replay]')} === 1 && ${count('#task-state [data-state-run]')} === 1`, 'research run on screen');
      await b.evaluate(`document.querySelector('.panel-center [data-replay-action="show-all"]').click(); window.scrollTo(0, 0)`);
    }
  };
  try {
    // Real data: two runs (memory recall), three review decisions, one evaluation.
    const t1 = (await call(srv.base, 'POST', '/api/runs', { question: 'Which teams want AI training?', keywords: ['ai', 'training'] })).json;
    for (const [i, body] of [[0, { decision: 'approve' }], [1, { decision: 'reject' }], [2, { decision: 'correct', correctedLabel: 'general' }]]) {
      await call(srv.base, 'POST', `/api/reviews/${encodeURIComponent(t1.results[i].resultId)}`, { ...body, note: 'Audit seed decision.', reviewer: 'Local demo reviewer' });
    }
    await call(srv.base, 'POST', '/api/runs', { question: 'Follow-up: leadership training demand', keywords: ['training', 'leadership', 'ai'] });
    assert.equal((await call(srv.base, 'POST', '/api/evaluations', {})).status, 201, 'evaluation seeded');

    // Self-test: the audit must detect a stray "null" before its clean results mean anything.
    await open('overview');
    await b.evaluate(`(() => { const p = document.createElement('p'); p.id = 'audit-probe'; p.textContent = 'null'; document.querySelector('#view').append(p); })()`);
    assert.ok((await b.evaluate(AUDIT)).some((x) => /stray null/.test(x)), 'the audit detects stray null text');
    await b.evaluate(`document.querySelector('#audit-probe').remove()`);
    assert.deepEqual(await b.evaluate(AUDIT), [], 'and reports nothing once the probe is removed');
    await b.evaluate(`(() => { const d = document.createElement('div'); d.id = 'audit-wide'; d.style.width = '3000px'; d.textContent = 'wide'; document.querySelector('#view').append(d); })()`);
    assert.ok((await b.evaluate(AUDIT)).some((x) => /past the right edge/.test(x)), 'the audit detects clipped content');
    await b.evaluate(`document.querySelector('#audit-wide').remove()`);

    const found = {};
    for (const [label, width, height, mobile] of [['desktop', 1440, 1000, false], ['mobile', 390, 844, true]]) {
      await b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
      for (const tab of TABS) {
        await open(tab);
        const issues = await b.evaluate(AUDIT);
        if (issues.length) found[`${label} #${tab}`] = issues;
        await snap(`${label}-${tab}`);
      }
    }
    assert.deepEqual(found, {}, 'accessibility and layout issues');

    // Keyboard: the first Tab reaches the skip link, which is visible; focus outlines are shown.
    await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await open('overview');
    await b.send('Page.reload', {});
    await b.waitFor(`${count('#view .page-head h1')} === 1 && ${count('#view .state.loading')} === 0`, 'reloaded');
    await key('Tab', 'Tab', 9);
    assert.equal(await b.evaluate('document.activeElement.className'), 'skip-link');
    assert.ok(await b.evaluate('document.activeElement.getBoundingClientRect().top >= 0'), 'skip link visible when focused');
    await key('Tab', 'Tab', 9);
    assert.match(await b.evaluate('document.activeElement.getAttribute("href") || ""'), /^#/, 'next stop is a navigation link');
    assert.notEqual(await b.evaluate('getComputedStyle(document.activeElement).outlineStyle'), 'none', 'focus outline on a nav link');
    await key('Tab', 'Tab', 9);
    assert.equal(await b.evaluate('document.activeElement.dataset.view'), 'research', 'tab order follows the navigation');
    await key('Enter', 'Enter', 13);
    await b.waitFor(`document.querySelector('.topnav a.active')?.dataset.view === 'research'`, 'Enter follows the focused link');
    await b.waitFor(count('#run-btn'), 'research form');
    await b.evaluate(`document.querySelector('#q').focus()`);
    await key('Tab', 'Tab', 9);
    assert.notEqual(await b.evaluate('getComputedStyle(document.activeElement).outlineStyle'), 'none', 'focus outline on the next control');

    // Reduced motion: the replay shows every recorded step at once, with no pacing.
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await b.navigate(`${srv.base}/#live?run=RUN-0001`);
    await b.waitFor(count('#live-replay [data-replay="RUN-0001"]'), 'replay with reduced motion');
    assert.equal(await b.evaluate(count('#live-replay .rv-hidden')), 0, 'nothing held back for animation');
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

    // Status and error messages are announced; capability statements are present.
    await open('research');
    await b.evaluate(`document.querySelector('#q').value = ''; document.querySelector('#run-btn').click()`);
    await b.waitFor(`document.querySelector('#request-msg')?.dataset.kind === 'bad'`, 'validation message');
    assert.equal(await b.evaluate(`document.querySelector('#request-msg').getAttribute('role')`), 'status');
    assert.equal(await b.evaluate(`document.querySelector('#request-msg .notice').getAttribute('role')`), 'alert');
    await open('overview');
    assert.deepEqual(await b.evaluate(`[...document.querySelectorAll('[data-honesty]')].map((x) => x.dataset.honesty)`),
      ['provider', 'data', 'benchmark', 'scenarios', 'retrieval', 'planning', 'guardrails', 'review', 'actions']);

    assert.deepEqual(b.events.filter((e) => e.method === 'Runtime.exceptionThrown').map((e) => JSON.stringify(e.params).slice(0, 300)), []);
    assert.deepEqual(b.events.filter((e) => e.method === 'Log.entryAdded' && e.params.entry.level === 'error').map((e) => `${e.params.entry.source}: ${e.params.entry.text}`), []);
    const urls = b.events.filter((e) => e.method === 'Network.requestWillBeSent').map((e) => e.params.request.url);
    assert.deepEqual(urls.filter((u) => !u.startsWith(srv.base) && !/^(about:|data:)/.test(u)), []);
  } finally {
    await b.close();
    await srv.stop();
    if (srv.dir) fs.rmSync(srv.dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
