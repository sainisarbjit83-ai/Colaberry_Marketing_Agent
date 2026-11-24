/*
 * Shared evidence view for one stored result (from GET /api/runs/:id or /api/review-queue):
 *   left   the original fictional record (title and excerpt from sample_signals) with each evidence
 *          phrase highlighted, the evidence table (phrase, field, character range) and the source
 *   right  the simulated provider's ORIGINAL classification, rule strength and explanation, then
 *          the human review in its own box. A correction is shown beside the original, never over it.
 * Each evidence phrase is checked against the stored record text; a phrase not found at its stated
 * position is flagged, not hidden.
 */
(function () {
  'use strict';
  const { h } = window.SSD;
  const ui = window.SSD.ui;
  const KIND = { buying: 'info', general: 'muted', none: 'muted' };
  const DECISION_TEXT = { approve: 'Approved', reject: 'Rejected', correct: 'Corrected' };

  const verified = (r, e) => String(r[e.field] || '').slice(e.start, e.end).toLowerCase() === String(e.text).toLowerCase();

  /** One line for a result in a list. */
  function summary(r, { selected, onSelect, extra } = {}) {
    return h('button', { type: 'button', class: `result-row${selected ? ' selected' : ''}`, 'data-result-row': r.resultId, 'aria-pressed': selected ? 'true' : 'false', onclick: () => onSelect(r) },
      h('span', { class: 'row-top' }, h('strong', { class: 'mono' }, r.signalId), ' ', ui.badge(r.label, KIND[r.code]), ' ', ui.reviewStatus(r.reviewStatus)),
      h('span', { class: 'row-title' }, r.title),
      h('span', { class: 'row-sub small' }, `${r.runId} · rank #${r.rank} · score ${r.score} · ${r.platform}`),
      extra || null);
  }

  function reviewBox(r) {
    const d = r.decision;
    if (!d) {
      return h('div', { class: 'review-box pending', 'data-review-panel': 'pending' },
        h('h3', {}, 'Human review · kept separate'), ui.reviewStatus('pending'),
        h('p', { class: 'small' }, 'No decision yet. The classification on the left is preliminary until a person reviews it.'));
    }
    return h('div', { class: `review-box ${r.reviewStatus}`, 'data-review-panel': r.reviewStatus },
      h('h3', {}, 'Human review · kept separate'),
      h('p', {}, ui.reviewStatus(r.reviewStatus), ' ', h('strong', {}, DECISION_TEXT[d.decision]), ` by ${d.reviewer}, ${ui.central(d.decidedAt)}.`),
      d.decision === 'correct' ? h('div', { class: 'compare', 'data-compare': true },
        h('div', {}, h('div', { class: 'small' }, 'Provider classification (original, unchanged)'), h('strong', { 'data-original-label': true }, r.label)),
        h('div', { class: 'compare-arrow', 'aria-hidden': 'true' }, '→'),
        h('div', {}, h('div', { class: 'small' }, 'Human correction'), h('strong', { 'data-corrected-label': true }, d.correctedLabel))) : null,
      h('p', { class: 'small' }, `Reviewer note: "${d.note}"`),
      h('p', { class: 'small' }, 'Recorded locally. No external action was taken: nothing was published, posted, sent or contacted.'));
  }

  /** The full evidence view for one result. */
  function detail(r) {
    const ev = r.evidence || [];
    const record = { title: r.title, excerpt: r.excerpt };
    const bad = ev.filter((e) => !verified(record, e));
    return h('article', { class: 'evidence-detail', 'data-detail': r.resultId, 'data-signal-id': r.signalId },
      h('div', { class: 'detail-head' },
        h('div', {}, h('div', { class: 'small' }, `${r.runId} · "${r.runQuestion || ''}"`), h('h2', {}, h('span', { class: 'mono' }, r.signalId), ' · ', r.title)),
        h('div', { class: 'detail-meta' },
          h('span', {}, h('span', { class: 'small' }, 'Platform '), r.platform),
          h('span', {}, h('span', { class: 'small' }, 'Recorded date '), r.source.post_date),
          h('span', {}, h('span', { class: 'small' }, 'Rank '), `#${r.rank}`),
          h('span', {}, h('span', { class: 'small' }, 'Relevance score '), String(r.score)))),
      h('div', { class: 'detail-body' },
        h('div', { class: 'detail-col' },
          h('h3', {}, 'Original record · fictional sample'),
          h('div', { class: 'quote', 'data-original-title': true }, h('strong', {}, window.SSD.results.highlight(r.title, ev.filter((e) => e.field === 'title')))),
          h('div', { class: 'quote', 'data-original-excerpt': true }, window.SSD.results.highlight(r.excerpt || '', ev.filter((e) => e.field === 'excerpt'))),
          h('h3', {}, `Supporting evidence (${ev.length})`),
          ev.length ? ui.table(['Phrase', 'Found in', 'Characters'], ev.map((e) => h('tr', { 'data-evidence': e.text, 'data-evidence-verified': String(verified(record, e)) },
            h('td', {}, h('mark', {}, e.text)), h('td', {}, e.field === 'title' ? 'Title' : 'Excerpt'), h('td', { class: 'mono small' }, `${e.start}–${e.end}`))), { class: 'evidence-table' })
            : h('p', { class: 'small' }, 'No supporting phrase: the provider judged the record not relevant.'),
          bad.length ? ui.notice('bad', 'Evidence not found at its stated position', h('p', {}, bad.map((e) => `"${e.text}"`).join(', '))) : null,
          h('h3', {}, 'Source reference'),
          h('p', { class: 'small', 'data-source': r.source.id }, `${r.source.id} · ${r.source.platform} · ${r.source.post_date} · ${r.source.url.replace(/^https?:\/\//, '')}`),
          h('p', { class: 'small fictional' }, 'Fictional sample record from the local demo database, not a real post or page. The address is illustrative and is not linked.')),
        h('div', { class: 'detail-col detail-side' },
          h('div', { class: 'provider-box', 'data-provider-code': r.code },
            h('h3', {}, 'Preliminary classification · simulated provider'),
            h('p', {}, ui.badge(r.label, KIND[r.code])),
            h('p', { class: 'small', 'data-rule-strength': r.ruleStrength || '' }, 'Rule strength: ', r.ruleStrength ? h('strong', {}, r.ruleStrength) : 'not recorded for this run'),
            h('h3', {}, 'Explanation'),
            h('ol', { class: 'steps' }, (r.reasoning || []).map((s) => h('li', {}, s))),
            h('p', { class: 'small' }, 'Fixed word rules, not a language model. Preliminary: not a verified lead or buyer.')),
          reviewBox(r))));
  }

  window.SSD.evidence = { detail, summary, reviewBox, verified };
})();
