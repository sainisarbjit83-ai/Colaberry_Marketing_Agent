// UI redesign Phase 4: the review queue and enriched results (server/run-store.js), and the review
// rules they rely on. Results must match the database, evidence must match the original record,
// decisions must persist, and the provider's original classification must never change.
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
const { createTaskState } = req('task-state');
const { createApi } = req('api');

function setup(db = freshDb()) {
  const agent = createAgent({ db });
  return { db, agent, store: createRunStore(db), ts: createTaskState(db), api: createApi({ agent, db }) };
}
const REVIEWER = 'Local demo reviewer';
const decide = (agent, id, extra) => agent.review.decide(id, { reviewer: REVIEWER, note: 'Test note.', ...extra });

test('review queue: every pending result matches the database and the trace', () => {
  const { db, agent, store } = setup();
  const t = agent.run({ question: 'Which teams want AI training?', keywords: ['ai', 'training'] });
  const q = store.queue();
  assert.equal(q.counts.pending, t.results.length);
  assert.equal(q.counts.completed, 0);
  for (const r of q.pending) {
    const row = db.prepare('SELECT * FROM run_results WHERE id = ?').get(r.resultId);
    const rec = db.prepare('SELECT * FROM sample_signals WHERE id = ?').get(r.signalId);
    const fromTrace = t.results.find((x) => x.resultId === r.resultId);
    assert.equal(r.label, row.label); assert.equal(r.code, row.code); assert.equal(r.rank, row.rank); assert.equal(r.score, row.score);
    assert.deepEqual(r.evidence, JSON.parse(row.evidence_json));
    assert.deepEqual(r.reasoning, JSON.parse(row.reasoning_json));
    assert.equal(r.title, rec.title); assert.equal(r.excerpt, rec.excerpt); assert.equal(r.platform, rec.platform);
    assert.equal(r.source.post_date, rec.post_date); assert.equal(r.source.url, rec.url); assert.equal(r.source.sample, true);
    assert.equal(r.ruleStrength, fromTrace.ruleStrength, 'rule strength is the one the provider gave');
    assert.equal(r.runQuestion, 'Which teams want AI training?');
    assert.equal(r.decision, null);
  }
});

test('review queue: every evidence phrase is found at its stated position in the original record', () => {
  const { agent, store } = setup();
  agent.run({ question: 'Which teams want AI training?', keywords: ['ai', 'training'] });
  let phrases = 0;
  for (const r of store.queue().pending) {
    for (const e of r.evidence) {
      phrases += 1;
      assert.equal(r[e.field].slice(e.start, e.end).toLowerCase(), e.text.toLowerCase(), `${r.signalId}: "${e.text}" at ${e.field}[${e.start}:${e.end}]`);
    }
    if (r.code !== 'none') assert.ok(r.evidence.length > 0, `${r.signalId}: a relevant classification has evidence`);
  }
  assert.ok(phrases > 10);
});

test('review queue: approve, reject and correct persist, and move results to completed', () => {
  const { db, agent, store } = setup();
  const t = agent.run({ question: 'Which teams want AI training?', keywords: ['ai', 'training'] });
  const [a, b, c] = t.results.filter((r) => r.code === 'buying');
  for (const [r, extra] of [[a, { decision: 'approve' }], [b, { decision: 'reject' }], [c, { decision: 'correct', correctedLabel: 'general' }]]) {
    const d = decide(agent, r.resultId, extra);
    assert.deepEqual(d.externalActions, []);
    assert.match(d.decidedAt, /^\d{4}-\d{2}-\d{2}T/);
  }
  const q = store.queue();
  assert.equal(q.counts.completed, 3);
  assert.equal(q.counts.pending, t.results.length - 3);
  const done = Object.fromEntries(q.completed.map((r) => [r.resultId, r]));
  assert.equal(done[a.resultId].reviewStatus, 'approved');
  assert.equal(done[b.resultId].reviewStatus, 'rejected');
  assert.equal(done[c.resultId].reviewStatus, 'corrected');
  assert.equal(done[c.resultId].decision.correctedLabel, 'General AI interest');
  assert.equal(done[a.resultId].decision.reviewer, REVIEWER);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM review_decisions').get().n, 3);
});

