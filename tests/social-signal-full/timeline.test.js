// UI redesign Phase 3: the replay timeline (public/js/timeline.js) is rebuilt only from stored rows.
// Every step, duration, tool call, fact and decision must come from the database, each log row is
// placed exactly once, and nothing is invented for steps that did not run.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { req, freshDb, SERVER } = require('./helpers');

const { build } = require(path.join(SERVER, '..', 'public', 'js', 'timeline.js'));
const { createAgent } = req('agent');
const { createRunStore } = req('run-store');
const { TOOLS } = req('components/tools');

function setup(opts = {}, db = freshDb()) {
  const agent = createAgent({ db, ...opts });
  const store = createRunStore(db);
  const replay = (runId) => { const run = store.get(runId); const logs = agent.logs(runId); return { run, logs, tl: build(run, logs) }; };
  return { db, agent, store, replay };
}
const stepsBy = (tl, display) => tl.steps.filter((s) => s.display === display).map((s) => s.name);

test('timeline: a completed run replays all 11 steps with their stored durations, tools and facts', () => {
  const { agent, replay } = setup();
  const t = agent.run({ question: 'Which teams want AI training?', keywords: ['ai', 'training'] });
  const { logs, tl } = replay(t.runId);
  assert.equal(tl.status, 'completed');
  assert.equal(tl.steps.length, 11);
  assert.equal(tl.counts.completed, 11);
  assert.deepEqual(tl.gaps, []);
  for (const s of tl.steps) {
    const row = logs.find((l) => l.event === `task:${s.name}`);
    assert.equal(s.durationMs, row.duration_ms, `${s.name}: duration is the stored one`);
    const facts = logs.find((l) => l.event === 'state_updated' && l.detail.task === s.name);
    assert.deepEqual(s.facts, facts ? facts.detail.facts : null, `${s.name}: facts are the stored ones`);
  }
  assert.deepEqual(tl.steps.find((s) => s.name === 'retrieve').tools.map((x) => x.name), ['retrieve']);
  assert.deepEqual(tl.steps.find((s) => s.name === 'recall_memory').tools, [], 'no tool is invented for a step that called none');
  const offsets = tl.steps.map((s) => s.offsetMs);
  assert.deepEqual(offsets, [...offsets].sort((a, b) => a - b), 'chronological order');
  assert.deepEqual(tl.steps.find((s) => s.name === 'retrieve').facts.recordIds.length, tl.steps.find((s) => s.name === 'retrieve').facts.recordsRetrieved);
  assert.equal(tl.steps.find((s) => s.name === 'dedupe').facts.duplicates.length, t.duplicates.length);
  assert.deepEqual(tl.steps.find((s) => s.name === 'rank').facts.keptIds, t.results.map((r) => r.signalId));
  assert.equal(tl.closing.finished.status, 'completed');
  assert.match(tl.why, /queued for human review/);
});

test('timeline: every stored log row is placed exactly once', () => {
  const { agent, replay } = setup();
  agent.run({ question: 'ai training' });
  const t = agent.run({ question: 'leadership training', keywords: ['training', 'leadership'] });
  const { logs, tl } = replay(t.runId);
  const placed = tl.preamble.length
    + tl.steps.reduce((n, s) => n + (s.recorded ? 1 : 0) + (s.facts ? 1 : 0) + s.tools.length + s.decisions.length + s.guardrails.length, 0)
    + tl.closing.decisions.length + tl.closing.events.length + (tl.closing.finished ? 1 : 0) + tl.afterRun.length;
  assert.equal(placed, logs.length);
  const allDecisions = [...tl.preamble.filter((e) => e.type === 'decision').map((e) => e.text), ...tl.steps.flatMap((s) => s.decisions), ...tl.closing.decisions];
  assert.equal(allDecisions.length, logs.filter((l) => l.event === 'decision').length);
});

test('timeline: a failed run shows the failure, the stop decision and the skipped steps', () => {
  const { agent, replay } = setup({ providerConfig: { provider: 'real', real: { enabled: true } } });
  const t = agent.run({ question: 'ai training' });
  const { tl } = replay(t.runId);
  const classify = tl.steps.find((s) => s.name === 'classify');
  assert.equal(tl.status, 'failed');
  assert.equal(classify.display, 'failed');
  assert.ok(classify.errorClass);
  assert.deepEqual(classify.tools.map((x) => `${x.name}:${x.outcome}`), ['classify:failure']);
  assert.ok(classify.decisions.some((d) => /^Stopped: critical task "classify" failed/.test(d)), 'the stop decision sits on the step that caused it');
  assert.deepEqual(stepsBy(tl, 'skipped'), ['apply_memory', 'persist_results', 'create_reviews', 'report', 'save_memory']);
  for (const s of tl.steps.filter((x) => x.display === 'skipped')) { assert.equal(s.durationMs, null); assert.deepEqual(s.tools, []); assert.equal(s.facts, null); }
  assert.match(tl.why, /^Stopped/);
});

