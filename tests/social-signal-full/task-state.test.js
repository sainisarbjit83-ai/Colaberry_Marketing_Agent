// UI redesign Phase 2: the read-only task state (server/task-state.js) and its API route. Every
// number must agree with the run trace the orchestrator returned and with the database.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { req, freshDb } = require('./helpers');

const { createAgent } = req('agent');
const { createTaskState, SCHEMA } = req('task-state');
const { createApi } = req('api');

function setup(opts = {}) {
  const db = freshDb();
  const agent = createAgent({ db, ...opts });
  return { db, agent, ts: createTaskState(db), api: createApi({ agent, db }) };
}
const countBy = (results, code) => results.filter((r) => r.code === code).length;
const retrievedFromPlan = (t) => Number(/^(\d+) candidate/.exec(t.plan.find((p) => p.name === 'retrieve').detail)[1]);

test('task state: a completed run matches its trace exactly', () => {
  const { agent, ts } = setup();
  const t = agent.run({ question: 'Which teams want AI training?', keywords: ['ai', 'training'] });
  const s = ts.get(t.runId);
  assert.equal(s.schema, SCHEMA);
  assert.equal(s.run_id, t.runId);
  assert.equal(s.user_goal, 'Which teams want AI training?');
  assert.equal(s.current_status, 'completed');
  assert.equal(s.known_facts.records_retrieved, retrievedFromPlan(t));
  assert.equal(s.known_facts.duplicates_removed, t.duplicates.length);
  assert.equal(s.known_facts.results_saved, t.results.length);
  assert.deepEqual(s.known_facts.classification_counts, { buying: countBy(t.results, 'buying'), general: countBy(t.results, 'general'), none: countBy(t.results, 'none') });
  assert.equal(s.human_review.pending, t.pendingReviews.length);
  assert.deepEqual(s.subtasks.completed, t.plan.filter((p) => p.status === 'completed').map((p) => p.name));
  assert.equal(s.subtasks.total, 11);
  assert.deepEqual(s.subtasks.pending, []);
  assert.deepEqual(s.decisions, t.decisions);
  assert.deepEqual(s.unresolved, [`${t.pendingReviews.length} result(s) waiting for human review`]);
  assert.equal(s.stop_reason, null);
  assert.deepEqual(s.request.keywords, ['ai', 'training']);
});

test('task state: valid JSON that survives a round trip unchanged', () => {
  const { agent, ts } = setup();
  const t = agent.run({ question: 'ai training' });
  const s = ts.get(t.runId);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
});

test('task state: memory recall agrees with the trace of the second run', () => {
  const { agent, ts } = setup();
  agent.run({ question: 'Which teams want AI training?', keywords: ['ai', 'training'] });
  const t2 = agent.run({ question: 'Follow-up: leadership training demand', keywords: ['training', 'leadership', 'ai'] });
  const s = ts.get(t2.runId);
  assert.deepEqual(s.memory.previous_runs_recalled, t2.recalled.priorRuns.map((p) => ({ runId: p.runId, sharedKeywords: p.sharedKeywords })));
  assert.equal(s.memory.previous_runs_recalled[0].runId, 'RUN-0001');
  assert.equal(s.memory.records_processed_before, t2.recalled.processedIds.length);
});

test('task state: a review decision moves one result from pending to approved', () => {
  const { agent, ts } = setup();
  const t = agent.run({ question: 'ai training' });
  const before = ts.get(t.runId).human_review;
  agent.review.decide(t.results[0].resultId, { decision: 'approve', note: 'Clear intent.', reviewer: 'Test Reviewer' });
  const after = ts.get(t.runId).human_review;
  assert.equal(after.pending, before.pending - 1);
  assert.equal(after.approved, before.approved + 1);
  assert.equal(after.total, before.total);
});

test('task state: an excluded platform gives a rejected run with no invented facts', () => {
  const { agent, ts } = setup();
  const t = agent.run({ question: 'ai training', platforms: ['Reddit', 'LinkedIn comments'] });
  const s = ts.get(t.runId);
  assert.equal(s.current_status, 'rejected');
  assert.equal(s.subtasks.total, 0);
  assert.equal(s.known_facts.records_retrieved, null, 'never retrieved, so not recorded rather than 0');
  assert.equal(s.known_facts.duplicates_removed, null);
  assert.equal(s.memory.previous_runs_recalled, null);
  assert.equal(s.human_review.pending, 0);
  assert.match(s.stop_reason, /Request rejected[\s\S]*LinkedIn comments/);
});

test('task state: no matching records skips the record steps and reports zero retrieved', () => {
  const { agent, ts } = setup();
  const t = agent.run({ question: 'quantum knitting', keywords: ['zzqqxx'] });
  const s = ts.get(t.runId);
  assert.equal(s.current_status, 'completed');
  assert.equal(s.known_facts.records_retrieved, 0);
  assert.equal(s.known_facts.duplicates_removed, null, 'dedupe was skipped');
  assert.ok(s.subtasks.skipped.includes('dedupe') && s.subtasks.skipped.includes('classify'));
  assert.deepEqual(s.unresolved, []);
});

test('task state: the disabled real provider gives a failed run with its stop reason', () => {
  const { agent, ts } = setup({ providerConfig: { provider: 'real', real: { enabled: true } } });
  const t = agent.run({ question: 'ai training' });
  const s = ts.get(t.runId);
  assert.equal(s.current_status, 'failed');
  assert.deepEqual(s.subtasks.failed, ['classify']);
  assert.ok(s.subtasks.skipped.length > 0);
  assert.match(s.stop_reason, /Stopped: critical task "classify" failed/);
});

test('task state: a run without step facts shows null facts but database counts', () => {
  const { db, agent, ts } = setup();
  const t = agent.run({ question: 'ai training' });
  db.prepare("DELETE FROM execution_logs WHERE run_id = ? AND event = 'state_updated'").run(t.runId);
  const s = ts.get(t.runId);
  assert.equal(s.known_facts.records_retrieved, null);
  assert.equal(s.known_facts.results_saved, t.results.length);
  assert.equal(s.human_review.pending, t.pendingReviews.length);
});

test('task state: unknown run is null; the API route returns 200, 404 and 405', () => {
  const { agent, ts, api } = setup();
  assert.equal(ts.get('RUN-9999'), null);
  const t = agent.run({ question: 'ai training' });
  const ok = api.handle('GET', `/api/runs/${t.runId}/state`);
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body, ts.get(t.runId));
  assert.equal(api.handle('GET', '/api/runs/RUN-9999/state').status, 404);
  assert.equal(api.handle('POST', `/api/runs/${t.runId}/state`, {}).status, 405);
});

test('task state: reading it writes nothing', () => {
  const { db, agent, ts } = setup();
  const t = agent.run({ question: 'ai training' });
  const counts = () => ['research_runs', 'research_tasks', 'run_results', 'execution_logs', 'memory_records', 'review_decisions'].map((x) => db.prepare(`SELECT COUNT(*) n FROM ${x}`).get().n);
  const before = counts();
  ts.get(t.runId); ts.get(t.runId);
  assert.deepEqual(counts(), before);
});
