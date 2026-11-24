/*
 * Workspace RIGHT panel: the task state of the current run, read from GET /api/runs/:id/state
 * (rebuilt from the local database, so it matches the stored trace). Shows the goal, subtask
 * progress, known facts, memory recall and review status, plus the full state as valid JSON.
 * A fact the run never recorded is shown as "not recorded", never as a made-up 0.
 */
(function () {
  'use strict';
  const { h, api } = window.SSD;
  const ui = window.SSD.ui;

  const value = (v) => (v === null || v === undefined ? h('span', { class: 'small' }, 'not recorded') : String(v));
  const fact = (key, label, v, sub) => h('div', { class: 'fact', 'data-state-field': key, 'data-value': v === null || v === undefined ? '' : String(v) },
    h('div', { class: 'fact-value' }, value(v)), h('div', { class: 'fact-label' }, label), sub ? h('div', { class: 'fact-sub' }, sub) : null);

  function taskList(title, names, kind, mark) {
    if (!names.length) return null;
    return h('div', { class: 'state-tasks', 'data-state-tasks': kind },
      h('h3', {}, `${title} (${names.length})`),
      h('ul', { class: `tick-list ${kind}` }, names.map((n) => h('li', { 'data-state-task': n }, h('span', { 'aria-hidden': 'true' }, mark), ' ', n))));
  }

  function render(s) {
    const k = s.known_facts;
    const c = k.classification_counts;
    const prior = s.memory.previous_runs_recalled;
    const r = s.human_review;
    const json = JSON.stringify(s, null, 2);
    return [
      h('div', { class: 'state-head' },
        h('div', {}, h('div', { class: 'small' }, 'Run'), h('strong', { 'data-state-run': s.run_id }, s.run_id)),
        h('div', { 'data-state-status': s.current_status }, ui.runStatus(s.current_status))),
      h('div', { class: 'state-goal' }, h('h3', {}, 'User goal'), h('p', {}, s.user_goal || '(no question)')),
      s.stop_reason ? ui.notice('bad', 'Why the run stopped', h('p', { 'data-state-stop': true }, s.stop_reason)) : null,
      h('h3', {}, 'Known facts'),
      h('div', { class: 'facts' },
        fact('records_retrieved', 'Records retrieved', k.records_retrieved),
        fact('duplicates_removed', 'Duplicates removed', k.duplicates_removed),
        fact('results_saved', 'Results saved', k.results_saved),
        fact('pending_reviews', 'Pending human reviews', r.pending, `${r.approved} approved · ${r.rejected} rejected · ${r.corrected} corrected`)),
      h('h3', {}, 'Preliminary classifications'),
      h('div', { class: 'facts facts-3' },
        fact('count_buying', 'Potential buying signal', c.buying),
        fact('count_general', 'General AI interest', c.general),
        fact('count_none', 'Not relevant', c.none)),
      h('h3', {}, 'Memory'),
      h('div', { class: 'facts' },
        fact('previous_runs_recalled', 'Previous runs recalled', prior === null ? null : prior.length),
        fact('records_processed_before', 'Records processed by earlier runs', s.memory.records_processed_before)),
      prior && prior.length ? h('ul', { class: 'tick-list' }, prior.map((p) => h('li', { 'data-state-prior-run': p.runId }, `${p.runId} · shared: ${p.sharedKeywords.join(', ')}`))) : null,
      h('div', { class: 'state-subtasks' },
        h('h3', {}, `Subtasks: ${s.subtasks.completed.length} of ${s.subtasks.total} completed`),
        s.subtasks.total ? null : h('p', { class: 'small' }, 'No subtasks: the run stopped before planning.'),
        taskList('Completed', s.subtasks.completed, 'completed', '✓'),
        taskList('Pending', s.subtasks.pending, 'pending', '○'),
        taskList('Failed', s.subtasks.failed, 'failed', '✕'),
        taskList('Skipped', s.subtasks.skipped, 'skipped', '–')),
      s.unresolved.length ? h('div', {}, h('h3', {}, 'Unresolved'), h('ul', { class: 'tick-list' }, s.unresolved.map((u) => h('li', { 'data-state-unresolved': true }, u)))) : null,
      h('details', { id: 'task-state-details', class: 'json-view' },
        h('summary', {}, 'Full task state (JSON)'),
        h('pre', { id: 'task-state-json', tabindex: 0 }, json)),
      h('p', { class: 'small' }, 'Rebuilt from the local database. Fictional records; simulated provider.'),
    ];
  }

  /** Build the panel. show(runId) loads and renders that run's state; refresh() reloads it. */
  function statePanel() {
    const body = h('div', { id: 'task-state', 'aria-live': 'polite' }, ui.empty('No run yet. Run a research request to see its task state here.'));
    const node = h('section', { class: 'card panel panel-state', 'aria-labelledby': 'panel-state-title' },
      h('div', { class: 'card-head' }, h('h2', { id: 'panel-state-title' }, 'Task state'), h('span', { class: 'card-sub' }, 'from the stored run')), body);
    let current = null;
    async function show(runId) {
      current = runId;
      const open = Boolean(body.querySelector('#task-state-details[open]'));
      try {
        const s = await api('GET', `/api/runs/${runId}/state`);
        if (current !== runId) return; // a newer run was requested meanwhile
        body.replaceChildren(...render(s).filter(Boolean)); // optional sections are null; replaceChildren would print "null"
        if (open) body.querySelector('#task-state-details').open = true;
        body.dataset.runId = runId;
      } catch (err) {
        body.replaceChildren(ui.errorBox(err, () => show(runId)));
      }
    }
    return { node, show, refresh: () => (current ? show(current) : Promise.resolve()), current: () => current };
  }

  window.SSD.workspace = window.SSD.workspace || {};
  window.SSD.workspace.statePanel = statePanel;
})();
