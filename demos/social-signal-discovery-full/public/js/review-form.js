/*
 * The human review form for one pending result: approve, reject or correct, with a reviewer note.
 *   - A correction requires a corrected label (different from the provider's) and a note.
 *   - Every decision requires a note and a reviewer (defaults to "Local demo reviewer").
 *   - The submit button names the record, so a decision cannot land on the wrong one.
 *   - Unsent input is kept as a per-record draft (onDraft), so switching records loses nothing and
 *     never carries one record's choices over to another.
 * The server validates again and records the decision locally; nothing is sent anywhere.
 */
(function () {
  'use strict';
  const { h, api } = window.SSD;
  const ui = window.SSD.ui;
  const DEFAULT_REVIEWER = 'Local demo reviewer';

  function reviewForm(result, { draft = {}, onDraft = () => {}, onDone }) {
    const id = result.resultId;
    const radios = [['approve', 'Approve', 'The classification is right.'], ['reject', 'Reject', 'This is not a useful signal.'], ['correct', 'Correct the label', 'The provider chose the wrong label.']]
      .map(([value, label, hint]) => {
        const input = h('input', { type: 'radio', name: `decision-${id}`, value, 'data-decision-option': value, checked: draft.decision === value });
        return h('label', { class: 'choice' }, input, h('span', {}, h('strong', {}, label), h('span', { class: 'small' }, ` · ${hint}`)));
      });
    const others = Object.entries(window.SSD.results.LABELS).filter(([code]) => code !== result.code);
    const label = h('select', { 'data-field': 'correctedLabel', id: `rf-label-${id}` },
      h('option', { value: '' }, 'Choose the corrected label…'), others.map(([code, text]) => h('option', { value: code, selected: draft.correctedLabel === code }, text)));
    const labelField = h('div', { class: 'field correct-only' },
      h('label', { for: `rf-label-${id}` }, 'Corrected label (required for a correction)'), label,
      h('p', { class: 'small' }, 'Provider classification (original, kept unchanged): ', h('strong', {}, result.label)));
    const note = h('textarea', { 'data-field': 'note', id: `rf-note-${id}`, maxlength: 500, rows: 3, placeholder: 'Why? Required for every decision.' }, draft.note || '');
    const reviewer = h('input', { type: 'text', 'data-field': 'reviewer', id: `rf-reviewer-${id}`, maxlength: 80, value: draft.reviewer || ui.store.get('ssd-reviewer') || DEFAULT_REVIEWER });
    const msg = h('div', { 'data-review-msg': true, role: 'status' });
    const submit = h('button', { type: 'submit', 'data-submit-review': id }, `Record decision for ${result.signalId}`);

    const chosen = () => (radios.map((r) => r.querySelector('input')).find((i) => i.checked) || {}).value || '';
    const sync = () => {
      labelField.classList.toggle('hidden', chosen() !== 'correct');
      onDraft({ decision: chosen(), correctedLabel: label.value, note: note.value, reviewer: reviewer.value });
    };
    [label, note, reviewer].forEach((el) => { el.addEventListener('input', sync); el.addEventListener('change', sync); });
    radios.forEach((r) => r.querySelector('input').addEventListener('change', sync));
    labelField.classList.toggle('hidden', chosen() !== 'correct');

    async function send(e) {
      e.preventDefault();
      const decision = chosen();
      const problems = [];
      if (!decision) problems.push('Choose approve, reject or correct.');
      if (decision === 'correct' && !label.value) problems.push('A correction needs a corrected label.');
      if (!note.value.trim()) problems.push('Add a reviewer note explaining the decision.');
      if (!reviewer.value.trim()) problems.push('Enter the reviewer name.');
      if (problems.length) { msg.replaceChildren(ui.notice('bad', 'The decision was not recorded', h('ul', { class: 'msg-list' }, problems.map((p) => h('li', {}, p))))); return; }
      submit.disabled = true;
      msg.replaceChildren(ui.loading('Recording the decision locally…'));
      const body = { decision, note: note.value, reviewer: reviewer.value };
      if (decision === 'correct') body.correctedLabel = label.value;
      try {
        const d = await api('POST', `/api/reviews/${encodeURIComponent(id)}`, body);
        ui.store.set('ssd-reviewer', reviewer.value.trim());
        document.dispatchEvent(new CustomEvent('ssd:review-recorded', { detail: { resultId: id } }));
        onDone(d);
      } catch (err) {
        msg.replaceChildren(ui.notice('bad', 'The decision was not recorded', h('p', {}, err.message)));
        submit.disabled = false;
      }
    }

    return h('form', { class: 'review-form', 'data-review-form': id, novalidate: true, onsubmit: send },
      h('h3', {}, 'Your decision'),
      h('fieldset', { class: 'choices' }, h('legend', { class: 'sr-only' }, 'Decision'), radios),
      labelField,
      h('div', { class: 'field' }, h('label', { for: `rf-note-${id}` }, 'Reviewer note (required)'), note),
      h('div', { class: 'field' }, h('label', { for: `rf-reviewer-${id}` }, 'Reviewer'), reviewer),
      h('div', { class: 'actions' }, submit),
      h('p', { class: 'small' }, 'Decisions are final in this demo and are recorded only in the local database. Approving triggers no external action: nothing is published, posted, sent or contacted.'),
      msg);
  }

  window.SSD.reviewForm = reviewForm;
  window.SSD.reviewForm.DEFAULT_REVIEWER = DEFAULT_REVIEWER;
})();
