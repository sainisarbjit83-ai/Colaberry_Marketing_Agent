// UI redesign Phase 3, browser test of the Live Agent Loop replay in headless Edge: the replay is
// labeled historical, every displayed step matches the stored log rows, skipped and rejected runs
// are shown honestly, a correction never rewrites the provider's label, and a run replays the same
// after a real server restart. Set SSD_SCREENSHOT_DIR to save PNG screenshots for review.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, launchBrowser, edgeAvailable, call } = require('./e2e-helpers');

const js = (s) => JSON.stringify(s);
const count = (sel) => `document.querySelectorAll(${js(sel)}).length`;
const text = (sel) => `(document.querySelector(${js(sel)}) || {}).textContent || ''`;

/** The displayed steps (name, stored status, display, duration, tools) read from the page. */
const shownSteps = (root) => `[...document.querySelectorAll('${root} li.step[data-task]')].map((li) => ({ name: li.dataset.task, status: li.dataset.taskStatus, display: li.dataset.stepDisplay, duration: li.dataset.durationMs, tools: li.dataset.tools }))`;

/** The same, computed straight from the API's stored task records and log rows. */
async function storedSteps(base, runId) {
  const run = (await call(base, 'GET', `/api/runs/${runId}`)).json;
  const { logs } = (await call(base, 'GET', `/api/runs/${runId}/logs`)).json;
  const tools = [];
  const out = {};
  for (const l of logs) {
    if (l.event.startsWith('tool:')) tools.push(`${l.event.slice(5)}:${l.outcome}`);
    if (l.event.startsWith('task:')) { out[l.event.slice(5)] = { duration: String(l.duration_ms), tools: tools.join(',') }; tools.length = 0; }
  }
  return run.tasks.map((t) => {
    const o = out[t.name];
    const display = o ? ({ success: 'completed', failure: 'failed', blocked: 'blocked' })[logs.find((l) => l.event === `task:${t.name}`).outcome] : (t.status === 'skipped' ? 'skipped' : 'not_recorded');
    return { name: t.name, status: t.status, display, duration: o ? o.duration : '', tools: o ? o.tools : '' };
  });
}

