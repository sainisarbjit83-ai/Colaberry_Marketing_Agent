/*
 * Results & evidence: the stored results of one run, filterable by classification and review
 * status, with the full evidence view for the selected record. Read-only; review decisions are made
 * on the Human review screen. Address: #results?run=RUN-0001&record=S-005
 */
(function () {
  'use strict';
  const { h, api } = window.SSD;
  const ui = window.SSD.ui;

  async function build() {
    const { runs } = await api('GET', '/api/runs');
    const withResults = runs.filter((r) => r.results > 0);
    const head = ui.pageHead('Results & evidence', 'Why each record received its preliminary classification: the original fictional record, the exact evidence phrases and where they were found, the provider\'s explanation, and any human review, kept separate.');
    if (!withResults.length) return [head, ui.empty('No results yet. Run a research request first; every result is stored and can be inspected here.')];
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    const runId = withResults.some((r) => r.runId === params.get('run')) ? params.get('run') : withResults[0].runId;
    const run = await api('GET', `/api/runs/${runId}`);
    let selected = run.results.find((r) => r.signalId === params.get('record')) || run.results[0];

    const picker = h('select', { id: 'results-run', 'aria-label': 'Run', onchange: () => { location.hash = `#results?run=${picker.value}`; } },
      withResults.map((r) => h('option', { value: r.runId, selected: r.runId === runId }, `${r.runId} · ${r.results} result(s), ${r.pending} pending · ${r.question}`)));
    const byCode = h('select', { id: 'filter-code', 'aria-label': 'Filter by classification' },
      h('option', { value: 'all' }, 'All classifications'), Object.entries(window.SSD.results.LABELS).map(([code, label]) => h('option', { value: code }, label)));
    const byReview = h('select', { id: 'filter-review', 'aria-label': 'Filter by review status' },
      ['all', 'pending', 'approved', 'rejected', 'corrected'].map((s) => h('option', { value: s }, s === 'all' ? 'All review statuses' : s)));
    const listEl = h('div', { class: 'result-list', id: 'results-list', role: 'list' });
    const detailEl = h('div', { class: 'detail-pane', id: 'results-detail' });

    function draw() {
      const shown = run.results.filter((r) => (byCode.value === 'all' || r.code === byCode.value) && (byReview.value === 'all' || r.reviewStatus === byReview.value));
      if (selected && !shown.includes(selected)) selected = shown[0] || null;
      listEl.replaceChildren(...(shown.length ? shown.map((r) => window.SSD.evidence.summary(r, { selected: r === selected, onSelect: (x) => { selected = x; draw(); detailEl.scrollIntoView({ block: 'nearest' }); } })) : [ui.empty('No result matches these filters.')]));
      detailEl.replaceChildren(selected ? window.SSD.evidence.detail(selected) : ui.empty('Select a result to inspect its evidence.'));
      if (selected) detailEl.append(h('div', { class: 'actions detail-actions' }, h('a', { href: `#review?record=${encodeURIComponent(selected.resultId)}` }, selected.reviewStatus === 'pending' ? 'Review this result →' : 'Open in Human review →')));
    }
    byCode.addEventListener('change', draw);
    byReview.addEventListener('change', draw);
    draw();

    const counts = (k) => run.results.filter((r) => r.code === k).length;
    return [head,
      h('div', { class: 'card toolbar' },
        h('div', { class: 'field' }, h('label', { for: 'results-run' }, 'Run'), picker),
        h('div', { class: 'field' }, h('label', { for: 'filter-code' }, 'Classification'), byCode),
        h('div', { class: 'field' }, h('label', { for: 'filter-review' }, 'Review status'), byReview),
        h('p', { class: 'small toolbar-note' }, `${run.results.length} result(s): ${counts('buying')} potential buying, ${counts('general')} general, ${counts('none')} not relevant. Preliminary classifications from the simulated provider; fictional records.`)),
      h('div', { class: 'master-detail' }, h('section', { class: 'card list-card', 'aria-label': 'Results' }, listEl), h('section', { class: 'card', 'aria-label': 'Evidence' }, detailEl))];
  }

  window.SSD.views.results = { title: 'Results & evidence', render: (el) => ui.mount(el, 'Loading results…', build) };
})();
