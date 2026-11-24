// UI redesign Phase 2, browser test of the three-panel Research workspace in headless Edge:
// validation messages, a successful run whose task-state numbers match the actual trace, valid
// JSON, a review refreshing the panel, an excluded platform rejected clearly, the phone layout,
// visible disclosures, no page errors and every request on 127.0.0.1.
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
const field = (key) => `document.querySelector('[data-state-field="${key}"]').dataset.value`;

test('e2e ui workspace: request, agent workspace and task state panels', { skip: !edgeAvailable() && 'Microsoft Edge not found (set EDGE_PATH)', timeout: 180000 }, async () => {
  const srv = await startServer();
  const b = await launchBrowser();
  const shots = process.env.SSD_SCREENSHOT_DIR;
  const snap = async (name, full = false) => {
    if (!shots) return;
    fs.mkdirSync(shots, { recursive: true });
    const { data } = await b.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full });
    fs.writeFileSync(path.join(shots, `${name}.png`), Buffer.from(data, 'base64'));
  };
  const set = (sel, value) => b.evaluate(`(() => { const el = document.querySelector(${js(sel)}); el.value = ${js(value)}; el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  const click = (sel) => b.evaluate(`(() => { const el = document.querySelector(${js(sel)}); if (!el) throw new Error('missing ' + ${js(sel)}); el.click(); return true; })()`);
  const runCount = () => b.evaluate(`fetch('/api/runs').then((r) => r.json()).then((j) => j.runs.length)`);
  try {
    await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await b.navigate(`${srv.base}/#research`);
    await b.waitFor(`${count('#research-form')} && ${count('.workspace .panel')} === 3`, 'three panels');

    // Before any run: honest placeholders, disclosures visible.
    assert.equal(await b.evaluate(count('[data-center-placeholder]')), 1);
    assert.match(await b.evaluate(text('#task-state')), /No run yet/);
    assert.match(await b.evaluate(text('.panel-center .card-sub')), /simulated provider · fictional records/);
    assert.ok(await b.evaluate(`document.querySelector('#demo-banner').getBoundingClientRect().height > 0`), 'demo banner visible');
    await snap('workspace-empty');

    // Validation: nothing is sent while the request is invalid.
    await set('#q', '');
    await click('#run-btn');
    await b.waitFor(`document.querySelector('#request-msg')?.dataset.kind === 'bad'`, 'validation message');
    assert.match(await b.evaluate(text('#request-msg')), /Enter a research question/);
    await set('#q', 'Which teams want AI training?');
    await b.evaluate(`document.querySelectorAll('[data-platform]').forEach((x) => { x.checked = false; })`);
    await set('#from', '2026-06-01');
    await set('#to', '2026-01-01');
    await click('#run-btn');
    await b.waitFor(`${text('#request-msg')}.includes('at least one approved platform')`, 'platform message');
    assert.match(await b.evaluate(text('#request-msg')), /"Posted from" must be on or before "Posted to"/);
    assert.equal(await runCount(), 0, 'no run was created by invalid requests');
    await b.evaluate(`document.querySelectorAll('[data-platform]').forEach((x) => { x.checked = true; })`);
    await set('#from', ''); await set('#to', '');

    // A successful run: task state matches the actual trace the server returned.
    await set('#kw', 'ai, training');
    await click('#run-btn');
    await b.waitFor(`document.querySelector('#run-output')?.dataset.runStatus === 'completed'`, 'run completed');
    await b.waitFor(`document.querySelector('#task-state')?.dataset.runId === 'RUN-0001'`, 'task state loaded');
    const trace = await b.evaluate('window.SSD.state.lastTrace');
    const byCode = (c) => trace.results.filter((r) => r.code === c).length;
    const retrieved = Number(/^(\d+) candidate/.exec(trace.plan.find((p) => p.name === 'retrieve').detail)[1]);
    assert.equal(Number(await b.evaluate(field('records_retrieved'))), retrieved);
    assert.equal(Number(await b.evaluate(field('duplicates_removed'))), trace.duplicates.length);
    assert.equal(Number(await b.evaluate(field('results_saved'))), trace.results.length);
    assert.equal(Number(await b.evaluate(field('pending_reviews'))), trace.pendingReviews.length);
    assert.equal(Number(await b.evaluate(field('count_buying'))), byCode('buying'));
    assert.equal(Number(await b.evaluate(field('count_general'))), byCode('general'));
    assert.equal(Number(await b.evaluate(field('count_none'))), byCode('none'));
    assert.equal(Number(await b.evaluate(field('previous_runs_recalled'))), trace.recalled.priorRuns.length);
    assert.equal(await b.evaluate(count('[data-state-tasks="completed"] li')), trace.plan.filter((p) => p.status === 'completed').length);
    assert.equal(await b.evaluate(count('[data-task-status="completed"]')), 11, 'the center plan keeps its hooks; the state panel does not duplicate them');
    assert.match(await b.evaluate(text('.state-goal')), /Which teams want AI training\?/);
    assert.equal(await b.evaluate(`document.querySelector('#request-msg').dataset.kind`), 'ok');
    const visible = await b.evaluate(`[...document.querySelectorAll('.workspace .panel')].map((p) => { const c = p.cloneNode(true); c.querySelectorAll('pre').forEach((x) => x.remove()); return c.innerText; }).join('\\n')`);
    assert.ok(!/\bnull\b|\bundefined\b|NaN|\[object /.test(visible), 'no stray null/undefined/NaN/[object] text in the panels (JSON view excluded)');

    // The JSON view is valid and identical to the API's task state.
    await click('#task-state-details summary');
    const shown = await b.evaluate(`JSON.parse(document.querySelector('#task-state-json').textContent)`);
    const api = await b.evaluate(`fetch('/api/runs/RUN-0001/state').then((r) => r.json())`);
    assert.deepEqual(shown, api);
    assert.equal(shown.run_id, 'RUN-0001');
    await snap('workspace-run');
    await snap('workspace-run-full', true);

    // A review decision refreshes the pending count in the task state.
    const pendingBefore = Number(await b.evaluate(field('pending_reviews')));
    const box = 'article[data-signal-id="S-005"]';
    await set(`${box} [data-field="reviewer"]`, 'Demo Reviewer');
    await set(`${box} [data-field="decision"]`, 'approve');
    await set(`${box} [data-field="note"]`, 'Clear buying intent in the fictional record.');
    await click(`${box} form button[type="submit"]`);
    await b.waitFor(`Number(${field('pending_reviews')}) === ${pendingBefore - 1}`, 'pending count refreshed');
    assert.equal(await b.evaluate(`document.querySelector('#task-state-details').open`), true, 'the JSON view stays open across a refresh');

    // An excluded platform is refused clearly, in the request panel, the workspace and the state.
    await click('#out-of-scope-btn');
    await b.waitFor(`document.querySelector('#run-output')?.dataset.runStatus === 'rejected'`, 'rejected run');
    await b.waitFor(`document.querySelector('#task-state')?.dataset.runId === 'RUN-0002'`, 'rejected task state');
    assert.match(await b.evaluate(text('#request-msg')), /refused before any planning or searching[\s\S]*LinkedIn comments is explicitly excluded/);
    assert.match(await b.evaluate(text('#run-output')), /outside the approved scope/);
    assert.equal(await b.evaluate(`document.querySelector('[data-state-status]').dataset.stateStatus`), 'rejected');
    assert.match(await b.evaluate(text('[data-state-stop]')), /LinkedIn comments/);
    assert.equal(await b.evaluate(field('records_retrieved')), '', 'nothing retrieved, shown as not recorded');
    assert.match(await b.evaluate(text('[data-state-field="records_retrieved"]')), /not recorded/);
    assert.doesNotMatch(await b.evaluate(text('#task-state')).then((t) => t.replace(/\{[\s\S]*\}/, '')), /\bnull\b/, 'rejected state shows no stray null text');
    await snap('workspace-rejected');

    // Phone width: panels stack in order, no horizontal page scroll.
    await b.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await b.waitFor('document.documentElement.scrollWidth <= window.innerWidth + 1', 'no horizontal scroll at 390px');
    const tops = await b.evaluate(`['.panel-request', '.panel-center', '.panel-state'].map((s) => document.querySelector(s).getBoundingClientRect().top)`);
    assert.ok(tops[0] < tops[1] && tops[1] < tops[2], `panels stack request, workspace, state (${tops})`);
    await snap('workspace-mobile');

    // No page errors, and every request stayed on the local server.
    assert.deepEqual(b.events.filter((e) => e.method === 'Runtime.exceptionThrown').map((e) => JSON.stringify(e.params).slice(0, 300)), []);
    assert.deepEqual(b.events.filter((e) => e.method === 'Log.entryAdded' && e.params.entry.level === 'error').map((e) => `${e.params.entry.source}: ${e.params.entry.text}`), []);
    const urls = b.events.filter((e) => e.method === 'Network.requestWillBeSent').map((e) => e.params.request.url);
    assert.ok(urls.some((u) => u.endsWith('/api/runs/RUN-0001/state')));
    assert.deepEqual(urls.filter((u) => !u.startsWith(srv.base) && !/^(about:|data:)/.test(u)), []);
  } finally {
    await b.close();
    await srv.stop();
    if (srv.dir) fs.rmSync(srv.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});
