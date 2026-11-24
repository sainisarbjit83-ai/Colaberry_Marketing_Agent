// UI redesign Phase 1, browser test of the console shell in headless Edge (DevTools protocol, no new
// dependencies): grouped tabs, status pills, placeholders, small-screen menu, no horizontal page
// scroll, dark theme, no page errors, and every request on 127.0.0.1.
// Set SSD_SCREENSHOT_DIR to also save PNG screenshots for visual review.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startServer, launchBrowser, edgeAvailable } = require('./e2e-helpers');

const js = (s) => JSON.stringify(s);
const count = (sel) => `document.querySelectorAll(${js(sel)}).length`;
const text = (sel) => `(document.querySelector(${js(sel)}) || {}).textContent || ''`;
const TABS = ['overview', 'research', 'live', 'results', 'review', 'memory', 'knowledge', 'scenarios', 'evaluation', 'trace', 'guardrails', 'prompt'];
const PLACEHOLDERS = []; // every screen is built now; none may show a placeholder
const noSideScroll = 'document.documentElement.scrollWidth <= window.innerWidth + 1';

test('e2e ui shell: grouped navigation, status, placeholders, responsive and dark theme', { skip: !edgeAvailable() && 'Microsoft Edge not found (set EDGE_PATH)', timeout: 180000 }, async () => {
  const srv = await startServer();
  const b = await launchBrowser();
  const shots = process.env.SSD_SCREENSHOT_DIR;
  const snap = async (name) => {
    if (!shots) return;
    fs.mkdirSync(shots, { recursive: true });
    const { data } = await b.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    fs.writeFileSync(path.join(shots, `${name}.png`), Buffer.from(data, 'base64'));
  };
  const viewport = (width, height, mobile = false) => b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
  const open = async (tab) => {
    await b.navigate(`${srv.base}/#${tab}`);
    await b.waitFor(`document.querySelector('.topnav a.active')?.dataset.view === ${js(tab)} && ${count('#view .page-head h1')} > 0 && ${count('#view .state.loading')} === 0`, `#${tab} rendered`);
  };
  try {
    await viewport(1440, 1000);
    await b.navigate(`${srv.base}/`);
    await b.waitFor(`document.querySelector('#server-status')?.classList.contains('ok')`, 'server status pill');

    // Status indicators
    assert.match(await b.evaluate(text('#server-status')), /Local server connected/);
    assert.match(await b.evaluate(text('#provider-pill')), /simulated.*not an LLM/i);
    assert.match(await b.evaluate(text('#local-pill')), /Local only · fictional records/);
    assert.match(await b.evaluate(text('#demo-banner')), /LOCAL DEMO · FICTIONAL RECORDS ONLY/);
    assert.equal(await b.evaluate(`getComputedStyle(document.querySelector('.console-header')).backgroundColor`), 'rgb(16, 33, 58)', 'dark navy header');

    // Every tab, desktop width
    assert.equal(await b.evaluate(count('.topnav .nav-group')), 4);
    assert.equal(await b.evaluate(count('.topnav a[data-view]')), 12);
    for (const tab of TABS) {
      await open(tab);
      assert.equal(await b.evaluate(count('.topnav a[aria-current="page"]')), 1, `${tab}: exactly one current tab`);
      assert.equal(await b.evaluate(`document.querySelector('.topnav a[aria-current="page"]').dataset.view`), tab);
      const isPlaceholder = await b.evaluate(count(`[data-placeholder="${tab}"]`));
      assert.equal(isPlaceholder, PLACEHOLDERS.includes(tab) ? 1 : 0, `${tab}: placeholder only where planned`);
      assert.ok(await b.evaluate(noSideScroll), `${tab}: no horizontal page scroll at 1440px`);
      const body = await b.evaluate('document.body.innerText');
      assert.ok(!/\bundefined\b|NaN|\[object /.test(body), `${tab}: stray undefined/NaN/[object]`);
      if (['overview', 'research', 'live', 'scenarios'].includes(tab)) await snap(`desktop-${tab}`);
    }
    for (const tab of PLACEHOLDERS) {
      await open(tab);
      assert.match(await b.evaluate(text(`[data-placeholder="${tab}"]`)), /Not built yet[\s\S]*shows no data and runs nothing/);
    }
    // An unknown address falls back to the overview.
    await b.navigate(`${srv.base}/#no-such-page`);
    await b.waitFor(`document.querySelector('.topnav a.active')?.dataset.view === 'overview'`, 'fallback to overview');

    // Small screen: menu toggle, no horizontal scroll on any page
    await viewport(390, 844, true);
    await open('overview');
    assert.equal(await b.evaluate(`getComputedStyle(document.querySelector('#topnav')).display`), 'none', 'menu collapsed on a phone');
    assert.notEqual(await b.evaluate(`getComputedStyle(document.querySelector('#nav-toggle')).display`), 'none', 'menu button shown on a phone');
    await snap('mobile-overview');
    await b.evaluate(`document.querySelector('#nav-toggle').click()`);
    assert.equal(await b.evaluate(`document.querySelector('#nav-toggle').getAttribute('aria-expanded')`), 'true');
    assert.notEqual(await b.evaluate(`getComputedStyle(document.querySelector('#topnav')).display`), 'none', 'menu opens');
    await snap('mobile-menu-open');
    await b.evaluate(`document.querySelector('.topnav a[data-view="knowledge"]').click()`);
    await b.waitFor(`document.querySelector('.topnav a.active')?.dataset.view === 'knowledge'`, 'navigated from the menu');
    assert.equal(await b.evaluate(`document.querySelector('#nav-toggle').getAttribute('aria-expanded')`), 'false', 'menu closes after choosing a page');
    for (const tab of TABS) {
      await open(tab);
      assert.ok(await b.evaluate(noSideScroll), `${tab}: no horizontal page scroll at 390px (scrollWidth ${await b.evaluate('document.documentElement.scrollWidth')})`);
    }

    // Dark theme follows the OS setting; the header stays dark navy.
    await viewport(1440, 1000);
    const lightBg = await b.evaluate(`getComputedStyle(document.body).backgroundColor`);
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    await open('overview');
    const darkBg = await b.evaluate(`getComputedStyle(document.body).backgroundColor`);
    assert.notEqual(darkBg, lightBg, 'body background changes in dark mode');
    assert.equal(darkBg, 'rgb(13, 21, 32)');
    await snap('desktop-overview-dark');
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });

    // No page errors, and every request stayed on the local server.
    const exceptions = b.events.filter((e) => e.method === 'Runtime.exceptionThrown');
    assert.deepEqual(exceptions.map((e) => JSON.stringify(e.params).slice(0, 300)), []);
    const errors = b.events.filter((e) => e.method === 'Log.entryAdded' && e.params.entry.level === 'error').map((e) => `${e.params.entry.source}: ${e.params.entry.text}`);
    assert.deepEqual(errors, [], 'no console errors (CSP, 404, script)');
    const urls = b.events.filter((e) => e.method === 'Network.requestWillBeSent').map((e) => e.params.request.url);
    assert.ok(urls.some((u) => u.endsWith('/layout.css')), 'the new stylesheet was loaded');
    assert.deepEqual(urls.filter((u) => !u.startsWith(srv.base) && !/^(about:|data:)/.test(u)), []);
  } finally {
    await b.close();
    await srv.stop();
    if (srv.dir) fs.rmSync(srv.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});
