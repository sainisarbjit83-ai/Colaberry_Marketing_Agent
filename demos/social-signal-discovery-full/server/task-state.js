/*
 * Task state for one run: a structured, read-only summary rebuilt entirely from the local SQLite
 * tables, for the workspace's Task State panel and its JSON view. Nothing is written here.
 *
 * Where each part comes from:
 *   run, goal, request, status      research_runs
 *   subtasks                        research_tasks
 *   classification counts, reviews  run_results (+ review_decisions through review_status)
 *   records retrieved, duplicates,  execution_logs rows with event "state_updated", written by each
 *   earlier runs recalled           step as it completed
 *   decisions, stop reason          execution_logs rows with event "decision"
 *
 * A fact a run never recorded (for example a run that stopped before retrieval, or a run stored
 * before "state_updated" rows existed) is null, never a guessed 0.
 */
'use strict';

const SCHEMA = 'ssd.task_state.v1';
const UNFINISHED = new Set(['planned', 'running']);

function createTaskState(db) {
  const runRow = db.prepare('SELECT * FROM research_runs WHERE id = ?');
  const taskRows = db.prepare('SELECT seq, name, status, detail, error FROM research_tasks WHERE run_id = ? ORDER BY seq');
  const resultRows = db.prepare('SELECT code, review_status FROM run_results WHERE run_id = ?');
  const logRows = db.prepare("SELECT event, detail_json FROM execution_logs WHERE run_id = ? AND event IN ('state_updated', 'decision') ORDER BY id");

  /** The task state for runId, or null when the run does not exist. */
  function get(runId) {
    const run = runRow.get(runId);
    if (!run) return null;
    const tasks = taskRows.all(runId).map((t) => ({ seq: t.seq, name: t.name, status: t.status, outcome: t.error || t.detail || null }));
    const results = resultRows.all(runId);
    const logs = logRows.all(runId).map((l) => ({ event: l.event, detail: JSON.parse(l.detail_json) }));
    const facts = {};
    for (const l of logs) if (l.event === 'state_updated') facts[l.detail.task] = l.detail.facts;
    const decisions = logs.filter((l) => l.event === 'decision').map((l) => l.detail);

    const byStatus = (s) => tasks.filter((t) => t.status === s).map((t) => t.name);
    const count = (field, value) => results.filter((r) => r[field] === value).length;
    const fact = (task, key) => (facts[task] && facts[task][key] !== undefined ? facts[task][key] : null);
    const pending = count('review_status', 'pending');
    const stop = decisions.find((d) => /^(Stopped|Request rejected|Planning failed)/.test(d.text));

    return {
      schema: SCHEMA,
      run_id: run.id,
      user_goal: run.question,
      current_status: run.status,
      provider: run.provider,
      started_at: run.started_at,
      finished_at: run.finished_at,
      request: JSON.parse(run.context_json || '{}'),
      subtasks: {
        total: tasks.length,
        completed: byStatus('completed'),
        pending: tasks.filter((t) => UNFINISHED.has(t.status)).map((t) => t.name),
        skipped: byStatus('skipped'),
        failed: byStatus('failed'),
        list: tasks,
      },
      known_facts: {
        records_retrieved: fact('retrieve', 'recordsRetrieved'),
        duplicates_removed: fact('dedupe', 'duplicatesRemoved'),
        records_kept: fact('rank', 'recordsKept'),
        results_saved: results.length,
        classification_counts: { buying: count('code', 'buying'), general: count('code', 'general'), none: count('code', 'none') },
      },
      memory: {
        previous_runs_recalled: fact('recall_memory', 'priorRuns'),
        records_processed_before: fact('recall_memory', 'recordsProcessedBefore'),
        records_with_earlier_review: fact('apply_memory', 'recordsWithEarlierReview'),
      },
      human_review: {
        total: results.length,
        pending,
        approved: count('review_status', 'approved'),
        rejected: count('review_status', 'rejected'),
        corrected: count('review_status', 'corrected'),
      },
      unresolved: pending ? [`${pending} result(s) waiting for human review`] : [],
      stop_reason: stop ? (stop.reason ? `${stop.text} ${stop.reason}` : stop.text) : null,
      decisions: decisions.map((d) => d.text),
      sources: {
        counts: 'research_tasks, run_results',
        facts: 'execution_logs (state_updated rows written by each step)',
        note: 'Rebuilt from the local database. Fictional sample records; simulated provider.',
      },
    };
  }

  return { get, SCHEMA };
}

module.exports = { createTaskState, SCHEMA };
