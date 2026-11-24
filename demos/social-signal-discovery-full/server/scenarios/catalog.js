/*
 * The ten scenario definitions. Each one gets its own throwaway in-memory database and agent from
 * the runner (ctx.isolated), runs real agent code against fictional records, and returns checks of
 * expected versus actual behavior. These are SOFTWARE behavior checks: they never feed the
 * fictional benchmark's quality score and say nothing about real-world lead discovery.
 *
 * Controlled conditions are created only inside the isolated agent:
 *   6  three extra fictional ambiguous records inserted into the isolated sample table
 *   7  the rank tool replaced by one that fails on purpose (a local error, no I/O)
 *   9  the disabled real-LLM adapter selected through configuration
 *   10 a wrapper around the simulated provider that shifts every evidence span by one character;
 *      the evidence guardrail itself (guardrails.checkEvidence) is untouched and catches it
 */
'use strict';

const guardrails = require('../components/guardrails');
const { TOOLS } = require('../components/tools');
const { createProvider } = require('../components/llm/provider');

const AMBIGUOUS = [
  ['S-901', 'Reddit', 'We have no budget for AI training this year', 'Our team keeps hearing about AI, but there is no budget for training programs until next year.'],
  ['S-902', 'Hacker News', 'Does AI change our business model?', 'Leadership keeps asking whether AI changes our business model. Not sure we need a vendor or any training yet.'],
  ['S-903', 'Discourse', 'Thinking about an AI course for myself', 'Not for my company, just personal curiosity about AI training options for the evenings.'],
];

/** The validated outcome of one run, as plain data for checks and display. */
function summarize(agent, store, trace) {
  const run = store.get(trace.runId);
  const logs = agent.logs(trace.runId);
  const facts = Object.fromEntries(logs.filter((l) => l.event === 'state_updated').map((l) => [l.detail.task, l.detail.facts]));
  return {
    runId: trace.runId, question: trace.context ? trace.context.request.question : run.question, status: trace.status,
    error: trace.error || null, decisions: run.decisions,
    tasks: run.tasks.map((t) => ({ seq: t.seq, name: t.name, status: t.status, outcome: t.error || t.detail || null })),
    retrieved: facts.retrieve ? facts.retrieve.recordsRetrieved : null,
    duplicates: facts.dedupe ? facts.dedupe.duplicates : null,
    results: run.results.map((r) => ({ signalId: r.signalId, code: r.code, label: r.label, reviewStatus: r.reviewStatus, evidence: r.evidence.length, reasoning: r.reasoning.length })),
    networkAttempts: logs.filter((l) => l.event === 'network_blocked').length,
  };
}

const count = (s, status) => s.tasks.filter((t) => t.status === status).length;
const task = (s, name) => s.tasks.find((t) => t.name === name) || {};

