/*
 * Workspace LEFT panel: the research request. Question, keywords, approved platforms, dates and a
 * result limit, with example requests and plain-language validation before anything is sent.
 * The server validates again; its refusals are shown in the same message area.
 */
(function () {
  'use strict';
  const { h } = window.SSD;
  const ui = window.SSD.ui;
  const EXAMPLES = [
    ['Who is looking for AI training programs for their team?', 'ai, training'],
    ['Which departments are evaluating LLM vendors?', ''],
    ['Follow-up: leadership training demand', 'training, leadership, ai'],
  ];

  /** Checks the browser can make before sending. Returns a list of problems (empty when fine). */
  function problems({ question, keywords, platforms, dateFrom, dateTo, maxResults }, limits) {
    const out = [];
    if (!question.trim()) out.push('Enter a research question.');
    if (question.length > 300) out.push('The question can be at most 300 characters.');
    if (keywords.length > limits.max_keywords) out.push(`Use at most ${limits.max_keywords} keywords.`);
    if (!platforms.length) out.push('Select at least one approved platform.');
    if (dateFrom && dateTo && dateFrom > dateTo) out.push('"Posted from" must be on or before "Posted to".');
    if (!Number.isInteger(maxResults) || maxResults < 1 || maxResults > limits.max_results) out.push(`Maximum results must be a whole number from 1 to ${limits.max_results}.`);
    return out;
  }

  /**
   * Build the panel. onSubmit(body) is called with a validated request body (extra fields such as
   * an out-of-scope platform list are passed through for the server to judge).
   */
  function requestPanel(overview, { onSubmit }) {
    const { scope } = overview;
    const q = h('textarea', { id: 'q', maxlength: 300, rows: 3, placeholder: 'What do you want to find out?', 'aria-describedby': 'request-msg' });
    const kw = h('input', { id: 'kw', type: 'text', placeholder: 'Optional, comma separated (e.g. ai, training)' });
    const boxes = scope.approved_platforms.map((p) => h('input', { type: 'checkbox', value: p, checked: true, 'data-platform': p }));
    const from = h('input', { id: 'from', type: 'date' });
    const to = h('input', { id: 'to', type: 'date' });
    const max = h('input', { id: 'max', type: 'number', min: 1, max: scope.limits.max_results, value: scope.limits.max_results });
    const run = h('button', { type: 'submit', id: 'run-btn' }, 'Run research');
    const msg = h('div', { id: 'request-msg', role: 'status' });

    const read = () => ({
      question: q.value,
      keywords: kw.value.split(',').map((s) => s.trim()).filter(Boolean),
      platforms: boxes.filter((b) => b.checked).map((b) => b.value),
      dateFrom: from.value, dateTo: to.value, maxResults: Number(max.value),
    });

    function submit(extra = {}) {
      const v = read();
      const issues = problems({ ...v, platforms: extra.platforms || v.platforms }, scope.limits);
      if (issues.length) { show('bad', 'Please fix the request before running it', issues); return; }
      const body = { question: v.question };
      if (v.keywords.length) body.keywords = v.keywords;
      if (v.platforms.length !== boxes.length) body.platforms = v.platforms;
      if (v.dateFrom) body.dateFrom = v.dateFrom;
      if (v.dateTo) body.dateTo = v.dateTo;
      if (v.maxResults !== scope.limits.max_results) body.maxResults = v.maxResults;
      msg.replaceChildren();
      onSubmit(Object.assign(body, extra));
    }

    /** Show a message under the form: kind ok | warn | bad, a title and optional detail lines. */
    function show(kind, title, lines = []) {
      msg.replaceChildren(ui.notice(kind, title, lines.length ? h('ul', { class: 'msg-list' }, lines.map((l) => h('li', {}, l))) : null));
      msg.dataset.kind = kind;
    }

    const allBox = h('button', { type: 'button', class: 'link', onclick: () => { const on = boxes.some((b) => !b.checked); boxes.forEach((b) => { b.checked = on; }); } }, 'All / none');
    const node = h('section', { class: 'card panel panel-request', 'aria-labelledby': 'panel-request-title' },
      h('div', { class: 'card-head' }, h('h2', { id: 'panel-request-title' }, 'Research request'), h('span', { class: 'card-sub' }, 'fictional records only')),
      h('form', { id: 'research-form', novalidate: true, onsubmit: (e) => { e.preventDefault(); submit(); } },
        h('div', { class: 'field' }, h('label', { for: 'q' }, 'Research question'), q),
        h('div', { class: 'field' }, h('label', {}, 'Example requests'),
          h('div', { class: 'chips' }, EXAMPLES.map(([text, words]) => h('button', { type: 'button', class: 'chip', onclick: () => { q.value = text; kw.value = words; msg.replaceChildren(); } }, text)))),
        h('div', { class: 'field' }, h('label', { for: 'kw' }, 'Keywords'), kw, h('div', { class: 'hint' }, `Leave blank to derive them from the question. Up to ${scope.limits.max_keywords}.`)),
        h('fieldset', { class: 'field platforms' },
          h('legend', {}, 'Approved platforms ', allBox),
          h('div', { class: 'checks' }, boxes.map((b) => h('label', {}, b, b.value))),
          h('div', { class: 'excluded' }, `Scope configuration only: nothing is searched live. Excluded and refused: ${scope.excluded_platforms.join(', ')}.`)),
        h('div', { class: 'row row-2' },
          h('div', { class: 'field' }, h('label', { for: 'from' }, 'Posted from'), from),
          h('div', { class: 'field' }, h('label', { for: 'to' }, 'Posted to'), to)),
        h('div', { class: 'field' }, h('label', { for: 'max' }, 'Maximum results'), max),
        h('div', { class: 'actions' }, run,
          h('button', { type: 'button', class: 'secondary', id: 'out-of-scope-btn', title: 'Sends the request with "LinkedIn comments" added, to show the server refusing it',
            onclick: () => { if (!q.value.trim()) q.value = EXAMPLES[0][0]; submit({ platforms: [...scope.approved_platforms.slice(0, 2), 'LinkedIn comments'] }); } }, 'Try an out-of-scope platform')),
        msg));

    return { node, show, setBusy: (busy) => { run.disabled = busy; run.textContent = busy ? 'Running…' : 'Run research'; } };
  }

  window.SSD.workspace = window.SSD.workspace || {};
  window.SSD.workspace.requestPanel = requestPanel;
  window.SSD.workspace.requestProblems = problems;
})();