test('timeline: a guardrail block is shown as blocked, not as an ordinary failure', () => {
  const tools = TOOLS.map((x) => (x.name === 'rank' ? { ...x, permission: 'send_message' } : x));
  const { agent, replay } = setup({ tools });
  const t = agent.run({ question: 'ai training' });
  const { tl } = replay(t.runId);
  assert.equal(tl.status, 'blocked');
  const rank = tl.steps.find((s) => s.name === 'rank');
  assert.equal(rank.display, 'blocked');
  assert.equal(rank.status, 'failed', 'the task record keeps its stored status');
  assert.equal(rank.errorClass, 'GuardrailViolation');
  assert.ok(rank.decisions.some((d) => /^Stopped: a guardrail blocked "rank"/.test(d)));
  assert.ok(stepsBy(tl, 'skipped').includes('classify'));
  assert.deepEqual(tl.gaps, []);
});

test('timeline: no matching record skips the record steps without inventing events', () => {
  const { agent, replay } = setup();
  const t = agent.run({ question: 'quantum knitting', keywords: ['zzqqxx'] });
  const { tl } = replay(t.runId);
  assert.equal(tl.status, 'completed');
  assert.deepEqual(stepsBy(tl, 'completed'), ['recall_memory', 'retrieve', 'report', 'save_memory']);
  assert.equal(stepsBy(tl, 'skipped').length, 7);
  assert.ok(tl.steps.find((s) => s.name === 'retrieve').decisions.some((d) => /No sample record matched/.test(d)));
  assert.match(tl.why, /No record matched/);
});

test('timeline: a rejected request has no steps and says why', () => {
  const { agent, replay } = setup();
  const t = agent.run({ question: 'ai training', platforms: ['Reddit', 'LinkedIn comments'] });
  const { tl } = replay(t.runId);
  assert.equal(tl.steps.length, 0);
  assert.ok(tl.preamble.some((e) => e.type === 'rejected' && /LinkedIn comments/.test(e.text)));
  assert.match(tl.why, /Request rejected/);
});

test('timeline: identical before and after a restart (file database reopened)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ssd-tl-'));
  const file = path.join(dir, 'restart.sqlite');
  try {
    const first = req('db').open(file);
    const a = setup({}, first.db);
    const t = a.agent.run({ question: 'Which teams want AI training?', keywords: ['ai', 'training'] });
    const before = a.replay(t.runId).tl;
    first.db.close();
    const second = req('db').open(file);
    const after = setup({}, second.db).replay(t.runId).tl;
    second.db.close();
    assert.deepEqual(after, before);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test('timeline: a review decision never rewrites the provider\'s original classification', () => {
  const { agent, replay } = setup();
  const t = agent.run({ question: 'Which teams want AI training?', keywords: ['ai', 'training'] });
  const target = t.results.find((r) => r.code === 'buying');
  const before = replay(t.runId);
  agent.review.decide(target.resultId, { decision: 'correct', correctedLabel: 'general', note: 'Interest only.', reviewer: 'Test Reviewer' });
  const after = replay(t.runId);
  const r = after.run.results.find((x) => x.resultId === target.resultId);
  assert.equal(r.code, 'buying');
  assert.equal(r.label, target.label, 'stored provider label unchanged');
  assert.equal(r.reviewStatus, 'corrected');
  assert.equal(r.decision.correctedLabel, 'General AI interest');
  assert.deepEqual(after.tl.steps.find((s) => s.name === 'classify').facts, before.tl.steps.find((s) => s.name === 'classify').facts, 'the recorded classification facts are unchanged');
  // The review is logged against the run but after it finished: kept apart, run time unchanged.
  assert.equal(after.tl.recordedMs, before.tl.recordedMs);
  assert.equal(after.tl.logRows, before.tl.logRows);
  assert.deepEqual(before.tl.afterRun, []);
  assert.ok(after.tl.afterRun.some((e) => e.event === 'review:correct' && e.component === 'human_review'));
  assert.deepEqual(after.tl.steps, before.tl.steps, 'no step changes because of a later review');
});

test('timeline: missing rows are reported honestly, never filled in', () => {
  const { db, agent, replay } = setup();
  const t = agent.run({ question: 'ai training' });
  db.prepare("DELETE FROM execution_logs WHERE run_id = ? AND (event = 'state_updated' OR event = 'task:rank')").run(t.runId);
  const { tl } = replay(t.runId);
  assert.ok(tl.steps.every((s) => s.facts === null), 'facts not recorded stay null');
  const rank = tl.steps.find((s) => s.name === 'rank');
  assert.equal(rank.display, 'not_recorded');
  assert.equal(rank.durationMs, null);
  assert.ok(tl.gaps.some((g) => /rank/.test(g)), 'the gap is reported');
});
