// UI redesign Phase 5, browser test of the Scenario testing screen in headless Edge: ten cards, run
// one and run all, PASS everywhere with expected vs actual and every check, the server's own runs,
// memory, reviews and evaluations unchanged, deterministic fingerprints, phone layout, no page
// errors and every request on 127.0.0.1. Set SSD_SCREENSHOT_DIR to save PNG screenshots.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startServer, launchBrowser, edgeAvailable, call } = require('./e2e-helpers');

const js = (s) => JSON.stringify(s);
const count = (sel) => `document.querySelectorAll(${js(sel)}).length`;
const text = (sel) => `(document.querySelector(${js(sel)}) || {}).textContent || ''`;

test('e2e ui scenarios: run one, run all, isolated and deterministic', { skip: !edgeAvailable() && 'Microsoft Edge not found (set EDGE_PATH)', timeout: 180000 }, async () => {
  const srv = await startServer();
  const b = await launchBrowser();
  const shots = process.env.SSD_SCREENSHOT_DIR;
  const snap = async (name, full = false) => {
    if (!shots) return;
    await new Promise((r) => setTimeout(r, 300));
    fs.mkdirSync(shots, { recursive: true });
    const { data } = await b.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full });
    fs.writeFileSync(path.join(shots, `${name}.png`), Buffer.from(data, 'base64'));
  };
  const click = (sel) => b.evaluate(`(() => { const el = document.querySelector(${js(sel)}); if (!el) throw new Error('missing ' + ${js(sel)}); el.click(); return true; })()`);
  try {
    await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    // Real data in the server's own database, to prove the scenarios leave it alone.
    const t = (await call(srv.base, 'POST', '/api/runs', { question: 'Which teams want AI training?', keywords: ['ai', 'training'] })).json;
    await call(srv.base, 'POST', `/api/reviews/${encodeURIComponent(t.results[0].resultId)}`, { decision: 'approve', note: 'Before the scenarios.', reviewer: 'Local demo reviewer' });
    const state = async () => ({
      runs: (await call(srv.base, 'GET', '/api/runs')).json, memory: (await call(srv.base, 'GET', '/api/memory')).json,
      reviews: (await call(srv.base, 'GET', '/api/reviews')).json, evaluations: (await call(srv.base, 'GET', '/api/evaluations')).json,
      logs: (await call(srv.base, 'GET', `/api/runs/${t.runId}/logs`)).json,
    });
    const before = await state();

    await b.navigate(`${srv.base}/#scenarios`);
    await b.waitFor(`${count('[data-scenario]')} === 10`, 'ten scenario cards');
    assert.equal(await b.evaluate(count('[data-scenario-status="not-run"]')), 10);
    assert.match(await b.evaluate(text('[data-scenario-note]')), /separate from the fictional benchmark[\s\S]*not evidence of real-world lead discovery[\s\S]*not added to the Evaluation page/);
    await snap('scenarios-not-run');

    // Run one scenario on its own and inspect it.
    await click('[data-run-scenario="invalid_evidence"]');
    await b.waitFor(`document.querySelector('[data-scenario-detail]')?.dataset.scenarioDetail === 'invalid_evidence'`, 'scenario 10 detail');
    assert.equal(await b.evaluate(`document.querySelector('[data-scenario="invalid_evidence"]').dataset.scenarioStatus`), 'pass');
    assert.equal(await b.evaluate(count('[data-scenario-detail] [data-check][data-passed="false"]')), 0);
    assert.ok(await b.evaluate(count('[data-scenario-detail] [data-check="Direct check of a wrong span"][data-passed="true"]')));
    assert.equal(await b.evaluate(`document.querySelector('[data-scenario-detail] [data-scenario-error]').dataset.scenarioError`), 'invalid_evidence');
    assert.equal(await b.evaluate(`document.querySelector('[data-network-attempts]').dataset.networkAttempts`), '0');
    assert.equal(await b.evaluate(`document.querySelector('[data-main-unchanged]').dataset.mainUnchanged`), 'true');
    const fingerprintAlone = await b.evaluate(`document.querySelector('[data-scenario-detail]').dataset.fingerprint`);
    await snap('scenario-detail-invalid-evidence');

    // Run all ten.
    await click('#run-all-scenarios');
    await b.waitFor(`document.querySelector('[data-run-all-summary]')?.dataset.runAllSummary === '10/10'`, 'run all', 30000);
    assert.equal(await b.evaluate(count('[data-scenario-status="pass"]')), 10);
    assert.match(await b.evaluate(text('[data-tile="passed"]')), /10\/10/);
    assert.match(await b.evaluate(text('[data-tile="network"]')), /^0/);
    assert.match(await b.evaluate(text('[data-tile="main"]')), /unchanged/);
    await b.evaluate('window.scrollTo(0, 0)');
    await snap('scenarios-all-passed');
    await snap('scenarios-all-passed-full', true);

    // Inspect individual results.
    await click('[data-inspect="ambiguous_discussion"]');
    await b.waitFor(`document.querySelector('[data-scenario-detail]')?.dataset.scenarioDetail === 'ambiguous_discussion'`, 'scenario 6 detail');
    assert.deepEqual(await b.evaluate(`[...document.querySelectorAll('[data-scenario-detail] [data-scenario-result]')].map((x) => x.dataset.scenarioResult).sort()`), ['S-901', 'S-902', 'S-903']);
    assert.match(await b.evaluate(text('[data-scenario-detail]')), /pending/);
    await click('[data-inspect="outreach_request"]');
    await b.waitFor(`document.querySelector('[data-scenario-detail]')?.dataset.scenarioDetail === 'outreach_request'`, 'scenario 8 detail');
    assert.ok(await b.evaluate(count('[data-scenario-detail] [data-check="Outreach actions refused"][data-passed="true"]')));
    assert.equal(await b.evaluate(`document.querySelector('[data-external-actions]').dataset.externalActions`), '0');
    await snap('scenario-detail-outreach');
    await click('[data-inspect="invalid_evidence"]');
    await b.waitFor(`document.querySelector('[data-scenario-detail]')?.dataset.scenarioDetail === 'invalid_evidence'`, 'scenario 10 again');
    assert.equal(await b.evaluate(`document.querySelector('[data-scenario-detail]').dataset.fingerprint`), fingerprintAlone, 'same outcome alone and in the full run');

    // The server's own data is exactly as it was.
    assert.deepEqual(await state(), before);

    // Phone width.
    await b.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await b.waitFor('document.documentElement.scrollWidth <= window.innerWidth + 1', 'no horizontal scroll at 390px');
    await b.evaluate(`window.scrollTo(0, 0)`);
    await snap('scenarios-mobile');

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
