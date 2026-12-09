import {records, categories} from './core/data.mjs';
import {search, normalize, explain, kindLabels} from './core/engine.mjs';

// End-user search only. No study/workspace imports, routing, recording, or
// session restoration. The research demo loads the archived application.
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const symbols = {Tools:'⌘', Services:'◎', Resources:'▤', Places:'⌖', Forms:'▧'};
let limit = 12, revealApprox = false, previousQuery = null, matches = [], announcement;
$('#category').innerHTML = categories.map(category => `<option>${esc(category)}</option>`).join('');

function highlight(text, match) {
  if ($('#explanation-style').value === 'off' || !$('#query').value.trim()) return esc(text);
  const terms = [...new Set(match.evidence.flatMap(e => [e.query,e.term]).filter(term => term && term.length > 1))].sort((a,b) => b.length-a.length);
  if (!terms.length) return esc(text);
  const escaped = terms.map(term => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return String(text).split(new RegExp(`(${escaped.join('|')})`, 'ig')).map((part,index) => index%2 ? `<mark>${esc(part)}</mark>` : esc(part)).join('');
}
function explanation(match) {
  if (match.kind === 'browse' || $('#explanation-style').value === 'off') return '';
  const text = esc(explain(match));
  return `<div class="explanation">${$('#explanation-style').value === 'demand' ? `<details><summary>Why this matched</summary>${text}</details>` : text}</div>`;
}
function card(match) {
  const record = match.record;
  const approximate = !['direct','browse'].includes(match.kind);
  const showReason = match.kind !== 'browse' && $('#explanation-style').value !== 'off';
  return `<article class="result-card"><div class="card-top"><span class="card-symbol" aria-hidden="true">${symbols[record.category]}</span><div><div class="card-category">${esc(record.category)}</div><h3><button class="result-title" data-record="${esc(record.id)}">${highlight(record.title,match)}</button></h3></div></div><p>${highlight(record.description,match)}</p><div class="card-bottom"><span class="tag">${esc(record.tags[0])}</span>${showReason ? `<span class="match-badge ${approximate ? 'approx' : ''}">${esc(kindLabels[match.kind])}</span>` : '<span class="tag">Directory entry</span>'}</div>${explanation(match)}</article>`;
}
const grid = entries => `<div class="result-grid">${entries.map(card).join('')}</div>`;

function suggestion() {
  const box = $('#suggestion');
  box.hidden = true;
  if (!$('#query').value.trim()) return;
  if (previousQuery !== null) {
    box.innerHTML = 'Correction applied. <button id="undo-query">Undo</button>';
    box.hidden = false;
    return;
  }
  const first = matches[0];
  if (!first || first.kind !== 'spelling' || first.coverage < 1) return;
  const changes = first.evidence.filter(e => e.kind === 'spelling');
  const proposed = normalize($('#query').value).split(' ').map(term => changes.find(e => e.query === term)?.term ?? term).join(' ');
  if (proposed === normalize($('#query').value)) return;
  box.innerHTML = `<label for="suggested-query">Did you mean</label><input id="suggested-query" maxlength="256" aria-label="Edit suggested query" value="${esc(proposed)}"><button id="apply-suggestion">Apply correction</button><span class="sr-only">Your original query has not changed.</span>`;
  box.hidden = false;
}

function render() {
  clearTimeout(announcement);
  const query = $('#query').value;
  matches = search(records, query, {mode:'assist', category:$('#category').value, field:$('#field').value, related:$('#related').checked});
  const direct = matches.filter(match => ['direct','browse'].includes(match.kind));
  const approximate = matches.filter(match => !['direct','browse'].includes(match.kind));
  const preference = $('#approx-style').value;
  const showApproximate = preference === 'separate' || (preference === 'request' && revealApprox);
  $('#results-heading').textContent = query.trim() ? 'Search results' : 'The directory';
  $('#result-count').textContent = `${matches.length} ${query.trim() ? (matches.length === 1 ? 'match' : 'matches') : (matches.length === 1 ? 'entry' : 'entries')}`;
  $('#query-note').textContent = query.trim() ? `Results for “${query}”` : 'Browse all entries or search above.';
  let html = '', shown = 0;
  if (!query.trim()) {
    html = grid(direct.slice(0,limit));
    shown = Math.min(limit,direct.length);
  } else {
    if (direct.length) {
      const visible = direct.slice(0,limit);
      shown += visible.length;
      html += `<div class="group-heading">Direct matches <span>${direct.length} containing your words</span></div>${grid(visible)}`;
    } else if (approximate.length && showApproximate) {
      html += '<div class="empty recovery-notice"><h3>Close matches worth a look</h3><p>These results use related terms, partial words, or close spellings. Your query is unchanged.</p></div>';
    }
    if (approximate.length && showApproximate) {
      const visible = approximate.slice(0,Math.max(0,limit-shown));
      shown += visible.length;
      if (visible.length) html += `<div class="group-heading">Approximate matches <span>Related, partial, or close in spelling · ${approximate.length} found</span></div>${grid(visible)}`;
    }
    if (approximate.length && preference === 'request' && !revealApprox) html += `<div class="load-row"><button class="secondary" data-action="reveal">Show ${approximate.length} approximate matches</button></div>`;
    if (approximate.length && preference === 'none') html += `<p class="small-print section-gap">${approximate.length} approximate matches are hidden. Change Search options to see them.</p>`;
  }
  if (!matches.length) html = '<div class="empty"><h3>No results found</h3><p>Try fewer words, change your filters, or browse the directory.</p><div class="empty-actions"><button class="secondary" data-action="browse">Browse all entries</button></div></div>';
  const available = direct.length + (query.trim() && showApproximate ? approximate.length : 0);
  if (available > shown) html += '<div class="load-row"><button class="secondary" data-action="more">Show more entries</button></div>';
  $('#results').innerHTML = html;
  $('#clear-query').hidden = !query;
  suggestion();
  announcement = setTimeout(() => {$('#status').textContent = `${matches.length} matches found. ${shown} shown.`;}, 200);
}
function changed() {
  previousQuery = null;
  limit = 12;
  revealApprox = false;
  render();
}
$('#query').addEventListener('input', changed);
$('#clear-query').addEventListener('click', () => {$('#query').value = ''; changed(); $('#query').focus();});
$('#search-form').addEventListener('submit', event => {event.preventDefault(); render(); $('#results .result-title')?.focus();});
for (const button of document.querySelectorAll('[data-example]')) button.addEventListener('click', () => {$('#query').value = button.dataset.example; changed(); $('#query').focus();});
for (const id of ['category','field','related','explanation-style','approx-style']) $('#' + id).addEventListener('change', changed);
$('#options-toggle').addEventListener('click', () => {
  $('#search-options').hidden = !$('#search-options').hidden;
  $('#options-toggle').setAttribute('aria-expanded', String(!$('#search-options').hidden));
});
$('#suggestion').addEventListener('click', event => {
  if (event.target.id === 'apply-suggestion') {
    previousQuery = $('#query').value;
    $('#query').value = $('#suggested-query').value;
    limit = 12;
    revealApprox = false;
    render();
    $('#query').focus();
  } else if (event.target.id === 'undo-query') {
    $('#query').value = previousQuery;
    changed();
    $('#query').focus();
  }
});
function details(id) {
  const match = matches.find(entry => entry.record.id === id);
  if (!match) return;
  const record = match.record;
  $('#detail-content').innerHTML = `<div class="eyebrow">${esc(record.category)} / DIRECTORY ENTRY</div><h2 id="detail-title">${highlight(record.title,match)}</h2><p>${esc(record.description)}</p><div class="detail-meta">${record.tags.map(tag => `<span class="tag">${esc(tag)}</span>`).join('')}</div>${match.kind !== 'browse' && $('#explanation-style').value !== 'off' ? `<div class="detail-section"><h3>Why this matched</h3><p>${esc(explain(match))}</p></div>` : ''}<div class="detail-section"><h3>About this entry</h3><p>This is a synthetic directory entry. It does not open an external service.</p></div>`;
  $('#detail-dialog').showModal();
}
$('#results').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.record) return details(button.dataset.record);
  if (button.dataset.action === 'more') {limit += 12; render();}
  if (button.dataset.action === 'reveal') {revealApprox = true; render();}
  if (button.dataset.action === 'browse') {
    $('#query').value = '';
    $('#category').value = 'All categories';
    $('#field').value = 'all';
    changed();
    $('#query').focus();
  }
});
const dialog = $('#detail-dialog');
dialog.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
});
document.addEventListener('keydown', event => {
  if (dialog.open) return;
  if (event.key === '/' && !['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName)) {event.preventDefault(); $('#query').focus();}
  if (event.key === 'Escape' && document.activeElement === $('#query')) {$('#query').value = ''; changed();}
  if (event.key === 'ArrowDown' && document.activeElement === $('#query')) {event.preventDefault(); $('#results .result-title')?.focus(); return;}
  if (['ArrowDown','ArrowUp'].includes(event.key) && document.activeElement?.matches('.result-title')) {
    const buttons = [...document.querySelectorAll('#results .result-title')];
    const next = buttons.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : -1);
    event.preventDefault();
    if (next < 0) $('#query').focus(); else buttons[Math.min(next,buttons.length-1)]?.focus();
  }
});
render();
