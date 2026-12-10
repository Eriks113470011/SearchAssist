// Public web UI. No synthetic directory, study, workspace, or recording imports.
import {installArrowNavigation} from './keyboard.mjs';
const $=selector=>document.querySelector(selector);
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
let response=null,error=null,previousQuery=null,loading=false,requestId=0,controller;
let navigationLoading=false,detailReturnFocus;
const preferenceKey='searchassist.matchReasons';
try{const style=localStorage.getItem(preferenceKey);if(['short','demand','off'].includes(style))$('#explanation-style').value=style;}catch{}
let lastAttempt=null,undoDeletion=null,undoBusy=false,undoTimer;
let historyItems=[],historyMessage='',historyRequest=0,historyTimer,progressTimer,searchStarted=0;
function safeURL(value) {try {const url=new URL(value);return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password?url.href:null;}catch{return null;}}
function marked(text,result) {
  if($('#explanation-style').value==='off')return esc(text);
  const terms=[...new Set((result.evidence??[]).flatMap(e=>[e.query,e.term]).filter(term=>term?.length>1))].sort((a,b)=>b.length-a.length);
  if(!terms.length)return esc(text);
  const pattern=terms.map(term=>term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
  return String(text).split(new RegExp(`(${pattern})`,'ig')).map((part,index)=>index%2?`<mark>${esc(part)}</mark>`:esc(part)).join('');
}
function checks(result) {
  const items=result.requirements??[];
  const phrases=result.positivePhrases??[];
  if(!items.length&&!result.contradiction&&!phrases.length)return '';
  const labels={supported:'Mentioned in the description',contradicted:'The description conflicts',unknown:'Not confirmed by the description'};
  return `<div class="snippet-checks"><details><summary>${result.contradiction||items.some(item=>item.status==='contradicted')?'Check this result carefully':'Check your requirements'}</summary><p class="small-print">These checks look for a limited set of English phrases in the result description. Open the page to confirm.</p><ul>${items.map(item=>`<li><strong>${esc(item.term)}</strong>: ${esc(labels[item.status]??labels.unknown)}${item.evidence?`<p>“${esc(item.evidence)}”</p>`:''}</li>`).join('')}${phrases.map(item=>`<li>The description supports <strong>${esc(item.term)}</strong>: “${esc(item.phrase)}”</li>`).join('')}</ul>${result.contradiction?`<p>Possible mismatch: “${esc(result.contradiction)}”</p>`:''}</details></div>`;
}
function reason(result) {
  const style=$('#explanation-style').value;
  if(style==='off')return '';
  const description=result.kind==='provider'?'The search engine returned this page. We did not find a close word match in its title or description.':String(result.reason??'').replaceAll('query’s','search’s').replaceAll('separate fields','the title and description');
  const text=`${esc(description)} Matching words do not guarantee that a page meets your needs.`;
  return `<div class="explanation">${style==='demand'?`<details><summary>Why this result?</summary>${text}</details>`:text}</div>`;
}
function card(result) {
  const url=safeURL(result.url);
  if(!url)return '';
  return `<article class="result-card"><div class="card-category">${esc(result.domain)}</div><h3><a class="result-title" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${marked(result.title,result)}</a></h3><p>${marked(result.snippet||'No description was provided by the search engine.',result)}</p><div class="card-bottom"><span class="tag">Web result</span><button class="text-btn inspect-result" data-record="${esc(result.id)}">Why this result?</button></div>${reason(result)}${checks(result)}</article>`;
}
function renderSuggestion() {
  const box=$('#suggestion');
  box.hidden=true;
  if(previousQuery!==null) {
    box.innerHTML='Correction applied. <button id="undo-query">Undo</button>';
    box.hidden=false;return;
  }
  if(loading||draftChanged()||!response?.suggestion)return;
  box.innerHTML=`<label for="suggested-query">Did you mean?</label><input id="suggested-query" maxlength="600" aria-label="Edit suggested query" value="${esc(response.suggestion)}"><button id="apply-suggestion">Apply correction</button><p class="correction-hint">Your query has not changed. This suggestion comes from result text. Edit it before applying; Apply searches only when you choose it.</p>`;
  box.hidden=false;
}
function draftChanged() {return !!response&&($('#query').value.trim()!==response.query||$('#freshness').value!==(response.freshness??'any'));}
function renderError() {
  const box=$('#search-feedback');box.hidden=!error;
  if(!error)return;
  const messages={
    not_configured:['Web search needs setup','Live search has not been set up on this computer. You can still open saved searches.'],
    credentials:['Web search needs setup','The search service could not accept this computer’s access key. Check setup before trying another live search.'],
    rate_limited:['Search limit reached','The search service has reached an account or request limit. Open saved results, or check the account before trying again.'],
    timeout:['The search took too long','The search service did not respond in time. You can try again or open saved results.'],
    connection:['Cannot reach the local search app','Make sure the SearchAssist server is still running, then try again.'],
    provider_unavailable:['Cannot reach the search service','Check your internet connection, then try again or open saved results.'],
    busy:['Another search is finishing','Wait a moment before trying again. Your previous results are still available.'],
    verification_required:['DuckDuckGo requires verification','This search needs verification. Open the search engine directly for a manual search.'],
    access_denied:['DuckDuckGo refused this request','The search engine refused this request. You can open it directly or use saved results.'],
    saved_missing:['Saved search is no longer available','This saved search may have been deleted. Open another saved search, or enter a query to search again. No live search was requested.'],
    history_connection:['Could not open saved results','Make sure the local server is running, then reopen the search from Saved searches. No live search was requested.']
  };
  const [title,message]=messages[error.code]??['Search unavailable','The search service could not finish this search. Try again later or open saved results.'];
  const setup=['credentials','not_configured'].includes(error.code),quota=error.code==='rate_limited';
  const retry=!!lastAttempt&&!setup&&!quota&&!['verification_required','access_denied'].includes(error.code);
  const url=safeURL(error.sourceUrl);
  box.innerHTML=`<h3>${title}</h3><p>${message}${response?' Your previous results are shown below.':''}</p><div class="recovery-actions">${retry?'<button type="button" id="retry-search" class="secondary">Try again</button>':''}<button type="button" id="open-saved-results" class="secondary">Open saved searches</button>${setup||quota?`<button type="button" data-help="${setup?'setup':'limits'}" class="text-btn">${setup?'Setup help':'Search limit help'}</button>`:''}${url?`<a class="secondary external-search" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open Google directly</a>`:''}</div>`;
}
function render() {
  document.body.classList.toggle('has-results',!!response);
  $('#clear-query').hidden=!$('#query').value;
  $('#search-form .search-button').disabled=loading;
  $('#navigation-status').hidden=!navigationLoading;
  $('#results').setAttribute('aria-busy',String(loading));
  $('#result-count').textContent='';$('#query-note').textContent='';
  $('#search-progress').hidden=!loading;
  $('#search-form').setAttribute('aria-busy',String(loading));
  $('#saved-context').hidden=!response;
  if(response) {
    const date=new Date(response.fetchedAt);
    const when=Number.isNaN(date.getTime())?'an unknown time':date.toLocaleString();
    const title=response.deletedLocally?'Results removed from saved searches':response.fromHistory?'Saved results — no new web search':'Results retrieved';
    const suffix=response.deletedLocally?'. These results are still displayed, but are no longer saved.':response.historyWarning?'. Not saved on this computer.':response.fromHistory?'. Pages may have changed since this search.':'. Saved on this computer.';
    $('#saved-context').innerHTML=`<div><strong>${title}</strong><p>Retrieved ${esc(when)}${suffix}</p>${draftChanged()?`<p class="draft-notice">Still showing “${esc(response.query)}”. Select Search to use your edits.</p><button class="text-btn" id="restore-displayed" type="button">Restore displayed search</button>`:''}${response.historyWarning?`<p role="status">${esc(response.historyWarning)}</p>`:''}</div><button id="refresh-results" class="secondary" type="button" ${loading?'disabled':''}>Refresh live results</button>`;
  }
  renderHistory();renderError();renderUndo();
  if(response) {
    $('#results-heading').textContent=response.results.length?'Web results':'No results found';
    $('#result-count').textContent=`${response.results.length} shown`;
    $('#query-note').textContent=`Results for “${response.query}” · ${response.provider??'Search provider'}`;
    $('#results').innerHTML=response.results.length?`<div class="result-grid">${response.results.map(card).join('')}</div>`:`<div class="empty"><h3>No web results found</h3><p>Try fewer words or a different time filter.</p>${response.freshness&&response.freshness!=='any'?'<button id="search-any-time" class="secondary" type="button">Search any time</button>':''}</div>`;
    const url=safeURL(response.sourceUrl);
    if(url)$('#results').insertAdjacentHTML('beforeend',`<div class="load-row"><a class="secondary external-search" href="${esc(url)}" target="_blank" rel="noopener noreferrer">See more on Google</a></div>`);
  } else if(loading) {
    $('#results-heading').textContent='Searching the web';
    $('#results').innerHTML='<div class="empty"><h3>Looking for results…</h3><p>You can cancel without losing your search text.</p></div>';
  } else {
    $('#results-heading').textContent=error?'Search could not finish':'Ready when you are';
    $('#results').innerHTML=error?'':'<div class="empty"><h3>Start with a question or a few words</h3><p>Choose a time filter if needed, then select Search.</p></div>';
  }
  renderSuggestion();
}
function cancel() {requestId++;controller?.abort();controller=null;loading=false;navigationLoading=false;clearInterval(progressTimer);}
function edited() {cancel();error=null;previousQuery=null;render();}
async function run({preserveUndo=false,refresh=false}={}) {
  const query=$('#query').value.trim();
  if(!query){$('#query').focus();return;}
  cancel();const id=requestId;controller=new AbortController();
  if(!preserveUndo)previousQuery=null;
  lastAttempt={query,freshness:$('#freshness').value,refresh};
  error=null;loading=true;searchStarted=Date.now();$('#progress-label').textContent='Searching…';progressTimer=setInterval(()=>{$('#progress-label').textContent=`Searching… ${Math.floor((Date.now()-searchStarted)/1000)}s`;},1000);render();$('#status').textContent='Searching. Please wait.';
  try {
    const result=await fetch('/api/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,freshness:$('#freshness').value,refresh}),signal:controller.signal});
    let payload;
    try {payload=await result.json();}catch{throw new Error('Start SearchAssist with “node scripts/start-local.mjs” to enable live web search.');}
    if(id!==requestId)return;
    if(!result.ok||payload.error)error={code:payload.error?.code,message:payload.error?.message??'The search engine could not complete the request.',sourceUrl:payload.sourceUrl};
    else if(!Array.isArray(payload.results))throw new Error('The search server returned an unreadable response.');
    else {response=payload;recordNavigation(payload);void loadHistory();}
  } catch(cause) {
    if(id!==requestId||cause.name==='AbortError')return;
    error={code:'connection',message:cause.message==='Failed to fetch'?'The local search server is unavailable. Make sure it is still running.':cause.message};
  } finally {
    if(id===requestId) {
      loading=false;clearInterval(progressTimer);render();
      $('#status').textContent=error?'Search could not finish.':`${response?.results.length??0} web results shown.`;
    }
  }
}
function renderHistory() {
  $('#history-count').textContent=historyItems.length?`(${historyItems.length}${historyItems.length===100?'+':''})`:'';
  $('#clear-history').disabled=loading||!historyItems.length;
  $('#history-list').innerHTML=historyItems.length?historyItems.map(item=>`<div class="history-row"><button type="button" class="history-open" data-history-open="${item.id}" ${loading?'disabled':''}><strong>${esc(item.query)}</strong><span>${esc(new Date(item.fetchedAt).toLocaleString())} · ${esc(item.freshness==='any'?'Any time':`Past ${item.freshness}`)} · ${item.resultCount} results</span></button><button type="button" class="text-btn" data-history-delete="${item.id}" aria-label="Delete saved search: ${esc(item.query)}" ${loading?'disabled':''}>Delete</button></div>`).join(''):'<p>No saved searches match. Completed searches will appear here.</p>';
  $('#history-status').textContent=historyMessage;
}
async function loadHistory() {
  const id=++historyRequest;
  try {
    const result=await fetch(`/api/history?q=${encodeURIComponent($('#history-filter').value)}`);
    if(!result.ok)throw new Error();
    const payload=await result.json();if(id!==historyRequest)return;
    historyItems=payload.searches;historyMessage=historyItems.length===100?'Showing the newest 100 matches. Filter to find older searches.':'';
  }catch{if(id!==historyRequest)return;historyMessage='Saved searches could not be loaded. Check that the local server is running.';}
  renderHistory();
}
function recordNavigation(saved) {
  if(!Number.isSafeInteger(saved.savedSearchId)||saved.savedSearchId<1)return;
  const hash=`#saved-${saved.savedSearchId}`;
  const state={searchAssist:true,savedSearchId:saved.savedSearchId};
  // Store only a row identifier, never query text or result snapshots in browser history.
  try{if(location.hash===hash)window.history.replaceState(state,'',hash);else window.history.pushState(state,'',hash);}catch{}
}
async function openSaved(id,{record=true}={}) {
  cancel();const current=requestId;error=null;previousQuery=null;lastAttempt=null;
  navigationLoading=true;render();$('#status').textContent='Opening saved results. No new web search.';
  try {
    const result=await fetch(`/api/history/${id}`);const saved=await result.json();
    if(current!==requestId)return;
    if(!result.ok){response=null;error={code:result.status===404?'saved_missing':'history_connection'};return;}
    response=saved;$('#query').value=saved.query;$('#freshness').value=saved.freshness;
    if(record)recordNavigation(saved);
    $('#status').textContent=`Saved results for ${saved.query} opened. No new web search.`;
  }catch{if(current!==requestId)return;response=null;error={code:'history_connection'};}
  finally{if(current===requestId){navigationLoading=false;render();if(error)$('#status').textContent='Saved results could not be opened. No live search was requested.';$('#results-heading').focus({preventScroll:true});}}
}
function restoreNavigation() {
  if($('#detail-dialog').open)$('#detail-dialog').close();
  if($('#help-dialog').open)$('#help-dialog').close();
  const match=/^#saved-([1-9]\d{0,14})$/.exec(location.hash);
  if(match){void openSaved(Number(match[1]),{record:false});return;}
  cancel();navigationLoading=false;response=null;error=null;previousQuery=null;lastAttempt=null;
  $('#query').value='';$('#freshness').value='any';render();$('#status').textContent='Ready for a new search.';
}
window.addEventListener('popstate',restoreNavigation);
function renderUndo() {
  const box=$('#history-feedback');box.hidden=!undoDeletion;
  if(undoDeletion)box.innerHTML=`<span>Deleted “${esc(undoDeletion.query)}” from saved searches. Undo is available for five minutes.</span><button id="undo-delete" class="secondary" type="button" ${undoBusy?'disabled':''}>${undoBusy?'Restoring…':'Undo deletion'}</button><button id="dismiss-undo" class="text-btn" type="button" aria-label="Dismiss deletion message">Dismiss</button>`;
}
async function deleteSaved(id) {
  try {
    const result=await fetch(id?`/api/history/${id}`:'/api/history',{method:'DELETE',headers:{'Content-Type':'application/json'}});
    if(!result.ok)throw new Error();
    const deleted=await result.json();clearTimeout(undoTimer);
    undoDeletion=id?{token:deleted.undoToken,expiresAt:deleted.undoExpiresAt,query:deleted.query}:null;
    if(undoDeletion)undoTimer=setTimeout(()=>{undoDeletion=null;renderUndo();},Math.max(0,undoDeletion.expiresAt-Date.now()));
    if(response&&(!id||response.savedSearchId===Number(id)))response={...response,deletedLocally:true};
    render();await loadHistory();
    if(!id){historyMessage='All saved searches deleted.';renderHistory();}
    $('#status').textContent=id?'Saved search deleted. Undo is available.':'Saved searches cleared.';
  }catch{historyMessage='Could not delete saved searches. Please try again.';renderHistory();}
}
async function undoDelete() {
  if(!undoDeletion||undoBusy)return;
  const action=undoDeletion;undoBusy=true;renderUndo();
  try {
    const result=await fetch('/api/history/undo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:action.token})});
    const restored=await result.json();
    if(!result.ok)throw new Error(restored.error?.message??'This deletion could not be undone.');
    // Do not replace a different search the user opened while Undo was pending.
    if(response?.deletedLocally&&response.query===restored.search.query&&response.freshness===restored.search.freshness)response=restored.search;
    if(undoDeletion===action){undoDeletion=null;clearTimeout(undoTimer);}
    await loadHistory();historyMessage=restored.restored?'Saved search restored.':'A newer saved version already exists and was kept.';
    $('#status').textContent=historyMessage;
  }catch(cause){historyMessage=cause.message;}
  finally{undoBusy=false;render();}
}
$('#history-filter').addEventListener('input',()=>{clearTimeout(historyTimer);historyRequest++;historyTimer=setTimeout(()=>void loadHistory(),200);});
$('#history-list').addEventListener('click',event=>{
  const open=event.target.closest('[data-history-open]'),remove=event.target.closest('[data-history-delete]');
  if(loading)return;
  if(open)void openSaved(open.dataset.historyOpen);
  if(remove)void deleteSaved(remove.dataset.historyDelete);
});
$('#clear-history').addEventListener('click',()=>{if(confirm('Delete all saved searches from this computer?'))void deleteSaved();});
function restoreDisplayed(){if(!response)return;$('#query').value=response.query;$('#freshness').value=response.freshness??'any';edited();}
$('#saved-context').addEventListener('click',event=>{
  if(event.target.id==='refresh-results'){restoreDisplayed();void run({refresh:true});}
  if(event.target.id==='restore-displayed'){restoreDisplayed();$('#query').focus();}
});
$('#history-feedback').addEventListener('click',event=>{
  if(event.target.id==='undo-delete')void undoDelete();
  if(event.target.id==='dismiss-undo'){undoDeletion=null;clearTimeout(undoTimer);renderUndo();}
});
$('#search-feedback').addEventListener('click',event=>{
  if(event.target.id==='retry-search'&&lastAttempt){$('#query').value=lastAttempt.query;$('#freshness').value=lastAttempt.freshness;void run({refresh:lastAttempt.refresh});}
  if(event.target.id==='open-saved-results'){$('#saved-searches').open=true;$('#history-filter').focus();void loadHistory();}
});
$('#cancel-search').addEventListener('click',()=>{cancel();error=null;previousQuery=null;render();$('#status').textContent='Search cancelled. Previous results are still available.';});
$('#search-form').addEventListener('submit',event=>{event.preventDefault();void run();});
$('#query').addEventListener('input',edited);
$('#freshness').addEventListener('change',edited);
$('#explanation-style').addEventListener('change',()=>{let saved=true;try{localStorage.setItem(preferenceKey,$('#explanation-style').value);}catch{saved=false;}render();$('#status').textContent=saved?'Display preference saved in this browser.':'Display preference changed for this visit.';});
$('#clear-query').addEventListener('click',()=>{$('#query').value='';edited();$('#query').focus();});
for(const button of document.querySelectorAll('[data-example]'))button.addEventListener('click',()=>{$('#query').value=button.dataset.example;void run();});
$('#suggestion').addEventListener('click',event=>{
  if(event.target.id==='apply-suggestion') {
    const query=$('#suggested-query').value.trim();
    if(!query){$('#suggested-query').focus();return;}
    previousQuery=$('#query').value;$('#query').value=query;void run({preserveUndo:true});
  } else if(event.target.id==='undo-query') {$('#query').value=previousQuery;void run();}
});
const dialog=$('#detail-dialog');
$('#results').addEventListener('click',event=>{
  if(event.target.id==='search-any-time'&&response){$('#query').value=response.query;$('#freshness').value='any';void run();return;}
  const button=event.target.closest('[data-record]');
  const result=response?.results.find(item=>item.id===button?.dataset.record);
  const url=safeURL(result?.url);
  if(!result||!url)return;
  $('#detail-content').innerHTML=`<div class="eyebrow">RESULT DESCRIPTION</div><h2 id="detail-title">${esc(result.title)}</h2><p>${esc(result.snippet)}</p><p class="web-source">${esc(url)}</p>${reason(result)}${checks(result)}<div class="detail-section"><p>These explanations use the title and short description supplied by the search engine. Open the source page to check the complete information.</p><a class="primary external-search" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open source page</a></div>`;
  detailReturnFocus=button;dialog.showModal();
});
dialog.addEventListener('close',()=>{const active=document.activeElement;if(active===document.body||active===dialog||dialog.contains(active))(detailReturnFocus?.isConnected?detailReturnFocus:$('#query')).focus();});
dialog.querySelector('.dialog-close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();});
document.addEventListener('keydown',event=>{
  if(dialog.open||$('#help-dialog').open)return;
  if(event.key==='/'&&!['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName)){event.preventDefault();$('#query').focus();}
  if(event.key==='Escape'&&loading){event.preventDefault();cancel();error=null;render();$('#status').textContent='Search cancelled.';}
  if(event.key==='ArrowDown'&&!event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&document.activeElement===$('#query')&&$('#results .result-title')){event.preventDefault();$('#results .result-title').focus();}
});
const helpDialog=$('#help-dialog');
let helpReturnFocus;
function filterHelp(){const term=$('#help-filter').value.trim().toLowerCase();let matches=0;for(const article of helpDialog.querySelectorAll('[data-help-topic]')){article.hidden=!!term&&!article.textContent.toLowerCase().includes(term);if(!article.hidden)matches++;}$('#help-empty').hidden=matches>0;}
function showHelp(topic=''){$('#help-filter').value=topic;filterHelp();if(!helpDialog.open){helpReturnFocus=document.activeElement;helpDialog.showModal();}$('#help-filter').focus();}
document.addEventListener('click',event=>{const button=event.target.closest('[data-help]');if(button)showHelp(button.dataset.help);});
$('#help-filter').addEventListener('input',filterHelp);
helpDialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();helpDialog.close();}});
helpDialog.addEventListener('close',()=>{const active=document.activeElement;if(active===document.body||active===helpDialog||helpDialog.contains(active))(helpReturnFocus?.isConnected?helpReturnFocus:$('#open-help')).focus();});
helpDialog.querySelector('.dialog-close').addEventListener('click',()=>helpDialog.close());
helpDialog.addEventListener('click',event=>{if(event.target!==helpDialog)return;const r=helpDialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)helpDialog.close();});
// Keep keyboard focus within the active dialog until it is closed.
for(const modal of [dialog,helpDialog])modal.addEventListener('keydown',event=>{
  if(event.key!=='Tab')return;
  const controls=[...modal.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex]')].filter(node=>!node.disabled&&node.tabIndex>=0&&node.getClientRects().length);
  const first=controls[0],last=controls.at(-1),current=document.activeElement;
  if(!first){event.preventDefault();modal.focus();return;}
  if(event.shiftKey&&(current===first||!modal.contains(current))){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&(current===last||!modal.contains(current))){event.preventDefault();first.focus();}
});
installArrowNavigation();
try{if(!/^#saved-[1-9]\d{0,14}$/.test(location.hash))window.history.replaceState({searchAssist:true,savedSearchId:null},'',location.href);}catch{}
render();
void loadHistory();
if(/^#saved-[1-9]\d{0,14}$/.test(location.hash))restoreNavigation();
