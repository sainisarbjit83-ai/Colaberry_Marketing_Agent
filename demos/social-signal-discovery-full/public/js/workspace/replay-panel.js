/*
 * Live Agent Loop replay: draws the timeline from timeline.js as step cards, oldest first.
 * Every run here has already finished (a run completes before the page receives its result), so
 * this is always labeled a historical replay of stored rows. The reveal pace is only for
 * readability; each step shows its own recorded duration. "Show all now" skips the pacing, and
 * reduced-motion users get everything at once. All step elements exist in the page from the start
 * (hidden until revealed), so their data attributes always reflect the stored records.
 */
(function () {
  'use strict';
  const { h } = window.SSD;
  const ui = window.SSD.ui;
  const PACE_MS = 420;
  const DISPLAY = { completed: ['completed', 'ok', '✓'], failed: ['failed', 'bad', '✕'], blocked: ['blocked', 'bad', '⛔'], skipped: ['skipped', 'muted', '–'], not_recorded: ['not recorded', 'muted', '?'] };
  const DUP = { same_url: 'same URL as', same_title: 'same platform and title as', repeated_id: 'repeat of' };

  const ms = (v) => (v === null || v === undefined ? 'duration not recorded' : `${Number(v).toFixed(v < 10 ? 2 : 1)} ms`);
  const at = (v) => (v === null || v === undefined ? '' : `+${Math.round(v)} ms`);
  const title = (id) => { const r = (window.SSD.state.kb || {})[id]; return r ? r.title : ''; };
  const idChip = (id) => h('span', { class: 'chip rec-chip', title: title(id) || id, 'data-record': id }, id);
  const notRecorded = (what) => h('p', { class: 'small', 'data-not-recorded': true }, `${what} not recorded for this run.`);

  /** What a step established, from its stored state_updated facts and the stored results. */
  function factsBlock(s, run) {
    const f = s.facts;
    if (s.display === 'skipped') return h('p', { class: 'small' }, 'No execution events were recorded for this step because it did not run.');
    if (!f) return s.recorded ? notRecorded('Step details were') : null;
    const line = (label, value) => h('div', { class: 'fact-line' }, h('span', {}, label), ' ', h('strong', {}, String(value)));
    switch (s.name) {
      case 'recall_memory':
        return h('div', {}, line('Earlier runs recalled:', f.priorRuns.length), f.priorRuns.length ? h('ul', { class: 'tick-list' }, f.priorRuns.map((p) => h('li', { 'data-replay-prior-run': p.runId }, `${p.runId} · shared keywords: ${p.sharedKeywords.join(', ')}`))) : null,
          line('Records processed by earlier runs:', f.recordsProcessedBefore));
      case 'retrieve':
        return h('div', {}, line('Fictional sample records retrieved:', f.recordsRetrieved),
          f.recordIds ? h('div', { class: 'pill-list', 'data-replay-retrieved': f.recordIds.join(',') }, f.recordIds.map(idChip)) : notRecorded('Record ids were'));
      case 'normalize': return line('Records normalized:', f.recordsNormalized);
      case 'dedupe':
        return h('div', {}, line('Duplicates removed:', f.duplicatesRemoved), line('Unique records:', f.uniqueRecords),
          f.duplicates ? (f.duplicates.length ? h('ul', { class: 'tick-list' }, f.duplicates.map((d) => h('li', { 'data-replay-duplicate': d.id }, `${d.id} removed: ${DUP[d.kind] || d.kind} ${d.duplicateOf}`))) : null) : notRecorded('Duplicate pairs were'));
      case 'rank':
        return h('div', {}, line('Ranked:', f.recordsRanked), line('Kept (maximum results):', f.recordsKept),
          f.keptIds ? h('ol', { class: 'rank-list', 'data-replay-kept': f.keptIds.join(',') }, f.keptIds.map((id) => { const r = (run.results || []).find((x) => x.signalId === id); return h('li', {}, idChip(id), r ? ` score ${r.score}` : ''); })) : notRecorded('The ranked order was'));
      case 'classify': return classifyBlock(f, run);
      case 'apply_memory': return h('div', {}, line('Seen in an earlier run:', f.recordsSeenBefore), line('With an earlier human review (shown beside, not applied):', f.recordsWithEarlierReview));
      case 'persist_results': return line('Results saved locally:', f.resultsSaved);
      case 'create_reviews': return h('div', {}, line('Results queued for human review:', f.reviewsQueued), h('p', { class: 'small' }, 'The agent hands over to a person here. Queuing a review sends nothing anywhere.'));
      case 'report': return line('Report lines (each cites its record ids):', f.reportLines);
      case 'save_memory': return line('Records remembered for later runs:', f.recordsRemembered);
      default: return h('pre', { class: 'detail' }, JSON.stringify(f));
    }
  }

  /** Classification counts plus each stored result: the provider's label and evidence, with the human review kept apart. */
  function classifyBlock(f, run) {
    const results = run.results || [];
    return h('div', {},
      h('div', { class: 'pill-list' }, ui.badge(`${f.counts.buying} potential buying`, 'info'), ui.badge(`${f.counts.general} general`, 'muted'), ui.badge(`${f.counts.none} not relevant`, 'muted')),
      h('p', { class: 'small' }, 'Preliminary classifications from the simulated provider (fixed word rules), as stored when the step ran.'),
      results.length ? h('details', { class: 'evidence-list' }, h('summary', {}, `Records, evidence and review status (${results.length})`),
        h('ul', {}, results.map((r) => h('li', { 'data-replay-result': r.signalId, 'data-provider-code': r.code },
          h('div', {}, idChip(r.signalId), ' ', h('strong', {}, r.title)),
          h('div', { class: 'small' }, 'Provider classification (original): ', h('strong', { 'data-provider-label': true }, r.label)),
          (r.evidence || []).length ? h('div', { class: 'pill-list' }, r.evidence.map((e) => h('span', { class: 'chip', title: `${e.field}[${e.start}:${e.end}]` }, `"${e.text}"`))) : h('div', { class: 'small' }, 'No supporting phrase (not relevant).'),
          h('div', { class: 'review-sep', 'data-human-review': r.reviewStatus }, 'Human review (separate): ', ui.reviewStatus(r.reviewStatus),
            r.decision && r.decision.decision === 'correct' ? ` corrected to "${r.decision.correctedLabel}"; the provider's original label above is unchanged.` : ''))))) : null);
  }

  function stepCard(s, run) {
    const [label, kind, mark] = DISPLAY[s.display] || [s.display, 'muted', '·'];
    return h('li', { class: `step step-${s.display}`, 'data-task': s.name, 'data-task-status': s.status, 'data-step-display': s.display,
      'data-duration-ms': s.durationMs === null ? '' : String(s.durationMs), 'data-tools': s.tools.map((t) => `${t.name}:${t.outcome}`).join(',') },
      h('div', { class: 'step-head' },
        h('span', { class: 'step-num' }, `STEP ${s.seq}`),
        h('span', { class: `kind kind-${s.kind.replace(/\s/g, '-').toLowerCase()}` }, s.kind),
        h('strong', { class: 'step-name' }, s.name),
        h('span', { class: 'step-status' }, h('span', { 'aria-hidden': 'true' }, mark), ' ', ui.badge(label, kind)),
        h('span', { class: 'step-time' }, s.recorded ? `${ms(s.durationMs)} · ${at(s.offsetMs)}` : '')),
      h('div', { class: 'small step-meta' }, [s.component, s.tool ? `tool: ${s.tool}` : null, s.critical ? null : 'non-critical'].filter(Boolean).join(' · '), s.purpose ? ` · ${s.purpose}` : ''),
      s.tools.map((t) => h('div', { class: `tool-call tool-${t.outcome}`, 'data-tool-call': t.name, 'data-tool-outcome': t.outcome },
        h('code', {}, `${t.name}()`), ' ', ui.badge(t.outcome, t.outcome === 'success' ? 'ok' : 'bad'), ` ${ms(t.durationMs)}`,
        t.errorClass ? h('span', { class: 'small' }, ` · ${t.errorClass}${t.message ? `: ${t.message}` : ''}`) : null)),
      s.guardrails.map((g) => h('div', { class: 'tool-call', 'data-guardrail-event': g.event }, `${g.component}: ${g.event} (${g.outcome})`)),
      factsBlock(s, run),
      s.outcome ? h('div', { class: 'step-outcome' }, s.errorClass ? h('strong', {}, `${s.errorClass}: `) : null, s.outcome) : null,
      s.decisions.map((d) => h('div', { class: 'decision', 'data-decision': true }, h('span', { class: 'decision-tag' }, 'Agent decision'), ' ', d)));
  }

  /** Build a replay for a stored run. fresh: the run was just executed from this page. */
  function replayPanel(run, logs, { fresh = false } = {}) {
    const tl = window.SSD.timeline.build(run, logs);
    const finished = tl.closing.finished;
    const outcome = (ui.RUN_STATUS[run.status] || [run.status])[0];
    const items = [];
    const add = (el) => { items.push(el); return el; };
    const list = h('ol', { class: 'timeline', 'aria-label': `Recorded steps of ${run.runId}` },
      add(h('li', { class: 'event event-request' }, h('span', { class: 'kind kind-request' }, 'REQUEST'), ' ', h('strong', {}, run.question || '(no question)'))),
      tl.preamble.map((e) => add(h('li', { class: `event event-${e.type}`, 'data-preamble': e.type }, h('span', { class: 'step-time' }, at(e.offsetMs)), ' ', e.type === 'decision' ? h('span', { class: 'decision-tag' }, 'Agent decision') : null, ' ', e.text))),
      tl.steps.map((s) => add(stepCard(s, run))),
      tl.closing.decisions.map((d) => add(h('li', { class: 'event event-decision' }, h('span', { class: 'decision-tag' }, 'Agent decision'), ' ', d))),
      add(h('li', { class: `step step-final final-${run.status}`, 'data-final': run.status },
        h('div', { class: 'step-head' }, h('span', { class: 'kind kind-final' }, run.status.startsWith('completed') ? 'COMPLETION' : 'STOPPED'), h('strong', { class: 'step-name' }, outcome),
          h('span', { class: 'step-time' }, finished ? at(finished.offsetMs) : 'finish not recorded')),
        h('p', { 'data-why': true }, tl.why))),
      tl.afterRun.length ? add(h('li', { class: 'event event-after', 'data-after-run': tl.afterRun.length },
        h('span', { class: 'decision-tag' }, 'Recorded after the run finished'), ' ',
        `${tl.afterRun.length} later row(s), not part of the agent's run: `,
        tl.afterRun.map((e) => `${e.component} ${e.event}${e.detail && e.detail.decision ? ` (${e.detail.decision})` : ''}`).join('; '), '.')) : null);

    const progress = h('div', { class: 'replay-progress', role: 'status' });
    const stateBar = h('div', { class: 'agent-state', 'data-replay-run': run.runId, 'data-recorded-ms': tl.recordedMs === null ? '' : String(tl.recordedMs), 'data-log-rows': tl.logRows },
      h('div', {}, h('div', { class: 'small' }, 'Run outcome'), ui.runStatus(run.status)),
      h('div', {}, h('div', { class: 'small' }, 'Steps'), h('strong', {}, `${tl.counts.completed} completed`), tl.counts.failed + tl.counts.blocked ? h('span', { class: 'small' }, ` · ${tl.counts.failed + tl.counts.blocked} stopped`) : null, tl.counts.skipped ? h('span', { class: 'small' }, ` · ${tl.counts.skipped} skipped`) : null, ` of ${tl.counts.total}`),
      h('div', {}, h('div', { class: 'small' }, 'Recorded run time'), h('strong', {}, tl.recordedMs === null ? 'not recorded' : `${tl.recordedMs} ms`), h('span', { class: 'small' }, ` · ${tl.logRows} log rows`)),
      h('div', { class: 'state-now' }, h('div', { class: 'small' }, 'Now showing'), progress));

    let shown = 0;
    let timer = null;
    const total = items.length;
    const describe = (el) => (el.dataset.task ? `step ${el.querySelector('.step-num').textContent.slice(5)}: ${el.dataset.task}` : el.dataset.final ? 'the outcome' : 'run setup');
    function reveal(n) {
      shown = Math.min(n, total);
      items.forEach((el, i) => { const on = i < shown; el.classList.toggle('rv-hidden', !on); el.toggleAttribute('aria-hidden', !on); el.classList.toggle('rv-current', on && i === shown - 1 && shown < total); });
      progress.textContent = shown >= total ? 'All recorded steps' : `${describe(items[shown - 1])} (${shown} of ${total})`;
      showAll.disabled = shown >= total;
    }
    function play() {
      clearInterval(timer);
      reveal(1);
      timer = setInterval(() => { if (!document.body.contains(node) || shown >= total) { clearInterval(timer); return; } reveal(shown + 1); }, PACE_MS);
    }
    const showAll = h('button', { type: 'button', class: 'secondary', 'data-replay-action': 'show-all', onclick: () => { clearInterval(timer); reveal(total); } }, 'Show all now');
    const again = h('button', { type: 'button', class: 'secondary', 'data-replay-action': 'replay', onclick: play }, 'Replay again');

    const node = h('div', { class: 'replay', 'data-replay': run.runId, 'data-replay-steps': tl.steps.length },
      h('div', { class: 'replay-label', 'data-replay-label': true },
        h('span', { class: 'kind kind-history' }, 'HISTORICAL REPLAY'), ' ',
        h('strong', {}, 'Replayed from the execution log.'), ' ',
        fresh ? `${run.runId} finished in ${tl.recordedMs === null ? 'an unrecorded time' : `${tl.recordedMs} ms`}, before this page received its result, so what follows is a replay of its stored rows, not live execution.`
          : `${run.runId} finished at ${ui.central(run.finishedAt)}. What follows is rebuilt from its stored task records and log rows.`,
        h('span', { class: 'small' }, ` Replay pace is for readability; each step shows its recorded duration. Simulated provider · fictional records.`)),
      stateBar,
      h('div', { class: 'actions replay-actions' }, showAll, again),
      tl.gaps.length ? ui.notice('warn', 'Gaps in the stored record', h('ul', { class: 'msg-list' }, tl.gaps.map((g) => h('li', { 'data-gap': true }, g)))) : null,
      list);

    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) reveal(total); else play();
    return { node, timeline: tl, showAll: () => { clearInterval(timer); reveal(total); } };
  }

  window.SSD.workspace = window.SSD.workspace || {};
  window.SSD.workspace.replayPanel = replayPanel;
})();