test('e2e ui replay: historical replay matches the database, including after a restart', { skip: !edgeAvailable() && 'Microsoft Edge not found (set EDGE_PATH)', timeout: 240000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ssd-replay-'));
  const dbFile = path.join(dir, 'replay.sqlite');
  let srv = await startServer({ dbFile });
  const b = await launchBrowser();
  const shots = process.env.SSD_SCREENSHOT_DIR;
  const snap = async (name, full = false) => {
    if (!shots) return;
    await new Promise((r) => setTimeout(r, 400)); // let the 0.25 s reveal animation settle for a clear picture
    fs.mkdirSync(shots, { recursive: true });
    const { data } = await b.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full });
    fs.writeFileSync(path.join(shots, `${name}.png`), Buffer.from(data, 'base64'));
  };
  const set = (sel, value) => b.evaluate(`(() => { const el = document.querySelector(${js(sel)}); el.value = ${js(value)}; el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  const click = (sel) => b.evaluate(`(() => { const el = document.querySelector(${js(sel)}); if (!el) throw new Error('missing ' + ${js(sel)}); el.click(); return true; })()`);
  const runFromForm = async (q, kw, runId) => {
    await set('#q', q); await set('#kw', kw);
    await click('#run-btn');
    await b.waitFor(`document.querySelector('#run-output')?.dataset.runId === '${runId}' && ${count(`.panel-center [data-replay="${runId}"]`)} === 1`, `${runId} replay`);
  };
  try {
    await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await b.navigate(`${srv.base}/#research`);
    await b.waitFor(count('#research-form'), 'workspace');

    // 1. A successful run: labeled as a replay, paced, and identical to the stored rows.
    await runFromForm('Which teams want AI training?', 'ai, training', 'RUN-0001');
    assert.match(await b.evaluate(text('.panel-center [data-replay-label]')), /HISTORICAL REPLAY[\s\S]*Replayed from the execution log[\s\S]*not live execution/);
    await snap('replay-in-progress');
    await click('.panel-center [data-replay-action="show-all"]');
    assert.equal(await b.evaluate(count('.panel-center .timeline .rv-hidden')), 0, '"Show all now" reveals every recorded step');
    assert.deepEqual(await b.evaluate(shownSteps('.panel-center')), await storedSteps(srv.base, 'RUN-0001'));
    assert.equal(await b.evaluate(count('.panel-center [data-step-display="completed"]')), 11);
    const facts = (await call(srv.base, 'GET', '/api/runs/RUN-0001/logs')).json.logs.filter((l) => l.event === 'state_updated');
    const retrieve = facts.find((l) => l.detail.task === 'retrieve').detail.facts;
    assert.equal(await b.evaluate(`document.querySelector('.panel-center [data-replay-retrieved]').dataset.replayRetrieved`), retrieve.recordIds.join(','));
    const kept = facts.find((l) => l.detail.task === 'rank').detail.facts.keptIds;
    assert.equal(await b.evaluate(`document.querySelector('.panel-center [data-replay-kept]').dataset.replayKept`), kept.join(','));
    assert.equal(await b.evaluate(count('.panel-center [data-replay-duplicate]')), facts.find((l) => l.detail.task === 'dedupe').detail.facts.duplicates.length);
    assert.match(await b.evaluate(text('.panel-center [data-why]')), /queued for human review/);
    const recordedMs = await b.evaluate(`document.querySelector('.panel-center [data-recorded-ms]').dataset.recordedMs`);
    assert.ok(Number(recordedMs) >= 0);
    assert.match(await b.evaluate(text('.panel-center > .card-head .card-sub')), /simulated provider · fictional records/);
    await b.evaluate(`document.querySelector('.panel-center .evidence-list').open = true`);
    await snap('replay-complete');
    await snap('replay-complete-full', true);

    // 2. A correction is recorded; the provider's original label is still what the replay shows.
    const box = 'article[data-signal-id="S-001"]';
    await set(`${box} [data-field="reviewer"]`, 'Demo Reviewer');
    await set(`${box} [data-field="decision"]`, 'correct');
    await set(`${box} [data-field="correctedLabel"]`, 'general');
    await set(`${box} [data-field="note"]`, 'Reads as interest, not buying intent.');
    await click(`${box} form button[type="submit"]`);
    await b.waitFor(count(`${box} [data-review-status="corrected"]`), 'correction recorded');

    // 3. A run with no matching record: the record steps are shown as skipped, without events.
    await runFromForm('quantum knitting circles', 'zzqqxx', 'RUN-0002');
    await click('.panel-center [data-replay-action="show-all"]');
    assert.equal(await b.evaluate(count('.panel-center [data-step-display="skipped"]')), 7);
    assert.match(await b.evaluate(text('#run-output')), /7 record step\(s\) were skipped because no sample record matched/);
    assert.doesNotMatch(await b.evaluate(text('#run-output')), /Every planned subtask ran/);
    assert.deepEqual(await b.evaluate(shownSteps('.panel-center')), await storedSteps(srv.base, 'RUN-0002'));
    assert.equal(await b.evaluate(`[...document.querySelectorAll('.panel-center [data-step-display="skipped"]')].every((li) => li.dataset.durationMs === '' && li.dataset.tools === '')`), true);
    await snap('replay-skipped');

    // 4. An excluded platform: a rejected run replays with no steps and the reason.
    await click('#out-of-scope-btn');
    await b.waitFor(`document.querySelector('#run-output')?.dataset.runStatus === 'rejected' && ${count('.panel-center [data-replay="RUN-0003"]')} === 1`, 'rejected replay');
    assert.equal(await b.evaluate(count('.panel-center li.step[data-task]')), 0);
    assert.match(await b.evaluate(text('.panel-center [data-preamble="rejected"]')), /LinkedIn comments/);
    assert.match(await b.evaluate(text('.panel-center [data-final]')), /Request rejected/);

    // 5. Real server restart on the same database file, then a historical replay of RUN-0001.
    await srv.stop();
    srv = await startServer({ dbFile });
    await b.navigate(`${srv.base}/#live?run=RUN-0001`);
    await b.waitFor(`${count('#live-replay [data-replay="RUN-0001"]')} === 1`, 'replay after restart');
    await click('#live-replay [data-replay-action="show-all"]');
    assert.match(await b.evaluate(text('#live-replay [data-replay-label]')), /RUN-0001 finished at .*(CST|CDT)/);
    assert.deepEqual(await b.evaluate(shownSteps('#live-replay')), await storedSteps(srv.base, 'RUN-0001'));
    const s001 = '#live-replay [data-replay-result="S-001"]';
    assert.equal(await b.evaluate(`document.querySelector('${s001}').dataset.providerCode`), 'buying', 'provider classification unchanged after the correction');
    assert.match(await b.evaluate(text(`${s001} [data-provider-label]`)), /Potential enterprise AI buying signal/);
    assert.equal(await b.evaluate(`document.querySelector('${s001} [data-human-review]').dataset.humanReview`), 'corrected');
    assert.match(await b.evaluate(text(`${s001} [data-human-review]`)), /corrected to "General AI interest"; the provider's original label above is unchanged/);
    assert.equal(await b.evaluate(`[...document.querySelectorAll('#live-run option')].length`), 3, 'all three stored runs are listed');
    assert.equal(await b.evaluate(`document.querySelector('#live-replay [data-recorded-ms]').dataset.recordedMs`), recordedMs, 'recorded run time unchanged by the later review and the restart');
    assert.match(await b.evaluate(text('#live-replay [data-after-run]')), /Recorded after the run finished[\s\S]*human_review review:correct/);
    await b.evaluate(`document.querySelector('#live-replay .evidence-list').open = true`);
    await snap('live-after-restart');

    // 6. Phone width: the timeline fits without horizontal page scroll.
    await b.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await b.waitFor('document.documentElement.scrollWidth <= window.innerWidth + 1', 'no horizontal scroll at 390px on #live');
    await snap('live-mobile');

    // No page errors, and every request stayed on a local server.
    assert.deepEqual(b.events.filter((e) => e.method === 'Runtime.exceptionThrown').map((e) => JSON.stringify(e.params).slice(0, 300)), []);
    assert.deepEqual(b.events.filter((e) => e.method === 'Log.entryAdded' && e.params.entry.level === 'error').map((e) => `${e.params.entry.source}: ${e.params.entry.text}`), []);
    const urls = b.events.filter((e) => e.method === 'Network.requestWillBeSent').map((e) => e.params.request.url);
    assert.deepEqual(urls.filter((u) => !/^http:\/\/127\.0\.0\.1:\d+\//.test(u) && !/^(about:|data:)/.test(u)), []);
  } finally {
    await b.close();
    await srv.stop();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
