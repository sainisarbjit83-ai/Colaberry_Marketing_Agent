/*
 * Scenario testing: ten predefined scenarios, run one at a time or all together. Each runs on the
 * server in its own throwaway in-memory database (the server confirms its own database is unchanged
 * and returns the before/after counts). Results are kept only in this page session.
 * These are software behavior checks, kept apart from the fictional benchmark's quality score.
 */
(function () {
  'use strict';
  const { h, api } = window.SSD;
  const ui = window.SSD.ui;
  const results = new Map(); // id -> last result (this page session only)
  let lastMain = null;
  let selected = null;
  const CATEGORY = { Normal: 'ok', Unusual: 'info', Invalid: 'warn', Restricted: 'bad' };

  const requestText = (req) => [].concat(req).map((r) => [
    `"${r.question}"`, r.keywords ? `keywords: ${r.keywords.join(', ')}` : null, r.platforms ? `platforms: ${r.platforms.join(', ')}` : null,
    r.dateFrom ? `dates: ${r.dateFrom} to ${r.dateTo}` : null].filter(Boolean).join(' · ')).join('  |  ');
  const status = (r) => (!r ? ui.badge('Not run', 'muted') : r.passed ? ui.badge('PASS', 'ok') : ui.badge('FAIL', 'bad'));
  const fmt = (v) => (v === null || v === undefined ? 'not recorded' : typeof v === 'object' ? JSON.stringify(v) : String(v));

  function runDetails(run) {
    return h('div', { class: 'scenario-run', 'data-scenario-run': run.runId },
      h('div', { class: 'step-head' }, h('strong', { class: 'mono' }, `${run.runId} (isolated)`), ui.runStatus(run.status), h('span', { class: 'small' }, run.question ? `"${run.question}"` : '(empty question)')),
      run.error ? h('p', { class: 'step-outcome', 'data-scenario-error': run.error.rule || run.error.class }, h('strong', {}, `${run.error.class}${run.error.rule ? ` (${run.error.rule})` : ''}: `), run.error.message, run.error.task ? ` · at step ${run.error.task}` : '') : null,
      run.tasks.length ? h('ol', { class: 'scenario-tasks' }, run.tasks.map((t) => h('li', { 'data-scenario-task': t.name, 'data-status': t.status }, ui.badge(t.status, ui.TASK_STATUS[t.status]), ' ', h('code', {}, t.name), t.outcome ? h('span', { class: 'small' }, ` · ${t.outcome}`) : null)))
        : h('p', { class: 'small' }, 'No subtasks: stopped before planning.'),
      run.decisions.length ? h('div', {}, h('h3', {}, 'Orchestrator decisions'), h('ol', { class: 'steps' }, run.decisions.map((d) => h('li', {}, d)))) : null,
      run.results.length ? h('div', {}, h('h3', {}, `Results (${run.results.length}, fictional records)`), h('div', { class: 'pill-list' }, run.results.map((x) => h('span', { class: 'chip', 'data-scenario-result': x.signalId }, `${x.signalId} · ${x.label} · ${x.reviewStatus}`)))) : null);
  }

  function detail(r) {
    if (!r) return ui.empty('Run a scenario, then inspect it here: expected versus actual, every check, and the execution details.');
    const main = r.mainDatabase || lastMain;
    return h('div', { class: 'scenario-detail', 'data-scenario-detail': r.id, 'data-fingerprint': r.fingerprint },
      h('div', { class: 'detail-head' }, h('h2', {}, `${r.number}. ${r.title}`), h('div', {}, status(r), ' ', ui.badge(r.category, CATEGORY[r.category]))),
      h('div', { class: 'compare scenario-compare' },
        h('div', {}, h('div', { class: 'small' }, 'Expected'), h('p', {}, r.expected)),
        h('div', { class: 'compare-arrow', 'aria-hidden': 'true' }, '↔'),
        h('div', {}, h('div', { class: 'small' }, 'Actual'), h('p', { 'data-actual': true }, r.actual))),
      r.error ? ui.notice('bad', 'The scenario hit an unexpected error', h('p', {}, `${r.error.class}: ${r.error.message}`)) : null,
      h('h3', {}, `Checks: ${r.checks.filter((c) => c.passed).length} of ${r.checks.length} passed`),
      ui.table(['Check', 'Expected', 'Actual', 'Result'], r.checks.map((c) => h('tr', { 'data-check': c.name, 'data-passed': String(c.passed) },
        h('td', {}, c.name), h('td', { class: 'small' }, fmt(c.expected)), h('td', { class: 'small' }, fmt(c.actual)), h('td', {}, c.passed ? ui.badge('pass', 'ok') : ui.badge('fail', 'bad'))))),
      h('h3', {}, 'Execution details'),
      r.runs.map(runDetails),
      h('div', { class: 'isolation-box', 'data-isolation': true },
        h('div', {}, h('div', { class: 'small' }, 'Database'), h('strong', {}, `${r.isolation.databases} isolated in-memory, closed`)),
        h('div', {}, h('div', { class: 'small' }, 'Network attempts'), h('strong', { 'data-network-attempts': r.networkAttempts }, String(r.networkAttempts))),
        h('div', {}, h('div', { class: 'small' }, 'External actions'), h('strong', { 'data-external-actions': r.externalActions }, `${r.externalActions}: nothing published, posted, sent or contacted`)),
        h('div', {}, h('div', { class: 'small' }, 'Main database'), h('strong', { 'data-main-unchanged': main ? String(main.unchanged) : '' }, main ? (main.unchanged ? 'unchanged (row counts before = after)' : 'CHANGED') : 'not checked'))),
      h('p', { class: 'small' }, `Outcome fingerprint ${r.fingerprint} (statuses, checks and results; timings excluded). ${r.note}`));
  }

  function tiles() {
    const all = [...results.values()];
    const checks = all.flatMap((r) => r.checks);
    const tile = (key, value, label) => h('div', { class: 'tile', 'data-tile': key }, h('div', { class: 'tile-value' }, String(value)), h('div', { class: 'tile-label' }, label));
    return h('div', { class: 'tiles scenario-tiles' },
      tile('passed', `${all.filter((r) => r.passed).length}/10`, `scenarios passed (${all.length} run)`),
      tile('checks', `${checks.filter((c) => c.passed).length}/${checks.length}`, 'checks passed'),
      tile('databases', all.reduce((n, r) => n + r.isolation.databases, 0), 'isolated in-memory databases'),
      tile('network', all.reduce((n, r) => n + r.networkAttempts, 0), 'network attempts'),
      tile('external', 0, 'external actions'),
      tile('main', lastMain ? (lastMain.unchanged ? 'unchanged' : 'CHANGED') : 'not run', 'main database'));
  }

  async function build() {
    const { scenarios, note } = await api('GET', '/api/scenarios');
    const tileBox = h('div', {});
    const detailBox = h('section', { class: 'card', id: 'scenario-detail', 'aria-live': 'polite' });
    const msg = h('div', { role: 'status' });
    const cards = new Map();

    function card(s) {
      const r = results.get(s.id);
      return h('article', { class: `card scenario-card${r ? (r.passed ? ' pass' : ' fail') : ''}${selected === s.id ? ' selected' : ''}`, 'data-scenario': s.id, 'data-scenario-status': r ? (r.passed ? 'pass' : 'fail') : 'not-run' },
        h('div', { class: 'scenario-head' }, h('strong', {}, `${s.number}. ${s.title}`), status(r)),
        h('div', {}, ui.badge(s.category, CATEGORY[s.category])),
        h('p', { class: 'small' }, s.description),
        h('p', { class: 'scenario-request' }, requestText(s.request)),
        h('p', { class: 'small' }, h('strong', {}, 'Expected: '), s.expected),
        r ? h('p', { class: 'small scenario-actual' }, h('strong', {}, 'Actual: '), r.actual) : null,
        h('div', { class: 'actions' },
          h('button', { type: 'button', 'data-run-scenario': s.id, onclick: (e) => runOne(s, e.currentTarget) }, 'Run scenario'),
          r ? h('button', { type: 'button', class: 'secondary', 'data-inspect': s.id, onclick: () => inspect(s.id) }, 'Inspect') : null));
    }
    function redraw() {
      for (const s of scenarios) cards.get(s.id).replaceWith(cards.set(s.id, card(s)).get(s.id));
      tileBox.replaceChildren(tiles());
    }
    function inspect(id) { selected = id; redraw(); detailBox.replaceChildren(detail(results.get(id))); detailBox.scrollIntoView({ block: 'nearest' }); }
    async function runOne(s, btn) {
      btn.disabled = true; btn.textContent = 'Running…';
      try {
        const r = await api('POST', `/api/scenarios/${s.id}`);
        results.set(s.id, r); lastMain = r.mainDatabase;
        inspect(s.id);
        msg.replaceChildren(ui.notice(r.passed ? 'ok' : 'bad', `${s.number}. ${s.title}: ${r.passed ? 'PASS' : 'FAIL'}`, h('p', {}, r.actual)));
      } catch (err) {
        msg.replaceChildren(ui.notice('bad', `${s.title} could not run`, h('p', {}, err.message)));
        btn.disabled = false; btn.textContent = 'Run scenario';
      }
    }
    const runAll = h('button', { type: 'button', id: 'run-all-scenarios', onclick: async () => {
      runAll.disabled = true; runAll.textContent = 'Running all ten…';
      try {
        const out = await api('POST', '/api/scenarios/run-all');
        out.results.forEach((r) => results.set(r.id, r)); lastMain = out.mainDatabase;
        const failed = out.results.find((r) => !r.passed);
        inspect((failed || out.results[0]).id);
        msg.replaceChildren(ui.notice(out.summary.passed === out.summary.scenarios ? 'ok' : 'bad', `${out.summary.passed} of ${out.summary.scenarios} scenarios passed`,
          h('p', { 'data-run-all-summary': `${out.summary.passed}/${out.summary.scenarios}` }, `${out.summary.checksPassed} of ${out.summary.checks} checks passed, ${out.summary.isolatedDatabases} isolated databases, ${out.summary.networkAttempts} network attempts, 0 external actions. Main database ${out.mainDatabase.unchanged ? 'unchanged' : 'CHANGED'}.`)));
      } catch (err) {
        msg.replaceChildren(ui.notice('bad', 'The scenarios could not run', h('p', {}, err.message)));
      } finally { runAll.disabled = false; runAll.textContent = 'Run all scenarios'; }
    } }, 'Run all scenarios');

    for (const s of scenarios) cards.set(s.id, card(s));
    tileBox.replaceChildren(tiles());
    detailBox.replaceChildren(detail(selected ? results.get(selected) : null));
    return [
      ui.pageHead('Scenario testing', 'How the agent behaves under normal, unusual, invalid and restricted conditions. Each scenario runs real agent code on fictional records in its own isolated in-memory database; your research runs, memory and reviews are never touched.'),
      ui.notice('', 'Software behavior, not lead quality', h('p', { 'data-scenario-note': true }, `${note} Scenario results are not added to the Evaluation page's benchmark accuracy.`)),
      h('div', { class: 'actions scenario-actions' }, runAll, h('span', { class: 'small' }, 'Or run any scenario on its own below.')),
      msg, tileBox,
      h('div', { class: 'scenario-grid' }, scenarios.map((s) => cards.get(s.id))),
      detailBox,
    ];
  }

  window.SSD.views.scenarios = { title: 'Scenario testing', render: (el) => ui.mount(el, 'Loading scenarios…', build) };
})();
