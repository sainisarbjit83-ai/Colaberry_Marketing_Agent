/*
 * Human review workspace: one queue across all runs, split into Pending and Completed.
 * Select a record to see its full evidence (evidence-detail.js) and, while pending, the review form
 * (review-form.js). After a decision: a confirmation, the queue and the run's review counts reload,
 * and the record moves to Completed. Unsent input is kept per record, so moving between records
 * never loses or misplaces a decision. Address: #review?tab=pending&record=RUN-0001:S-005
 */
(function () {
  'use strict';
  const { h, api } = window.SSD;
  const ui = window.SSD.ui;
  const drafts = new Map(); // resultId -> unsent form input, for this page session only
  const DECISION_TEXT = { approve: 'Approved', reject: 'Rejected', correct: 'Corrected' };

  async function build() {
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    let queue = await api('GET', '/api/review-queue');
    let tab = params.get('tab') === 'completed' ? 'completed' : 'pending';
    const all = () => [...queue.pending, ...queue.completed];
    let selectedId = params.get('record');
    if (selectedId && queue.completed.some((r) => r.resultId === selectedId) && !params.get('tab')) tab = 'completed';
    let confirmation = null;

    const tabs = h('div', { class: 'tabs', role: 'group', 'aria-label': 'Review queue' });
    const countsEl = h('div', { class: 'run-review-counts', 'aria-live': 'polite' });
    const listEl = h('div', { class: 'result-list', id: 'review-list', role: 'list' });
    const detailEl = h('div', { class: 'detail-pane', id: 'review-detail' });

    async function loadCounts(runId) {
      try {
        const s = await api('GET', `/api/runs/${runId}/state`);
        const r = s.human_review;
        countsEl.replaceChildren(h('span', { 'data-run-review-counts': runId, 'data-pending': r.pending, 'data-approved': r.approved, 'data-rejected': r.rejected, 'data-corrected': r.corrected },
          h('strong', {}, `${runId} task state: `), `${r.pending} pending · ${r.approved} approved · ${r.rejected} rejected · ${r.corrected} corrected (of ${r.total})`));
      } catch (err) {
        countsEl.replaceChildren(h('span', { class: 'small' }, `Task state for ${runId} could not be loaded: ${err.message}`));
      }
    }

    function draw() {
      const items = queue[tab];
      if (!selectedId || !all().some((r) => r.resultId === selectedId)) selectedId = items[0] ? items[0].resultId : null;
      tabs.replaceChildren(...['pending', 'completed'].map((t) => h('button', { type: 'button', class: `tab${t === tab ? ' active' : ''}`, 'aria-pressed': String(t === tab), 'data-review-tab': t,
        onclick: () => { tab = t; confirmation = null; selectedId = queue[t][0] ? queue[t][0].resultId : null; draw(); } }, `${t === 'pending' ? 'Pending' : 'Completed'} (${queue.counts[t]})`)));
      listEl.replaceChildren(...(items.length ? items.map((r) => window.SSD.evidence.summary(r, {
        selected: r.resultId === selectedId,
        onSelect: (x) => { selectedId = x.resultId; confirmation = null; draw(); },
        extra: drafts.has(r.resultId) && r.reviewStatus === 'pending' ? h('span', { class: 'draft-tag', 'data-draft': r.resultId }, 'Unsent draft') : null,
      })) : [ui.empty(tab === 'pending' ? 'Nothing is waiting for review.' : 'No decisions recorded yet.')]));
      const r = all().find((x) => x.resultId === selectedId);
      if (!r) { detailEl.replaceChildren(ui.empty('Select a record to inspect its evidence.')); countsEl.replaceChildren(); return; }
      detailEl.replaceChildren(...[
        confirmation,
        window.SSD.evidence.detail(r),
        r.reviewStatus === 'pending'
          ? window.SSD.reviewForm(r, { draft: drafts.get(r.resultId) || {}, onDraft: (d) => drafts.set(r.resultId, d), onDone: (d) => decided(r, d) })
          : h('p', { class: 'small final-note' }, 'This decision is recorded and final in this demo; a different decision on the same result is refused by the server.'),
      ].filter(Boolean)); // no confirmation yet is null, which replaceChildren would print
      loadCounts(r.runId);
    }

    async function decided(r, d) {
      drafts.delete(r.resultId);
      queue = await api('GET', '/api/review-queue');
      const next = queue.pending[0];
      confirmation = ui.notice('ok', `Recorded: ${DECISION_TEXT[d.decision]} ${r.signalId}${d.correctedLabel ? ` (corrected to "${d.correctedLabel}")` : ''}`,
        h('p', {}, `By ${d.reviewer}, ${ui.central(d.decidedAt)}. Saved in the local database. No external action was taken: nothing was published, posted, sent or contacted.`),
        next ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'secondary', 'data-next-pending': next.resultId, onclick: () => { tab = 'pending'; selectedId = next.resultId; confirmation = null; draw(); } }, `Next pending: ${next.signalId} →`)) : h('p', { class: 'small' }, 'Nothing else is waiting for review.'));
      confirmation.setAttribute('data-review-confirmation', d.status);
      draw();
    }

    draw();
    return [
      ui.pageHead('Human review', 'Approve, reject or correct each preliminary classification, with a note. The provider\'s original classification is never changed; your decision is stored beside it. Nothing is published, posted, sent or contacted.'),
      h('div', { class: 'card toolbar review-toolbar' }, tabs, countsEl),
      h('div', { class: 'master-detail' }, h('section', { class: 'card list-card', 'aria-label': 'Review queue' }, listEl), h('section', { class: 'card', 'aria-label': 'Selected record' }, detailEl)),
    ];
  }

  window.SSD.views.review = { title: 'Human review', render: (el) => ui.mount(el, 'Loading the review queue…', build) };
})();
