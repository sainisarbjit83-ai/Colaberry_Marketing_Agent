/*
 * Read-only views of stored runs, results and review decisions, for the UI's history, trace,
 * results and review screens. Everything is reconstructed from the local SQLite tables; nothing is
 * written here.
 *
 * A result carries two separate things that are never merged:
 *   - the simulated provider's ORIGINAL classification (run_results.code / label, evidence,
 *     reasoning, and the rule strength recorded by the classify step), which a review never changes
 *   - the human review (review_decisions), shown alongside it
 */
'use strict';

const { STEPS } = require('./components/planner');
// Fixed step metadata (component, tool, critical, purpose) from the planner, joined by task name.
const STEP_META = Object.fromEntries(STEPS.map((x) => [x.name, { component: x.component, tool: x.tool || null, critical: x.critical, purpose: x.purpose }]));

const RESULT_SQL = `SELECT rr.id, rr.run_id, rr.signal_id, rr.rank, rr.score, rr.code, rr.label, rr.evidence_json, rr.reasoning_json, rr.review_status,
    s.title, s.excerpt, s.platform, s.url, s.post_date, s.is_sample, r.question AS run_question,
    rd.decision, rd.corrected_label, rd.note, rd.reviewer, rd.decided_at
  FROM run_results rr
  JOIN sample_signals s ON s.id = rr.signal_id
  JOIN research_runs r ON r.id = rr.run_id
  LEFT JOIN review_decisions rd ON rd.result_id = rr.id`;

function createRunStore(db) {
  /** Rule strengths recorded by each run's classify step, keyed by run id then record id. */
  function ruleStrengths(runIds) {
    const out = {};
    const q = db.prepare("SELECT detail_json FROM execution_logs WHERE run_id = ? AND event = 'state_updated' ORDER BY id");
    for (const id of new Set(runIds)) {
      const row = q.all(id).map((x) => JSON.parse(x.detail_json)).find((d) => d.task === 'classify');
      out[id] = (row && row.facts && row.facts.ruleStrengths) || null;
    }
    return out;
  }

  function mapResults(rows) {
    const strengths = ruleStrengths(rows.map((r) => r.run_id));
    return rows.map((r) => ({
      resultId: r.id, runId: r.run_id, runQuestion: r.run_question, signalId: r.signal_id, rank: r.rank, score: r.score,
      code: r.code, label: r.label, ruleStrength: strengths[r.run_id] ? strengths[r.run_id][r.signal_id] || null : null,
      title: r.title, excerpt: r.excerpt, platform: r.platform,
      source: { id: r.signal_id, platform: r.platform, url: r.url, post_date: r.post_date, sample: r.is_sample === 1 },
      evidence: JSON.parse(r.evidence_json), reasoning: JSON.parse(r.reasoning_json), reviewStatus: r.review_status,
      decision: r.decision ? { decision: r.decision, correctedLabel: r.corrected_label, note: r.note, reviewer: r.reviewer, decidedAt: r.decided_at } : null,
    }));
  }

  function list() {
    return db.prepare(`SELECT r.id, r.question, r.status, r.provider, r.created_at, r.finished_at,
        (SELECT COUNT(*) FROM run_results x WHERE x.run_id = r.id) AS results,
        (SELECT COUNT(*) FROM run_results x WHERE x.run_id = r.id AND x.review_status = 'pending') AS pending
      FROM research_runs r ORDER BY r.id DESC`).all()
      .map((r) => ({ runId: r.id, question: r.question, status: r.status, provider: r.provider, createdAt: r.created_at, finishedAt: r.finished_at, results: Number(r.results), pending: Number(r.pending) }));
  }

  function get(runId) {
    const run = db.prepare('SELECT * FROM research_runs WHERE id = ?').get(runId);
    if (!run) return null;
    const tasks = db.prepare('SELECT seq, name, status, detail, error FROM research_tasks WHERE run_id = ? ORDER BY seq').all(runId).map((t) => ({ ...t, ...(STEP_META[t.name] || {}) }));
    const results = mapResults(db.prepare(`${RESULT_SQL} WHERE rr.run_id = ? ORDER BY rr.rank`).all(runId));
    const prompt = db.prepare("SELECT detail_json FROM execution_logs WHERE run_id = ? AND component = 'system_prompt' ORDER BY id LIMIT 1").get(runId);
    const decisions = db.prepare("SELECT detail_json FROM execution_logs WHERE run_id = ? AND event = 'decision' ORDER BY id").all(runId).map((d) => JSON.parse(d.detail_json).text);
    return {
      runId, question: run.question, status: run.status, provider: run.provider, createdAt: run.created_at, finishedAt: run.finished_at,
      request: JSON.parse(run.context_json || '{}'), systemPrompt: prompt ? JSON.parse(prompt.detail_json) : null, decisions, tasks, results,
    };
  }

  /** The review queue across all runs: pending results (oldest run first) and decided ones (newest decision first). */
  function queue() {
    const pending = mapResults(db.prepare(`${RESULT_SQL} WHERE rr.review_status = 'pending' ORDER BY rr.run_id, rr.rank`).all());
    const completed = mapResults(db.prepare(`${RESULT_SQL} WHERE rr.review_status <> 'pending' ORDER BY rd.decided_at DESC, rr.id`).all());
    return { pending, completed, counts: { pending: pending.length, completed: completed.length } };
  }

  /** Every review decision ever recorded: the audit history, which clearing memory does not touch. */
  function reviews() {
    return db.prepare(`SELECT rd.id, rd.result_id, rd.decision, rd.corrected_label, rd.note, rd.reviewer, rd.decided_at, rr.run_id, rr.signal_id, rr.label
      FROM review_decisions rd JOIN run_results rr ON rr.id = rd.result_id ORDER BY rd.decided_at DESC, rd.id`).all()
      .map((r) => ({ reviewId: r.id, resultId: r.result_id, runId: r.run_id, signalId: r.signal_id, decision: r.decision, originalLabel: r.label, correctedLabel: r.corrected_label, note: r.note, reviewer: r.reviewer, decidedAt: r.decided_at }));
  }

  return { list, get, queue, reviews };
}

module.exports = { createRunStore };
