import {records, categories} from './core/data.mjs';

// Progressive presentation only: all changes go through the original controls
// so matching, corrections, study state, and recording remain in the core app.
const $ = selector => document.querySelector(selector);
const descriptions = {
  exact: 'Finds your exact phrase. Spelling variations and related terms are not included.',
  fuzzy: 'Includes close spellings, partial words, and curated related terms in one ranked list.',
  assist: 'Adds match reasons and editable spelling suggestions. Your query changes only when you choose.'
};
const shortcuts = $('#category-shortcuts');
for (const category of categories) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.category = category;
  const count = records.filter(record => category === 'All categories' || record.category === category).length;
  button.textContent = `${category === 'All categories' ? 'All entries' : category} · ${count}`;
  button.addEventListener('click', () => {
    $('#category').value = category;
    $('#category').dispatchEvent(new Event('change', {bubbles: true}));
  });
  shortcuts.append(button);
}
$('#reset-filters').addEventListener('click', () => {
  $('#category').value = 'All categories';
  $('#field').value = 'all';
  $('#category').dispatchEvent(new Event('change', {bubbles: true}));
  $('#category').focus();
});

function syncPresentation() {
  // The archived research template leaves its subtitle inside the h1. Keep
  // that frozen source intact and separate the text in the displayed demo.
  const researchTitle = $('#view-research .page-heading h1');
  const researchSubtitle = researchTitle?.querySelector('p');
  if (researchSubtitle) researchTitle.after(researchSubtitle);
  const mode = $('[data-mode].active')?.dataset.mode ?? 'assist';
  const inTask = !!$('#study-banner') && !$('#study-banner').hidden;
  const filtered = $('#category').value !== 'All categories' || $('#field').value !== 'all';
  $('#mode-description').textContent = descriptions[mode];
  $('#mode-description').hidden = inTask;
  shortcuts.hidden = inTask;
  $('#reset-filters').hidden = !filtered || inTask;
  for (const button of shortcuts.children) {
    button.setAttribute('aria-pressed', String(button.dataset.category === $('#category').value));
  }
  for (const link of document.querySelectorAll('nav [data-view]')) {
    if (link.classList.contains('active')) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }

  const results = $('#results');
  const recovery = results.querySelector('.empty');
  if (recovery && mode === 'assist' && results.querySelector('.result-card')) {
    recovery.classList.add('recovery-notice');
    recovery.querySelector('h3').textContent = 'Close matches worth a look';
    recovery.querySelector('p').textContent = 'These results use related terms, partial words, or close spellings. Your query is unchanged.';
  }
  // Preserve control IDs and delegated click targets while simplifying labels.
  const apply = $('#apply-suggestion');
  if (apply) apply.textContent = 'Apply correction';
  for (const more of results.querySelectorAll('[data-action="more"]')) more.textContent = 'Show more entries';
  const suggestion = $('#suggestion');
  if (!suggestion.hidden && $('#suggested-query')) {
    suggestion.setAttribute('aria-label', 'Optional spelling correction');
    $('#suggested-query').setAttribute('aria-describedby', 'correction-hint');
    if (!$('#correction-hint')) {
      const hint = document.createElement('p');
      hint.id = 'correction-hint';
      hint.className = 'correction-hint';
      hint.textContent = 'Edit this suggestion before applying it. You can undo the change.';
      suggestion.append(hint);
    }
  }
  // Remove purely decorative arrows from dynamically rendered action labels.
  for (const button of document.querySelectorAll('button, .workspace a')) {
    for (const child of button.childNodes) {
      if (child.nodeType === Node.TEXT_NODE && /[↗→↓]/.test(child.textContent)) {
        child.textContent = child.textContent.replace(/[↗→↓]/g, '').trim();
      }
    }
  }
}

// Observe only core-owned render boundaries. Disconnect while decorating to
// avoid self-triggered mutation loops and leave all core handlers untouched.
const observer = new MutationObserver(() => {
  observer.disconnect();
  syncPresentation();
  observe();
});
function observe() {
  for (const id of ['results', 'suggestion', 'view-study', 'view-research', 'view-workspace', 'detail-content']) {
    const target = $('#' + id);
    if (target) observer.observe(target, {childList: true, subtree: true});
  }
  if ($('#study-banner')) observer.observe($('#study-banner'), {attributes: true, attributeFilter: ['hidden']});
}
syncPresentation();
observe();
window.addEventListener('hashchange', syncPresentation);