test('review rules: a correction needs a label and a note; every decision needs a note', () => {
  const { agent, api } = setup();
  const t = agent.run({ question: 'ai training' });
  const id = encodeURIComponent(t.results[0].resultId);
  const post = (body) => api.handle('POST', `/api/reviews/${decodeURIComponent(id)}`, body);
  const noLabel = post({ decision: 'correct', note: 'Wrong label.', reviewer: REVIEWER });
  assert.equal(noLabel.status, 400); assert.equal(noLabel.body.error.rule, 'label_required');
  const noNote = post({ decision: 'correct', correctedLabel: 'none', note: '', reviewer: REVIEWER });
  assert.equal(noNote.status, 400); assert.equal(noNote.body.error.rule, 'note_required');
  const approveNoNote = post({ decision: 'approve', note: '   ', reviewer: REVIEWER });
  assert.equal(approveNoNote.status, 400);
  const sameLabel = post({ decision: 'correct', correctedLabel: t.results[0].code, note: 'Same.', reviewer: REVIEWER });
  assert.equal(sameLabel.status, 400); assert.equal(sameLabel.body.error.rule, 'label_unchanged');
  assert.equal(agent.review.get(t.results[0].resultId).decision, null, 'nothing was recorded by refused requests');
});

test('review rules: a recorded decision cannot be changed, and repeating it adds nothing', () => {
  const { db, agent, api } = setup();
  const t = agent.run({ question: 'ai training' });
  const id = t.results[0].resultId;
  decide(agent, id, { decision: 'approve' });
  assert.equal(decide(agent, id, { decision: 'approve' }).alreadyRecorded, true);
  const change = api.handle('POST', `/api/reviews/${id}`, { decision: 'reject', note: 'Changed my mind.', reviewer: REVIEWER });
  assert.equal(change.status, 409);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM review_decisions WHERE result_id = ?').get(id).n, 1);
  assert.equal(agent.review.get(id).status, 'approved');
});

test('review: the provider\'s original classification never changes, and the timeline stays the same', () => {
  const { db, agent, store } = setup();
  const t = agent.run({ question: 'Which teams want AI training?', keywords: ['ai', 'training'] });
  const snapshot = () => db.prepare('SELECT id, code, label, evidence_json, reasoning_json, rank, score FROM run_results WHERE run_id = ? ORDER BY id').all(t.runId).map((r) => ({ ...r }));
  const before = snapshot();
  const tlBefore = build(store.get(t.runId), agent.logs(t.runId));
  const [a, b, c] = t.results;
  decide(agent, a.resultId, { decision: 'approve' });
  decide(agent, b.resultId, { decision: 'reject' });
  decide(agent, c.resultId, { decision: 'correct', correctedLabel: c.code === 'general' ? 'none' : 'general' });
  assert.deepEqual(snapshot(), before, 'code, label, evidence, reasoning, rank and score untouched');
  const tlAfter = build(store.get(t.runId), agent.logs(t.runId));
  assert.deepEqual(tlAfter.steps, tlBefore.steps);
  assert.equal(tlAfter.recordedMs, tlBefore.recordedMs);
  assert.deepEqual(tlAfter.afterRun.map((e) => e.event), ['review:approve', 'review:reject', 'review:correct'], 'reviews are kept outside the run timeline');
});

test('review: task-state counts follow each decision', () => {
  const { agent, ts } = setup();
  const t = agent.run({ question: 'ai training' });
  const total = t.results.length;
  decide(agent, t.results[0].resultId, { decision: 'approve' });
  decide(agent, t.results[1].resultId, { decision: 'reject' });
  const r = ts.get(t.runId).human_review;
  assert.deepEqual({ ...r }, { total, pending: total - 2, approved: 1, rejected: 1, corrected: 0 });
});

test('review: decisions and enriched results survive a restart (file database reopened)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ssd-rq-'));
  const file = path.join(dir, 'rq.sqlite');
  try {
    const one = req('db').open(file);
    const a = setup(one.db);
    const t = a.agent.run({ question: 'ai training' });
    decide(a.agent, t.results[0].resultId, { decision: 'correct', correctedLabel: t.results[0].code === 'general' ? 'none' : 'general' });
    const before = a.store.queue();
    one.db.close();
    const two = req('db').open(file);
    const after = setup(two.db).store.queue();
    two.db.close();
    assert.deepEqual(after, before);
    assert.equal(after.completed[0].label, t.results[0].label, 'original label kept');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test('review queue: a run stored without rule strengths shows null, and the API route works', () => {
  const { db, agent, api } = setup();
  const t = agent.run({ question: 'ai training' });
  const ok = api.handle('GET', '/api/review-queue');
  assert.equal(ok.status, 200);
  assert.ok(ok.body.pending.every((r) => ['strong', 'moderate', 'weak'].includes(r.ruleStrength)));
  db.prepare("DELETE FROM execution_logs WHERE run_id = ? AND event = 'state_updated'").run(t.runId);
  assert.ok(api.handle('GET', '/api/review-queue').body.pending.every((r) => r.ruleStrength === null), 'not recorded, never guessed');
  assert.equal(api.handle('POST', '/api/review-queue', {}).status, 405);
});
