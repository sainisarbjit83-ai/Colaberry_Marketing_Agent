/*
 * Live agent loop (full width): pick any stored run and replay it from its stored task records and
 * execution log rows. Address: #live?run=RUN-0002 (defaults to the newest run). Every run shown
 * here has finished, so it is always labeled a historical replay.
 */
(function () {
  'use strict';
  const { h, api } = window.SSD;
  const ui = window.SSD.ui;

  async function build() {
    await window.SSD.views.research.loadKb();
    const { runs } = await api('GET', '/api/runs');
    const head = ui.pageHead('Live agent loop', 'A step-by-step replay of a stored run: each subtask, its tool calls, what it established, its recorded duration and every orchestrator decision. Rebuilt from the local execution log; nothing is simulated or invented.');
    if (!runs.length) return [head, h('div', { class: 'center-empty', 'data-live-empty': true }, h('p', {}, 'No runs yet. Start one from '), h('a', { href: '#research' }, 'Research & chat'), h('p', { class: 'small' }, 'Every run is stored, so it can be replayed here afterwards, even after a server restart.'))];
    const wanted = new URLSearchParams(location.hash.split('?')[1] || '').get('run');
    const selected = runs.some((r) => r.runId === wanted) ? wanted : runs[0].runId;
    const picker = h('select', { id: 'live-run', 'aria-label': 'Run to replay', onchange: () => { location.hash = `#live?run=${picker.value}`; } },
      runs.map((r) => h('option', { value: r.runId, selected: r.runId === selected }, `${r.runId} · ${(ui.RUN_STATUS[r.status] || [r.status])[0]} · ${r.question || '(no question)'}`)));
    const pane = h('div', { id: 'live-replay' });
    ui.mount(pane, `Loading ${selected}…`, async () => {
      const [run, { logs }] = await Promise.all([api('GET', `/api/runs/${selected}`), api('GET', `/api/runs/${selected}/logs`)]);
      return window.SSD.workspace.replayPanel(run, logs).node;
    });
    return [head,
      h('div', { class: 'card live-picker' }, h('label', { for: 'live-run' }, 'Run to replay'), picker,
        h('div', { class: 'actions' }, h('a', { href: `#trace?run=${selected}` }, 'Raw execution log for this run →'))),
      h('section', { class: 'card panel-center live-main' }, pane)];
  }

  window.SSD.views.live = { title: 'Live agent loop', render: (el) => ui.mount(el, 'Loading runs…', build) };
})();
