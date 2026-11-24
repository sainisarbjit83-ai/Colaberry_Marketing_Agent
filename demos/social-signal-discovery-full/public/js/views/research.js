/*
 * Research workspace: three panels and the full results beneath them.
 *   LEFT    research request (request-panel.js)
 *   CENTER  agent workspace: the outcome of the run just executed, then a historical replay of its
 *           stored task records and execution log rows (replay-panel.js). Nothing here simulates
 *           live execution or invents reasoning.
 *   RIGHT   task state (state-panel.js), refreshed when a review decision is recorded
 * Below: recalled memory, duplicates removed, result cards with review controls, and the report.
 */
(function () {
  'use strict';
  const { h, api } = window.SSD;
  const ui = window.SSD.ui;
  let livePanel = null; // the task-state panel currently on screen, for review refreshes

  async function loadKb() {
    if (window.SSD.state.kb) return;
    const { records } = await api('GET', '/api/knowledge-base');
    window.SSD.state.kb = Object.fromEntries(records.map((r) => [r.id, r]));
  }

  function centerPlaceholder() {
    return h('div', { class: 'center-empty', 'data-center-placeholder': true },
      h('span', { class: 'phase-tag' }, 'Live agent loop'),
      h('p', {}, 'Run a research request. When it finishes, this panel replays what the agent recorded, step by step: each subtask, its tool calls, what it found, its recorded duration, and every decision.'),
      h('p', { class: 'small' }, 'The replay is rebuilt from the stored execution log after the run finishes. It is never presented as live execution.'));
  }

  /** The run's outcome notice (hooks: #run-output data-run-id / data-run-status). */
  function outcomeNotice(t) {
    const [label, kind, standard] = ui.RUN_STATUS[t.status] || [t.status, 'muted', ''];
    const skipped = (t.plan || []).filter((x) => x.status === 'skipped').length;
    // "Every planned subtask ran" is not true when record steps were skipped for lack of records.
    const meaning = t.status === 'completed' && skipped ? `The run completed; ${skipped} record step(s) were skipped because no sample record matched.` : standard;
    return h('div', { id: 'run-output', 'data-run-id': t.runId, 'data-run-status': t.status },
      ui.notice(kind === 'ok' ? 'ok' : kind === 'warn' ? 'warn' : 'bad', `${t.runId}: ${label}`, h('p', {}, meaning),
        t.error ? h('p', { 'data-error': t.error.rule || t.error.code || t.error.class }, ui.explain(t.error)) : null,
        h('p', { class: 'small' }, `System prompt ${t.systemPrompt.id} v${t.systemPrompt.version} (#${t.systemPrompt.hash}) was loaded for this run. `, t.systemPrompt.disclosure || ''),
        h('div', { class: 'actions' }, h('a', { href: `#live?run=${t.runId}` }, 'Open full-width replay →'), h('a', { href: `#trace?run=${t.runId}` }, 'Execution log →'))));
  }

  /** Outcome plus the replay of the stored run; the stored run and its log rows are fetched first. */
  async function renderCenter(t, fresh) {
    const [run, { logs }] = await Promise.all([api('GET', `/api/runs/${t.runId}`), api('GET', `/api/runs/${t.runId}/logs`)]);
    const replay = window.SSD.workspace.replayPanel(run, logs, { fresh });
    return [outcomeNotice(t), replay.node];
  }

  function renderBelow(t) {
    const out = [];
    if (t.recalled) {
      out.push(ui.card('Recalled from memory', 'before this run started',
        t.recalled.priorRuns.length
          ? ui.table(['Earlier run', 'Question', 'Shared keywords'], t.recalled.priorRuns.map((p) => h('tr', { 'data-prior-run': p.runId }, h('td', {}, p.runId), h('td', {}, p.question), h('td', {}, p.sharedKeywords.join(', ')))))
          : ui.empty('No earlier run shares these keywords. Run a related question afterwards to see memory recall.'),
        h('p', { class: 'small' }, `${t.recalled.processedIds.length} sample record id(s) had been processed by earlier runs.`)));
    }
    if (t.duplicates && t.duplicates.length) out.push(ui.card('Duplicates removed', `${t.duplicates.length}`, h('ul', { class: 'steps' }, t.duplicates.map((d) => h('li', { 'data-duplicate-kind': d.kind }, d.reason)))));
    if (t.results && t.results.length) {
      out.push(h('div', { class: 'card-head results-head' }, h('h2', {}, `Results (${t.results.length})`), h('span', { class: 'card-sub' }, `${t.pendingReviews.length} waiting for human review · preliminary classifications, not verified leads`)));
      out.push(...t.results.map(window.SSD.results.resultCard));
    } else if (t.status === 'completed') {
      out.push(ui.empty('No sample record matched this request. Try broader keywords such as "ai" or "training".'));
    }
    if (t.report) out.push(ui.card('Report', 'every line cites its record ids', h('p', {}, t.report.summary), h('ul', { class: 'steps' }, t.report.lines.map((l) => h('li', {}, l)))));
    return out;
  }

  async function build() {
    await loadKb();
    const overview = window.SSD.state.overview || (window.SSD.state.overview = await api('GET', '/api/overview'));
    const state = window.SSD.workspace.statePanel();
    const centerBody = h('div', { id: 'center-body' });
    const below = h('div', { id: 'research-output' });
    let showing = null;
    const show = async (t, fresh = false) => {
      window.SSD.state.lastTrace = t;
      showing = t.runId;
      below.replaceChildren(...renderBelow(t));
      state.show(t.runId);
      try {
        const nodes = await renderCenter(t, fresh);
        if (showing === t.runId) centerBody.replaceChildren(...nodes);
      } catch (err) {
        if (showing === t.runId) centerBody.replaceChildren(outcomeNotice(t), ui.errorBox(err, () => show(t)));
      }
    };

    const req = window.SSD.workspace.requestPanel(overview, {
      onSubmit: async (body) => {
        req.setBusy(true);
        centerBody.replaceChildren(ui.loading('Running the agent: validating, planning and executing the subtasks…'));
        try {
          const t = await api('POST', '/api/runs', body);
          await show(t, true);
          if (t.status === 'rejected') req.show('bad', 'The request was refused before any planning or searching', [ui.explain(t.error)]);
          else if (t.status === 'failed' || t.status === 'blocked') req.show('bad', `${t.runId} stopped safely`, [ui.explain(t.error)]);
          else req.show(t.status === 'completed' ? 'ok' : 'warn', `${t.runId}: ${(ui.RUN_STATUS[t.status] || [t.status])[0]}`, [`${(t.results || []).length} result(s), ${(t.pendingReviews || []).length} waiting for human review.`]);
        } catch (err) {
          centerBody.replaceChildren(ui.notice('bad', 'The run could not be started', h('p', {}, err.message)));
          req.show('bad', 'The run could not be started', [err.message]);
        } finally {
          req.setBusy(false);
        }
      },
    });

    const center = h('section', { class: 'card panel panel-center', 'aria-labelledby': 'panel-center-title' },
      h('div', { class: 'card-head' }, h('h2', { id: 'panel-center-title' }, 'Agent workspace · live agent loop'), h('span', { class: 'card-sub' }, 'simulated provider · fictional records')),
      centerBody);
    if (window.SSD.state.lastTrace) show(window.SSD.state.lastTrace);
    else centerBody.replaceChildren(centerPlaceholder());
    livePanel = state;

    return [
      ui.pageHead('Research', 'Ask a question. The agent validates it, plans its subtasks, retrieves and classifies fictional sample records, and queues every result for human review.'),
      h('div', { class: 'workspace' }, req.node, center, state.node),
      below,
    ];
  }

  // A recorded review decision changes the pending count, so the visible task state is reloaded.
  document.addEventListener('ssd:review-recorded', () => {
    if (livePanel && document.body.contains(livePanel.node)) livePanel.refresh();
  });

  window.SSD.views.research = { title: 'Research', render: (el) => ui.mount(el, 'Loading the research workspace…', build), renderCenter, renderBelow, loadKb };
})();
