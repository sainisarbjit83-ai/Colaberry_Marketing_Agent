// UI redesign Phase 4, browser test of the Results & evidence and Human review screens in headless
// Edge: displayed results and evidence match the database, validation, per-record drafts,
// approve / reject / correct with confirmation and refreshed counts, the provider's label never
// changes, the replay is identical after reviews and a real restart, and phone layouts work.
// Set SSD_SCREENSHOT_DIR to save PNG screenshots for review.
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
const shownSteps = `[...document.querySelectorAll('#live-replay li.step[data-task]')].map((li) => [li.dataset.task, li.dataset.stepDisplay, li.dataset.durationMs, li.dataset.tools].join('|'))`;

test('e2e ui review: results, evidence and human review screens', { skip: !edgeAvailable() && 'Microsoft Edge not found (set EDGE_PATH)', timeout: 240000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ssd-review-'));
  const dbFile = path.join(dir, 'review.sqlite');
  let srv = await startServer({ dbFile });
  const b = await launchBrowser();
  const shots = process.env.SSD_SCREENSHOT_DIR;
  const snap = async (name, full = false) => {
    if (!shots) return;
    await new Promise((r) => setTimeout(r, 300));
    fs.mkdirSync(shots, { recursive: true });
    const { data } = await b.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full });
    fs.writeFileSync(path.join(shots, `${name}.png`), Buffer.from(data, 'base64'));
  };
  const set = (sel, value) => b.evaluate(`(() => { const el = document.querySelector(${js(sel)}); el.value = ${js(value)}; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  const click = (sel) => b.evaluate(`(() => { const el = document.querySelector(${js(sel)}); if (!el) throw new Error('missing ' + ${js(sel)}); el.click(); return true; })()`);
  const pick = (value) => click(`#review-detail [data-decision-option="${value}"]`);
  const select = async (signal) => { await click(`#review-list [data-result-row="RUN-0001:${signal}"]`); await b.waitFor(`document.querySelector('#review-detail [data-detail]')?.dataset.signalId === '${signal}'`, `${signal} selected`); };
  const replaySteps = async (base) => {
    await b.navigate(`${base}/#live?run=RUN-0001`);
    await b.waitFor(count('#live-replay [data-replay="RUN-0001"]'), 'replay');
    await click('#live-replay [data-replay-action="show-all"]');
    return b.evaluate(shownSteps);
  };
  try {
    await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    const t = (await call(srv.base, 'POST', '/api/runs', { question: 'Which teams want AI training?', keywords: ['ai', 'training'] })).json;
    assert.equal(t.status, 'completed');
    const before = (await call(srv.base, 'GET', '/api/runs/RUN-0001')).json.results;
    const stepsBefore = await replaySteps(srv.base);

    // Results & evidence: list and detail match the stored data.
    await b.navigate(`${srv.base}/#results?run=RUN-0001&record=S-005`);
    await b.waitFor(`document.querySelector('#results-detail [data-detail]')?.dataset.signalId === 'S-005'`, 'results detail');
    assert.equal(await b.evaluate(count('#results-list [data-result-row]')), before.length);
    const r5 = before.find((r) => r.signalId === 'S-005');
    assert.equal(await b.evaluate(text('#results-detail [data-original-excerpt]')), r5.excerpt, 'excerpt is the stored record text');
    assert.equal(await b.evaluate(text('#results-detail [data-original-title]')), r5.title);
    assert.equal(await b.evaluate(count('#results-detail [data-evidence]')), r5.evidence.length);
    assert.equal(await b.evaluate(count('#results-detail [data-evidence-verified="true"]')), r5.evidence.length, 'every phrase found at its stated position');
    assert.equal(await b.evaluate(`document.querySelector('#results-detail [data-rule-strength]').dataset.ruleStrength`), r5.ruleStrength);
    assert.equal(await b.evaluate(`document.querySelector('#results-detail [data-provider-code]').dataset.providerCode`), r5.code);
    assert.match(await b.evaluate(text('#results-detail .detail-meta')), new RegExp(`${r5.platform}[\\s\\S]*${r5.source.post_date}[\\s\\S]*#${r5.rank}[\\s\\S]*${r5.score}`));
    assert.match(await b.evaluate(text('#results-detail .fictional')), /Fictional sample record[\s\S]*not linked/);
    assert.equal(await b.evaluate(count('#results-detail a[href^="http"]')), 0, 'the fictional address is not a link');
    await snap('results-evidence');
    await set('#filter-code', 'general');
    await b.waitFor(`${count('#results-list [data-result-row]')} === ${before.filter((r) => r.code === 'general').length}`, 'classification filter');
    await set('#filter-code', 'all');

    // Human review: validation, per-record drafts, decisions with confirmation.
    await b.navigate(`${srv.base}/#review`);
    await b.waitFor(count('#review-detail [data-review-form]'), 'review form');
    assert.match(await b.evaluate(text('[data-review-tab="pending"]')), new RegExp(`Pending \\(${before.length}\\)`));
    await select('S-001');
    assert.equal(await b.evaluate(`document.querySelector('#review-detail [data-field="reviewer"]').value`), 'Local demo reviewer');
    await pick('correct');
    await click('#review-detail [data-submit-review]');
    await b.waitFor(`${text('#review-detail [data-review-msg]')}.includes('needs a corrected label')`, 'label required');
    assert.match(await b.evaluate(text('#review-detail [data-review-msg]')), /reviewer note/);
    await set('#review-detail [data-field="correctedLabel"]', 'general');
    await click('#review-detail [data-submit-review]');
    await b.waitFor(`${text('#review-detail [data-review-msg]')}.includes('reviewer note')`, 'note required');
    assert.equal((await call(srv.base, 'GET', '/api/reviews')).json.reviews.length, 0, 'nothing recorded while invalid');
    await set('#review-detail [data-field="note"]', 'Reads as interest, not buying intent.');
    await select('S-002');
    assert.equal(await b.evaluate(`document.querySelector('#review-detail [data-field="note"]').value`), '', 'another record does not inherit the draft');
    assert.equal(await b.evaluate(`[...document.querySelectorAll('#review-detail [data-decision-option]')].some((x) => x.checked)`), false);
    assert.equal(await b.evaluate(count('[data-draft="RUN-0001:S-001"]')), 1, 'the unsent draft is marked in the list');
    await snap('review-pending');

    await pick('reject');
    await set('#review-detail [data-field="note"]', 'Too vague to act on.');
    await click('#review-detail [data-submit-review]');
    await b.waitFor(`document.querySelector('[data-review-confirmation]')?.dataset.reviewConfirmation === 'rejected'`, 'reject confirmation');
    assert.match(await b.evaluate(text('[data-review-confirmation]')), /Recorded: Rejected S-002[\s\S]*Local demo reviewer[\s\S]*(CST|CDT)[\s\S]*No external action/);
    await b.waitFor(`document.querySelector('[data-run-review-counts]')?.dataset.rejected === '1'`, 'counts refreshed');
    assert.equal(Number(await b.evaluate(`document.querySelector('[data-run-review-counts]').dataset.pending`)), before.length - 1);

    await select('S-001');
    assert.equal(await b.evaluate(`document.querySelector('#review-detail [data-field="note"]').value`), 'Reads as interest, not buying intent.', 'the draft is restored');
    assert.equal(await b.evaluate(`document.querySelector('#review-detail [data-field="correctedLabel"]').value`), 'general');
    await click('#review-detail [data-submit-review]');
    await b.waitFor(`document.querySelector('[data-review-confirmation]')?.dataset.reviewConfirmation === 'corrected'`, 'correct confirmation');
    assert.match(await b.evaluate(text('#review-detail [data-compare]')), /Provider classification \(original, unchanged\)\s*Potential enterprise AI buying signal[\s\S]*Human correction\s*General AI interest/);
    await snap('review-corrected');

    await click('[data-next-pending]');
    await b.waitFor(count('#review-detail [data-review-form]'), 'next pending record');
    await select('S-005');
    await pick('approve');
    await set('#review-detail [data-field="note"]', 'Clear buying intent in the fictional record.');
    await click('#review-detail [data-submit-review]');
    await b.waitFor(`document.querySelector('[data-review-confirmation]')?.dataset.reviewConfirmation === 'approved'`, 'approve confirmation');
    await b.waitFor(`document.querySelector('[data-run-review-counts]')?.dataset.approved === '1'`, 'approved count');
    assert.match(await b.evaluate(text('[data-review-tab="completed"]')), /Completed \(3\)/);
    await click('[data-review-tab="completed"]');
    await b.waitFor(`${count('#review-list [data-result-row]')} === 3`, 'completed list');
    assert.equal(await b.evaluate(count('#review-detail [data-review-form]')), 0, 'a decided record shows no form');

    // Persisted, and the provider's classification is unchanged.
    const reviews = (await call(srv.base, 'GET', '/api/reviews')).json.reviews;
    assert.deepEqual(reviews.map((r) => `${r.signalId}:${r.decision}`).sort(), ['S-001:correct', 'S-002:reject', 'S-005:approve']);
    assert.ok(reviews.every((r) => r.reviewer === 'Local demo reviewer' && /T/.test(r.decidedAt)));
    const after = (await call(srv.base, 'GET', '/api/runs/RUN-0001')).json.results;
    assert.deepEqual(after.map((r) => [r.signalId, r.code, r.label, JSON.stringify(r.evidence)]), before.map((r) => [r.signalId, r.code, r.label, JSON.stringify(r.evidence)]));

    // The replay is identical after the reviews and after a real restart; reviews sit outside the run.
    assert.deepEqual(await replaySteps(srv.base), stepsBefore);
    await srv.stop();
    srv = await startServer({ dbFile });
    assert.deepEqual(await replaySteps(srv.base), stepsBefore);
    assert.match(await b.evaluate(text('#live-replay [data-after-run]')), /3 later row\(s\)[\s\S]*review:reject[\s\S]*review:correct[\s\S]*review:approve/);
    await b.navigate(`${srv.base}/#results?run=RUN-0001&record=S-001`);
    await b.waitFor(`document.querySelector('#results-detail [data-detail]')?.dataset.signalId === 'S-001'`, 'results after restart');
    assert.equal(await b.evaluate(`document.querySelector('#results-detail [data-provider-code]').dataset.providerCode`), 'buying');
    assert.equal(await b.evaluate(text('#results-detail [data-corrected-label]')), 'General AI interest');

    // Phone width: both screens stack and fit without horizontal page scroll.
    await b.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await b.waitFor('document.documentElement.scrollWidth <= window.innerWidth + 1', 'no horizontal scroll on #results');
    await snap('results-mobile');
    await b.navigate(`${srv.base}/#review`);
    await b.waitFor(count('#review-detail [data-review-form]'), 'review on a phone');
    await b.waitFor('document.documentElement.scrollWidth <= window.innerWidth + 1', 'no horizontal scroll on #review');
    const tops = await b.evaluate(`['#review-list', '#review-detail'].map((s) => document.querySelector(s).getBoundingClientRect().top)`);
    assert.ok(tops[0] < tops[1], 'list above the selected record on a phone');
    await snap('review-mobile');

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
