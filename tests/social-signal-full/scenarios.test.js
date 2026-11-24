// UI redesign Phase 5: the ten isolated scenarios (server/scenarios/). Each must pass on its own and
// together, give the same outcome every time, leave the server's database untouched, make no
// network attempt, and leave the guardrails, the disabled provider and the evidence check as they were.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { req, freshDb } = require('./helpers');

const runner = req('scenarios/runner');
const { SCENARIOS } = req('scenarios/catalog');
const guardrails = req('components/guardrails');
const { createProvider } = req('components/llm/provider');
const { createAgent } = req('agent');
const { createApi } = req('api');

const IDS = ['normal_research', 'duplicate_records', 'no_matching_records', 'excluded_platform', 'invalid_request', 'ambiguous_discussion', 'failed_task', 'outreach_request', 'real_provider_disabled', 'invalid_evidence'];

test('scenarios: the catalog has the ten approved scenarios, in order, each with an expected outcome', () => {
  const c = runner.catalog();
  assert.deepEqual(c.map((s) => s.id), IDS);
  assert.deepEqual(c.map((s) => s.number), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  for (const s of c) { assert.ok(s.expected.length > 20, s.id); assert.ok(['Normal', 'Unusual', 'Invalid', 'Restricted'].includes(s.category)); }
});

for (const id of IDS) {
  test(`scenario ${id}: passes on its own, in an isolated database, with no network attempt`, () => {
    const r = runner.runOne(id);
    assert.equal(r.error, null);
    assert.deepEqual(r.checks.filter((c) => !c.passed), [], `${id}: every check passes`);
    assert.equal(r.passed, true);
    assert.equal(r.networkAttempts, 0);
    assert.equal(r.externalActions, 0);
    assert.ok(r.isolation.databases >= 1 && r.isolation.closed);
    assert.ok(r.runs.length >= 1 && r.runs.every((x) => /^RUN-\d{4}$/.test(x.runId)));
  });
}

test('scenarios: specific outcomes are the ones the catalog promises', () => {
  const by = Object.fromEntries(runner.runAll().results.map((r) => [r.id, r]));
  assert.deepEqual(by.duplicate_records.runs[0].duplicates.map((d) => `${d.id}>${d.duplicateOf}:${d.kind}`).sort(), ['S-009>S-001:same_url', 'S-019>S-005:same_title']);
  assert.equal(by.excluded_platform.runs[0].error.rule, 'platform_scope');
  assert.deepEqual(by.invalid_request.runs.map((r) => r.status), ['rejected', 'rejected']);
  assert.deepEqual(by.ambiguous_discussion.runs[0].results.map((r) => r.signalId).sort(), ['S-901', 'S-902', 'S-903']);
  assert.ok(by.ambiguous_discussion.runs[0].results.every((r) => r.reviewStatus === 'pending'));
  assert.equal(by.failed_task.runs[0].error.class, 'SimulatedTaskFailure');
  assert.equal(by.real_provider_disabled.runs[0].error.class, 'ProviderDisabledError');
  assert.equal(by.invalid_evidence.runs[0].error.rule, 'invalid_evidence');
  assert.deepEqual(by.outreach_request.extra.refusedActions, Object.keys(guardrails.BLOCKED_ACTIONS));
});

test('scenarios: all ten together pass, and the outcome is identical on a second run', () => {
  const a = runner.runAll();
  const b = runner.runAll();
  assert.equal(a.summary.passed, 10);
  assert.equal(a.summary.checksPassed, a.summary.checks);
  assert.equal(a.summary.networkAttempts, 0);
  assert.equal(a.summary.isolatedDatabases, 10);
  assert.deepEqual(a.results.map((r) => r.fingerprint), b.results.map((r) => r.fingerprint));
  assert.deepEqual(a.results.map((r) => r.runs.map((x) => x.results)), b.results.map((r) => r.runs.map((x) => x.results)));
});

test('scenarios: the server\'s own runs, memory, reviews and logs are untouched', () => {
  const db = freshDb();
  const agent = createAgent({ db });
  const t = agent.run({ question: 'Which teams want AI training?', keywords: ['ai', 'training'] });
  agent.review.decide(t.results[0].resultId, { decision: 'approve', note: 'Before the scenarios.', reviewer: 'Local demo reviewer' });
  const api = createApi({ agent, db });
  const snap = () => ({ runs: api.handle('GET', '/api/runs').body, memory: api.handle('GET', '/api/memory').body, reviews: api.handle('GET', '/api/reviews').body, logs: agent.logs().length });
  const before = snap();
  const all = api.handle('POST', '/api/scenarios/run-all');
  assert.equal(all.status, 200);
  assert.equal(all.body.mainDatabase.unchanged, true);
  assert.deepEqual(all.body.mainDatabase.before, all.body.mainDatabase.after);
  const one = api.handle('POST', '/api/scenarios/invalid_evidence');
  assert.equal(one.status, 200);
  assert.equal(one.body.mainDatabase.unchanged, true);
  assert.deepEqual(snap(), before);
});

test('scenarios: the API serves the catalog and refuses unknown scenarios and wrong methods', () => {
  const db = freshDb();
  const api = createApi({ agent: createAgent({ db }), db });
  const c = api.handle('GET', '/api/scenarios');
  assert.equal(c.status, 200);
  assert.equal(c.body.scenarios.length, 10);
  assert.match(c.body.note, /separate from the fictional benchmark[\s\S]*not evidence of real-world lead discovery/);
  assert.equal(api.handle('POST', '/api/scenarios/no_such_scenario').status, 404);
  assert.equal(api.handle('GET', '/api/scenarios/normal_research').status, 405);
});

test('scenarios: afterwards, blocked actions stay blocked, the real provider stays disabled, evidence checks are unchanged', () => {
  runner.runAll();
  for (const action of Object.keys(guardrails.BLOCKED_ACTIONS)) assert.throws(() => guardrails.checkAction(action), (e) => e.name === 'GuardrailViolation', action);
  const real = createProvider({ provider: 'real', real: { enabled: true } });
  assert.equal(real.describe().enabled, false);
  assert.throws(() => real.classify({ id: 'S-001', title: 'AI training', excerpt: '' }), (e) => e.name === 'ProviderDisabledError');
  const rec = { id: 'S-001', title: 'Looking for an AI upskilling program', excerpt: '' };
  assert.throws(() => guardrails.checkEvidence({ code: 'buying', evidence: [{ field: 'title', text: 'AI', start: 0, end: 2 }] }, rec), (e) => e.rule === 'invalid_evidence');
  const at = rec.title.indexOf('AI');
  assert.equal(guardrails.checkEvidence({ code: 'buying', evidence: [{ field: 'title', text: 'AI', start: at, end: at + 2 }] }, rec), true);
  // The shared simulated provider is unaffected by scenario 10's wrapper.
  const db = freshDb();
  const agent = createAgent({ db });
  const t = agent.run({ question: 'Which teams want AI training?', keywords: ['ai', 'training'] });
  assert.equal(t.status, 'completed');
  assert.equal(agent.provider().name, 'simulated-rules');
});

test('scenarios: a scenario that throws is reported as FAIL with the reason, never as a pass', () => {
  SCENARIOS.push({ id: 'zz_throws', number: 99, category: 'Invalid', title: 'Throws', description: '', request: {}, expected: 'n/a', run() { throw new TypeError('deliberate test failure'); } });
  try {
    const r = runner.runOne('zz_throws');
    assert.equal(r.passed, false);
    assert.deepEqual(r.error, { class: 'TypeError', message: 'deliberate test failure' });
    assert.ok(r.checks.some((c) => !c.passed && /deliberate test failure/.test(c.actual)));
  } finally {
    SCENARIOS.pop();
  }
  assert.equal(runner.runOne('no_such_id'), null);
});
