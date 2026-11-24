/*
 * Timeline builder for the Live Agent Loop replay. Pure function, no page access: it turns a stored
 * run (GET /api/runs/:id) and its execution log rows (GET /api/runs/:id/logs) into an ordered list
 * of what was actually recorded. It invents nothing: a step with no log rows is shown as skipped or
 * "not recorded", and every duration and offset comes from a stored row.
 *
 * How log rows are placed (they are written in this order by the orchestrator):
 *   before the first step  system prompt loaded, request accepted/rejected, plan created
 *   inside a step          tool calls, state_updated facts, guardrail events, step decisions,
 *                          then the step's own "task:<name>" row with its duration and outcome
 *   after a step           "Stopped: ..." / "Continued: ..." decisions belong to the step before
 *   at the end             run_finished
 *   after the run          rows written later against the same run (a human review decision,
 *                          for example) are kept apart in afterRun; they are not part of the run
 *
 * Loaded in the browser as window.SSD.timeline, and by Node tests through require().
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.SSD = root.SSD || {}; root.SSD.timeline = factory(); }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const KIND = { create_reviews: 'HUMAN REVIEW', report: 'SYNTHESIS' };
  const DISPLAY = { success: 'completed', blocked: 'blocked', failure: 'failed' };
  const AFTER_STEP = /^(Stopped|Continued):/;

  function build(run, logs) {
    const t0 = logs.length ? Date.parse(logs[0].ts) : null;
    const offset = (ts) => (t0 === null || !ts ? null : Date.parse(ts) - t0);
    const steps = (run.tasks || []).map((t) => ({
      seq: t.seq, name: t.name, component: t.component || null, tool: t.tool || null, critical: t.critical !== false, purpose: t.purpose || null,
      status: t.status, display: null, kind: KIND[t.name] || 'SEQUENTIAL', outcome: t.error || t.detail || null,
      durationMs: null, offsetMs: null, errorClass: null, recorded: false, tools: [], facts: null, decisions: [], guardrails: [],
    }));
    const byName = Object.fromEntries(steps.map((s) => [s.name, s]));
    const preamble = [];
    const closing = { decisions: [], events: [], finished: null };
    const afterRun = [];
    const gaps = [];
    let buffer = [];
    let inSteps = false;
    let lastStep = null;

    for (const l of logs) {
      const d = l.detail || {};
      const at = { ts: l.ts, offsetMs: offset(l.ts), outcome: l.outcome };
      if (closing.finished) {
        afterRun.push({ component: l.component, event: l.event, outcome: l.outcome, detail: d, ts: l.ts });
      } else if (l.event.startsWith('task:')) {
        inSteps = true;
        const s = byName[l.event.slice(5)];
        if (!s) { gaps.push(`A log row names an unplanned step "${l.event.slice(5)}".`); continue; }
        Object.assign(s, { recorded: true, display: DISPLAY[l.outcome] || l.outcome, durationMs: l.duration_ms, offsetMs: at.offsetMs, errorClass: l.error_class || null });
        if (d.message && !s.outcome) s.outcome = d.message;
        for (const e of buffer) {
          if (e.type === 'tool') s.tools.push(e);
          else if (e.type === 'decision') s.decisions.push(e.text);
          else s.guardrails.push(e);
        }
        buffer = [];
        lastStep = s;
      } else if (l.event === 'state_updated') {
        inSteps = true;
        if (byName[d.task]) byName[d.task].facts = d.facts || null;
      } else if (l.event.startsWith('tool:')) {
        inSteps = true;
        buffer.push({ type: 'tool', name: d.tool || l.event.slice(5), outcome: l.outcome, durationMs: l.duration_ms, errorClass: l.error_class || null, message: d.message || null, ...at });
      } else if (l.event === 'decision') {
        const text = d.reason ? `${d.text} ${d.reason}` : d.text;
        if (!inSteps) preamble.push({ type: 'decision', text, ...at });
        else if (AFTER_STEP.test(d.text) && lastStep) lastStep.decisions.push(text);
        else buffer.push({ type: 'decision', text, ...at });
      } else if (l.event === 'run_finished') {
        closing.finished = { status: d.status, ...at };
      } else if (!inSteps) {
        preamble.push(preambleEvent(l, d, at));
      } else {
        buffer.push({ type: 'event', component: l.component, event: l.event, outcome: l.outcome, detail: d, ...at });
      }
    }
    for (const e of buffer) (e.type === 'decision' ? closing.decisions : closing.events).push(e.type === 'decision' ? e.text : e);

    for (const s of steps) {
      if (s.recorded) {
        if ((s.display === 'completed') !== (s.status === 'completed')) gaps.push(`Step ${s.name}: the log says "${s.display}" but the task record says "${s.status}".`);
        continue;
      }
      s.display = s.status === 'skipped' ? 'skipped' : 'not_recorded';
      if (s.status !== 'skipped') gaps.push(`Step ${s.name} is "${s.status}" in the task record but has no execution log row.`);
    }
    if (!closing.finished && logs.length) gaps.push('No run_finished row was recorded.');

    const counts = { total: steps.length };
    for (const k of ['completed', 'failed', 'blocked', 'skipped', 'not_recorded']) counts[k] = steps.filter((s) => s.display === k).length;
    // Run time: first row to run_finished (later rows, such as reviews, are not part of the run).
    const end = closing.finished ? Date.parse(closing.finished.ts) : (logs.length ? Date.parse(logs[logs.length - 1].ts) : null);
    return {
      runId: run.runId, question: run.question, status: run.status, provider: run.provider, finishedAt: run.finishedAt,
      recordedMs: t0 === null ? null : end - t0, logRows: logs.length - afterRun.length,
      preamble, steps, closing, afterRun, counts, gaps, why: why(run, steps, preamble, closing),
    };
  }

  function preambleEvent(l, d, at) {
    if (l.component === 'system_prompt') return { type: 'prompt', text: `System prompt ${d.id} v${d.version} (#${d.hash}) loaded; interpreted by the provider: ${d.interpretedByProvider ? 'yes' : 'no'}.`, ...at };
    if (l.event === 'request_rejected') return { type: 'rejected', text: `Request rejected: ${d.message}`, errorClass: l.error_class, ...at };
    if (l.event === 'plan_created') return { type: 'plan', text: `Plan created: ${(d.tasks || []).length} subtasks, run in order.`, ...at };
    if (l.event === 'planning_failed') return { type: 'rejected', text: `Planning failed: ${d.message}`, errorClass: l.error_class, ...at };
    return { type: 'event', text: `${l.component}: ${l.event}`, ...at };
  }

  /** One plain sentence on why the agent stopped, continued or handed over to a person. */
  function why(run, steps, preamble, closing) {
    const stopped = steps.flatMap((s) => s.decisions).find((d) => /^Stopped:/.test(d));
    const rejected = preamble.find((e) => e.type === 'rejected');
    if (run.status === 'rejected' || (rejected && !steps.length)) return rejected ? rejected.text : 'The request was rejected before planning.';
    if (stopped) return stopped;
    const pending = (run.results || []).filter((r) => r.reviewStatus === 'pending').length;
    const total = (run.results || []).length;
    if (run.status === 'completed_with_warnings') return `A non-critical step failed and the agent continued. ${total} result(s) saved; ${pending} waiting for human review.`;
    if (!total) return 'No record matched, so the record steps were skipped and the run completed with nothing to review.';
    return `Every step completed. ${total} result(s) were queued for human review; ${pending} still waiting for a person.`;
  }

  return { build };
}));
