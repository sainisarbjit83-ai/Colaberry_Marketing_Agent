/*
 * Overview: what the demo is, what is real and what is simulated, a walkthrough of the screens, and
 * the 13 components with honest statuses.
 */
(function () {
  'use strict';
  const { h, api } = window.SSD;
  const ui = window.SSD.ui;
  const STATUS_KIND = { 'Implemented in the demo': 'ok', 'Partly implemented': 'warn', Simulated: 'info', 'Proposed / not implemented': 'muted' };

  // The plain-language capability statements; the same wording is used in README.md and DEMO_GUIDE.md.
  const HONESTY = [
    ['provider', 'The LLM is simulated', 'Classification uses fixed word rules. No real language model is called; the real-LLM adapter is present but disabled.'],
    ['data', 'All records are fictional', 'The 20 sample records and the benchmark are invented for this demo. No live platform is searched.'],
    ['benchmark', 'The benchmark score is not real-world accuracy', 'It shows how quality would be measured, on illustrative labels that are not Sohail Syed\'s approved buyer-signal criteria.'],
    ['scenarios', 'Scenario tests check software behavior', 'They prove the workflow behaves as designed. They say nothing about lead quality.'],
    ['retrieval', 'Retrieval is keyword matching', 'Records are found by shared keywords. There are no embeddings and no vector search.'],
    ['planning', 'Planning is a fixed plan', 'Every request becomes the same eleven visible subtasks, run in order. The plan is not generated per request.'],
    ['guardrails', 'Guardrails are demo-grade', 'They refuse blocked actions and block outbound network calls in this process. They are not a production security boundary.'],
    ['review', 'Human review is local to the demo', 'Decisions are stored in the local SQLite file only and never reach any other system.'],
    ['actions', 'No external action is ever taken', 'Nothing is published, posted, commented, messaged or contacted, and nothing leaves this computer.'],
  ];

  const WALKTHROUGH = [
    ['#research', 'Research & chat', 'run a request; watch the replay in the center and the task state on the right.'],
    ['#live', 'Live agent loop', 'replay any stored run step by step, from its execution log.'],
    ['#results', 'Results & evidence', 'see why each record got its preliminary label, with the exact evidence.'],
    ['#review', 'Human review', 'approve, reject or correct; the provider\'s original label is never changed.'],
    ['#memory', 'Memory & review history', 'what later runs recall, and the review audit history.'],
    ['#scenarios', 'Scenario testing', 'ten isolated scenarios: normal, unusual, invalid and restricted.'],
    ['#evaluation', 'Evaluation', 'software checks and benchmark quality, reported separately.'],
    ['#guardrails', 'Guardrails', 'try a blocked action and the network-block test.'],
  ];

  async function build() {
    const o = await api('GET', '/api/overview');
    window.SSD.state.overview = o;
    const tile = (value, label, sub) => h('div', { class: 'tile' }, h('div', { class: 'tile-value' }, value), h('div', { class: 'tile-label' }, label), sub ? h('div', { class: 'tile-sub' }, sub) : null);
    return [
      ui.pageHead('Social Signal Discovery: hybrid demo', o.demo),
      h('div', { class: 'tiles' },
        tile(o.counts.samples, 'Fictional sample records', 'in the local knowledge base'),
        tile(o.counts.runs, 'Research runs', 'stored in local SQLite'),
        tile(o.counts.reviews, 'Human review decisions', 'kept as audit history'),
        tile(o.counts.evaluations, 'Evaluations', 'software checks + quality')),
      ui.card('What is real and what is simulated', 'read this first',
        h('ul', { class: 'honesty-list' }, HONESTY.map(([key, title, text]) => h('li', { 'data-honesty': key }, h('strong', {}, `${title}. `), text)))),
      ui.card('Suggested walkthrough', 'about ten minutes',
        h('ol', { class: 'steps walkthrough' }, WALKTHROUGH.map(([href, name, text]) => h('li', {}, h('a', { href }, name), `: ${text}`)))),
      ui.card('The 13 architecture components', 'status in this demo, stated plainly',
        h('p', { class: 'small' }, `Status key: ${o.statuses.join(' · ')}. "Simulated" and "Partly implemented" mean exactly that.`),
        ui.table(['#', 'Component', 'Status', 'What the demo does', 'Limits'], o.components.map((c, i) => h('tr', { 'data-component': c.name },
          h('td', {}, String(i + 1)), h('td', {}, h('strong', {}, c.name)), h('td', { 'data-status': c.status }, ui.badge(c.status, STATUS_KIND[c.status])), h('td', {}, c.does), h('td', { class: 'small' }, c.limits))))),
      ui.card('Active configuration', null,
        h('p', {}, h('strong', {}, 'Provider: '), `${o.provider.name}. ${o.provider.note} The real-LLM adapter is present but disabled.`),
        h('p', {}, h('strong', {}, 'System prompt: '), `${o.systemPrompt.id} v${o.systemPrompt.version} (#${o.systemPrompt.hash}). Interpreted by the provider: ${o.systemPrompt.interpretedByProvider ? 'yes' : 'no'}.`),
        h('p', {}, h('strong', {}, 'Approved platforms (configuration only, never searched): '), o.scope.approved_platforms.join(', ')),
        h('p', {}, h('strong', {}, 'Excluded platforms: '), o.scope.excluded_platforms.join(', '))),
    ];
  }

  window.SSD.views.overview = { title: 'Overview', render: (el) => ui.mount(el, 'Loading the demo overview…', build), HONESTY };
})();