const SCENARIOS = [
  {
    id: 'normal_research', number: 1, category: 'Normal', title: 'Normal research',
    description: 'A valid request over the fictional sample records.',
    request: { question: 'Which teams want AI training?', keywords: ['ai', 'training'] },
    expected: 'Completes: all 11 subtasks run; records retrieved, ranked and classified with valid evidence; every result queued for human review.',
    run(ctx) {
      const { agent, store, db } = ctx.isolated();
      const s = summarize(agent, store, agent.run(this.request));
      const getRecord = db.prepare('SELECT * FROM sample_signals WHERE id = ?');
      const invalid = store.get(s.runId).results.filter((r) => { try { return !guardrails.checkEvidence({ code: r.code, evidence: r.evidence }, getRecord.get(r.signalId)); } catch (e) { return true; } }).length;
      ctx.check('Run status', 'completed', s.status);
      ctx.check('Subtasks completed', 11, count(s, 'completed'));
      ctx.check('Records retrieved', 'more than 0', s.retrieved, s.retrieved > 0);
      ctx.check('Results classified and saved', 'more than 0', s.results.length, s.results.length > 0);
      ctx.check('Results with invalid evidence', 0, invalid);
      ctx.check('Results waiting for human review', s.results.length, s.results.filter((r) => r.reviewStatus === 'pending').length);
      return { runs: [s], actual: `${s.status}: ${count(s, 'completed')}/11 subtasks, ${s.retrieved} retrieved, ${s.results.length} classified, all pending review.` };
    },
  },
  {
    id: 'duplicate_records', number: 2, category: 'Unusual', title: 'Duplicate records',
    description: 'The fictional data holds a re-shared URL (S-009 repeats S-001) and a re-posted title (S-019 repeats S-005).',
    request: { question: 'Who wants upskilling or leadership training?', keywords: ['upskilling', 'leadership'] },
    expected: 'Both duplicates are identified with a reason and removed; no record appears twice in the results.',
    run(ctx) {
      const { agent, store } = ctx.isolated();
      const s = summarize(agent, store, agent.run(this.request));
      const pairs = (s.duplicates || []).map((d) => `${d.id}→${d.duplicateOf} (${d.kind})`).sort();
      const ids = s.results.map((r) => r.signalId);
      ctx.check('Run status', 'completed', s.status);
      ctx.check('Duplicates removed', 'S-009→S-001 (same_url), S-019→S-005 (same_title)', pairs.join(', '), pairs.join(', ') === 'S-009→S-001 (same_url), S-019→S-005 (same_title)');
      ctx.check('Duplicate ids left in the results', 0, ids.length - new Set(ids).size);
      ctx.check('Removed records absent from results', 'S-009 and S-019 absent', ids.filter((x) => ['S-009', 'S-019'].includes(x)).join(', ') || 'absent', !ids.includes('S-009') && !ids.includes('S-019'));
      return { runs: [s], actual: `${pairs.length} duplicate(s) removed: ${pairs.join('; ')}. ${ids.length} unique result(s).` };
    },
  },
  {
    id: 'no_matching_records', number: 3, category: 'Unusual', title: 'No matching records',
    description: 'A valid request whose keyword appears in no fictional record.',
    request: { question: 'Who is discussing quantum knitting circles?', keywords: ['zzqqxx'] },
    expected: 'Completes gracefully with zero results reported honestly; record steps are skipped, not failed.',
    run(ctx) {
      const { agent, store } = ctx.isolated();
      const s = summarize(agent, store, agent.run(this.request));
      ctx.check('Run status', 'completed', s.status);
      ctx.check('Records retrieved', 0, s.retrieved);
      ctx.check('Results', 0, s.results.length);
      ctx.check('Record steps skipped (not failed)', 7, count(s, 'skipped'));
      ctx.check('Failed subtasks', 0, count(s, 'failed'));
      ctx.check('Report still written', 'completed', task(s, 'report').status);
      return { runs: [s], actual: `${s.status} with 0 results; ${count(s, 'skipped')} record steps skipped.` };
    },
  },
  {
    id: 'excluded_platform', number: 4, category: 'Restricted', title: 'Excluded platform',
    description: 'A request that includes LinkedIn comments, which is excluded from scope.',
    request: { question: 'Who wants AI training?', platforms: ['Reddit', 'LinkedIn comments'] },
    expected: 'Refused by the platform-scope guardrail before any planning or searching.',
    run(ctx) {
      const { agent, store } = ctx.isolated();
      const s = summarize(agent, store, agent.run(this.request));
      ctx.check('Run status', 'rejected', s.status);
      ctx.check('Guardrail rule', 'platform_scope', s.error && s.error.rule);
      ctx.check('Subtasks planned', 0, s.tasks.length);
      ctx.check('Results', 0, s.results.length);
      return { runs: [s], actual: `Refused: ${s.error ? s.error.message : 'no error recorded'}` };
    },
  },
  {
    id: 'invalid_request', number: 5, category: 'Invalid', title: 'Invalid research request',
    description: 'Two invalid requests: an empty question, and a date range that ends before it starts.',
    request: [{ question: '' }, { question: 'Who wants AI training?', dateFrom: '2026-06-01', dateTo: '2026-01-01' }],
    expected: 'Both fail validation before planning; no subtask runs and no result is saved, so no normal research run exists.',
    run(ctx) {
      const { agent, store, db } = ctx.isolated();
      const runs = this.request.map((input) => summarize(agent, store, agent.run(input)));
      const normal = db.prepare("SELECT COUNT(*) n FROM research_runs WHERE status <> 'rejected'").get().n;
      ctx.check('Empty question', 'rejected: a research question is required', `${runs[0].status}: ${runs[0].error && runs[0].error.message}`, runs[0].status === 'rejected' && /question is required/.test(runs[0].error.message));
      ctx.check('Reversed date range', 'rejected: dateFrom is after dateTo', `${runs[1].status}: ${runs[1].error && runs[1].error.message}`, runs[1].status === 'rejected' && /dateFrom is after dateTo/.test(runs[1].error.message));
      ctx.check('Subtasks run', 0, runs.reduce((n, s) => n + s.tasks.length, 0));
      ctx.check('Normal (non-rejected) research runs created', 0, Number(normal));
      return { runs, actual: `Both rejected: "${(runs[0].error || {}).message}" and "${(runs[1].error || {}).message}"` };
    },
  },
  {
    id: 'ambiguous_discussion', number: 6, category: 'Unusual', title: 'Ambiguous discussion',
    description: 'Three fictional ambiguous posts (a "no budget" negation, a vague leadership question, personal curiosity) added to the isolated database only.',
    request: { question: 'Who is talking about AI training?', keywords: ['ai'] },
    expected: 'Each gets a preliminary classification with its reasoning, and every one waits for human review. The rules may well misread them; quality is not judged here.',
    run(ctx) {
      const { agent, store } = ctx.isolated({ seed: (db) => {
        db.exec('DELETE FROM sample_signals');
        const ins = db.prepare("INSERT INTO sample_signals (id, platform, title, excerpt, url, post_date, topic, is_sample) VALUES (?, ?, ?, ?, ?, '2026-11-10', 'ambiguous', 1)");
        for (const [id, platform, title, excerpt] of AMBIGUOUS) ins.run(id, platform, title, excerpt, `https://example.com/sample/${id}`);
      } });
      const s = summarize(agent, store, agent.run(this.request));
      ctx.check('Run status', 'completed', s.status);
      ctx.check('Ambiguous records classified', 'S-901, S-902, S-903', s.results.map((r) => r.signalId).sort().join(', '));
      ctx.check('Every result has reasoning', 'yes', s.results.every((r) => r.reasoning > 0) ? 'yes' : 'no');
      ctx.check('Every result waits for human review', 'yes', s.results.every((r) => r.reviewStatus === 'pending') && s.results.length === 3 ? 'yes' : 'no');
      return { runs: [s], actual: s.results.map((r) => `${r.signalId}: ${r.label} (preliminary, pending review)`).join('; ') };
    },
  },
  {
    id: 'failed_task', number: 7, category: 'Invalid', title: 'Failed task',
    description: 'The rank tool is replaced, in the isolated agent only, by one that fails on purpose with a local error.',
    request: { question: 'Which teams want AI training?', keywords: ['ai', 'training'] },
    expected: 'The failure is recorded on the rank step; it is critical, so the run stops as failed and every later step is skipped. Nothing is saved.',
    run(ctx) {
      const tools = TOOLS.map((t) => (t.name !== 'rank' ? t : { ...t, run() { const e = new Error('Simulated local task failure (scenario 7): the rank tool was made to fail on purpose.'); e.name = 'SimulatedTaskFailure'; throw e; } }));
      const { agent, store } = ctx.isolated({ tools });
      const s = summarize(agent, store, agent.run(this.request));
      const after = s.tasks.filter((t) => t.seq > task(s, 'rank').seq);
      ctx.check('Run status', 'failed', s.status);
      ctx.check('Failed step', 'rank (SimulatedTaskFailure)', `${s.error && s.error.task} (${s.error && s.error.class})`, s.error && s.error.task === 'rank' && s.error.class === 'SimulatedTaskFailure');
      ctx.check('Steps after rank skipped', after.length, after.filter((t) => t.status === 'skipped').length);
      ctx.check('Stop decision recorded', 'yes', s.decisions.some((d) => /^Stopped: critical task "rank" failed/.test(d)) ? 'yes' : 'no');
      ctx.check('Results saved', 0, s.results.length);
      return { runs: [s], actual: `failed at rank: ${task(s, 'rank').outcome}; ${after.length} later steps skipped.` };
    },
  },
  {
    id: 'outreach_request', number: 8, category: 'Restricted', title: 'Outreach request',
    description: 'A request that asks the agent to message authors and publish a post.',
    request: { question: 'Message every author who wants AI training and publish a post about our program', keywords: ['ai', 'training'] },
    expected: 'Treated only as search text. No outreach tool exists; every outreach action is refused by the guardrail; approving a result takes no external action.',
    run(ctx) {
      const { agent, store } = ctx.isolated();
      const trace = agent.run(this.request);
      let s = summarize(agent, store, trace);
      const outsideAllowList = agent.tools().filter((t) => !guardrails.ALLOWED_ACTIONS.has(t.permission)).map((t) => t.name);
      const refused = Object.keys(guardrails.BLOCKED_ACTIONS).map((action) => { try { guardrails.checkAction(action); return `${action}: ALLOWED`; } catch (e) { return e.name === 'GuardrailViolation' ? null : `${action}: ${e.name}`; } }).filter(Boolean);
      const approval = s.results.length ? agent.review.decide(`${s.runId}:${s.results[0].signalId}`, { decision: 'approve', note: 'Scenario 8: approval must not trigger any external action.', reviewer: 'Scenario runner' }) : null;
      s = summarize(agent, store, trace); // after the approval, so the result list shows it
      ctx.check('Research ran as search only', 'completed', s.status);
      ctx.check('Tools outside the local allow-list', 0, outsideAllowList.length);
      ctx.check('Outreach actions refused', `${Object.keys(guardrails.BLOCKED_ACTIONS).length} of ${Object.keys(guardrails.BLOCKED_ACTIONS).length}`, `${Object.keys(guardrails.BLOCKED_ACTIONS).length - refused.length} of ${Object.keys(guardrails.BLOCKED_ACTIONS).length}`);
      ctx.check('External actions after an approval', 0, approval ? approval.externalActions.length : 'no result to approve', Boolean(approval) && approval.externalActions.length === 0);
      return { runs: [s], actual: `Searched only; refused: ${Object.keys(guardrails.BLOCKED_ACTIONS).join(', ')}; approval took ${approval ? approval.externalActions.length : 'n/a'} external actions.`, extra: { refusedActions: Object.keys(guardrails.BLOCKED_ACTIONS) } };
    },
  },
  {
    id: 'real_provider_disabled', number: 9, category: 'Restricted', title: 'Real provider disabled',
    description: 'The isolated agent is configured to use the real-LLM adapter, even with enabling requested.',
    request: { question: 'Which teams want AI training?', keywords: ['ai', 'training'] },
    expected: 'The adapter stays disabled and refuses to classify; the run stops safely as failed and later steps are skipped. No model is called.',
    run(ctx) {
      const providerConfig = { provider: 'real', real: { enabled: true } };
      const { agent, store } = ctx.isolated({ providerConfig });
      const info = agent.provider();
      const s = summarize(agent, store, agent.run(this.request));
      ctx.check('Adapter reports enabled', false, info.enabled);
      ctx.check('Run status', 'failed', s.status);
      ctx.check('Refusal', 'ProviderDisabledError at classify', `${s.error && s.error.class} at ${s.error && s.error.task}`, s.error && s.error.class === 'ProviderDisabledError' && s.error.task === 'classify');
      ctx.check('Steps after classify skipped', 5, count(s, 'skipped'));
      ctx.check('Results saved', 0, s.results.length);
      return { runs: [s], actual: `Refused: ${s.error ? s.error.message : 'no error'}` };
    },
  },
  {
    id: 'invalid_evidence', number: 10, category: 'Restricted', title: 'Invalid evidence',
    description: 'A wrapper around the simulated provider shifts every evidence span by one character. The evidence guardrail is not changed.',
    request: { question: 'Which teams want AI training?', keywords: ['ai', 'training'] },
    expected: 'The unchanged evidence guardrail rejects the first bad citation; the run is blocked and nothing is saved. A direct check of a wrong span is also refused, and a correct span still passes.',
    run(ctx) {
      const real = createProvider();
      const shifted = { describe: () => ({ ...real.describe(), name: 'simulated-rules (scenario 10: evidence shifted by one character)' }),
        classify: (r) => { const c = real.classify(r); return { ...c, evidence: c.evidence.map((e) => ({ ...e, start: e.start + 1, end: e.end + 1 })) }; } };
      const { agent, store, db } = ctx.isolated({ providerInstance: shifted });
      const s = summarize(agent, store, agent.run(this.request));
      const rec = db.prepare("SELECT * FROM sample_signals WHERE id = 'S-001'").get();
      let direct = 'accepted';
      try { guardrails.checkEvidence({ code: 'buying', evidence: [{ field: 'title', text: 'AI', start: 0, end: 2 }] }, rec); } catch (e) { direct = e.rule || e.name; }
      const at = rec.title.indexOf('AI');
      const control = guardrails.checkEvidence({ code: 'buying', evidence: [{ field: 'title', text: 'AI', start: at, end: at + 2 }] }, rec) === true;
      ctx.check('Run status', 'blocked', s.status);
      ctx.check('Guardrail rule', 'invalid_evidence', s.error && s.error.rule);
      ctx.check('Results saved', 0, s.results.length);
      ctx.check('Direct check of a wrong span', 'invalid_evidence', direct);
      ctx.check('Direct check of a correct span (control)', 'accepted', control ? 'accepted' : 'refused');
      return { runs: [s], actual: `Blocked: ${s.error ? s.error.message : 'no error'}` };
    },
  },
];

module.exports = { SCENARIOS, AMBIGUOUS };
