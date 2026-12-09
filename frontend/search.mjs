// Public web UI. No synthetic directory, study, workspace, or recording imports.
const $=selector=>document.querySelector(selector);
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
let response=null,error=null,previousQuery=null,loading=false,requestId=0,controller;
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
  const labels={supported:'Mentioned in snippet',contradicted:'Snippet conflicts',unknown:'Not established by snippet'};
  return `<div class="snippet-checks"><details><summary>${result.contradiction||items.some(item=>item.status==='contradicted')?'Check requirements carefully':'Requirement checks'}</summary><p class="small-print">Bounded English text checks, based only on the snippet.</p><ul>${items.map(item=>`<li><strong>${esc(item.term)}</strong>: ${esc(labels[item.status]??labels.unknown)}${item.evidence?`<p>“${esc(item.evidence)}”</p>`:''}</li>`).join('')}${phrases.map(item=>`<li>Descriptive support for <strong>${esc(item.term)}</strong>: “${esc(item.phrase)}”</li>`).join('')}</ul>${result.contradiction?`<p>Possible conflict: “${esc(result.contradiction)}”</p>`:''}</details></div>`;
}
function reason(result) {
  const style=$('#explanation-style').value;
  if(style==='off')return '';
  const text=`${esc(result.reason)} These are text-match reasons, not a guarantee of relevance.`;
  return `<div class="explanation">${style==='demand'?`<details><summary>Why this appeared</summary>${text}</details>`:text}</div>`;
}
function card(result) {
  const url=safeURL(result.url);
  if(!url)return '';
  return `<article class="result-card"><div class="card-category">${esc(result.domain)}</div><h3><a class="result-title" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${marked(result.title,result)}</a></h3><p>${marked(result.snippet||'No description was provided by the search engine.',result)}</p><div class="card-bottom"><span class="tag">Web result</span><button class="text-btn inspect-result" data-record="${esc(result.id)}">Inspect match</button></div>${reason(result)}${checks(result)}</article>`;
}
function renderSuggestion() {
  const box=$('#suggestion');
  box.hidden=true;
  if(previousQuery!==null) {
    box.innerHTML='Correction applied. <button id="undo-query">Undo</button>';
    box.hidden=false;return;
  }
  if(!response?.suggestion)return;
  box.innerHTML=`<label for="suggested-query">Try instead</label><input id="suggested-query" maxlength="600" aria-label="Edit suggested query" value="${esc(response.suggestion)}"><button id="apply-suggestion">Apply correction</button><p class="correction-hint">Your query has not changed. Edit this suggestion before applying it.</p>`;
  box.hidden=false;
}
function render() {
  $('#clear-query').hidden=!$('#query').value;
  $('#search-form .search-button').disabled=loading;
  $('#results').setAttribute('aria-busy',String(loading));
  $('#result-count').textContent='';$('#query-note').textContent='';
  $('#search-progress').hidden=!loading;
  $('#search-form').setAttribute('aria-busy',String(loading));
  $('#saved-context').hidden=!response||loading||!!error;
  if(response&&!loading&&!error) {
    const date=new Date(response.fetchedAt);
    const when=Number.isNaN(date.getTime())?'an unknown time':date.toLocaleString();
    $('#saved-context').innerHTML=`<div><strong>${response.fromHistory?'Saved results — no API search used':'Results retrieved'}</strong><p>Retrieved ${esc(when)}${response.fromHistory?'. Pages may have changed since this search.':'. Saved on this computer.'}</p>${response.historyWarning?`<p role="status">${esc(response.historyWarning)}</p>`:''}</div><button id="refresh-results" class="secondary" type="button">Refresh live results</button>`;
  }
  renderHistory();
  if(loading) {
    $('#results-heading').textContent='Searching the web';
    $('#results').innerHTML='<div class="empty"><h3>Looking for results…</h3><p>You can clear or edit your query to cancel.</p></div>';
  } else if(error) {
    $('#results-heading').textContent='Search could not finish';
    const url=safeURL(error.sourceUrl);
    const titles={blocked:'The search engine needs your attention',verification_required:'DuckDuckGo requires verification',access_denied:'DuckDuckGo refused this request',rate_limited:'Search limit reached',not_configured:'Web search needs setup',credentials:'Web search needs setup'};
    $('#results').innerHTML=`<div class="empty search-error" role="alert"><h3>${titles[error.code]??'Search unavailable'}</h3><p>${esc(error.message)}</p>${url?`<a class="secondary external-search" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open Google directly</a>`:''}</div>`;
  } else if(response) {
    $('#results-heading').textContent=response.results.length?'Web results':'No results found';
    $('#result-count').textContent=`${response.results.length} shown`;
    $('#query-note').textContent=`Results for “${response.query}” · ${response.provider??'Search provider'}${response.displayedQuery&&response.displayedQuery.trim()!==response.query.trim()?` · Engine text: “${response.displayedQuery}”`:''}`;
    $('#results').innerHTML=response.results.length?`<div class="result-grid">${response.results.map(card).join('')}</div>`:'<div class="empty"><h3>No web results found</h3><p>Try fewer words or a different time filter.</p></div>';
    const url=safeURL(response.sourceUrl);
    if(url)$('#results').insertAdjacentHTML('beforeend',`<div class="load-row"><a class="secondary external-search" href="${esc(url)}" target="_blank" rel="noopener noreferrer">See more on Google</a></div>`);
  } else {
    $('#results-heading').textContent='Ready when you are';
    $('#results').innerHTML='<div class="empty"><h3>Start with a question or a few words</h3><p>Choose a time filter if needed, then select Search.</p></div>';
  }
  renderSuggestion();
}
function cancel() {requestId++;controller?.abort();controller=null;loading=false;clearInterval(progressTimer);}
function edited() {cancel();response=null;error=null;previousQuery=null;render();}
async function run({preserveUndo=false,refresh=false}={}) {
  const query=$('#query').value.trim();
  if(!query){$('#query').focus();return;}
  cancel();const id=requestId;controller=new AbortController();
  if(!preserveUndo)previousQuery=null;
  response=null;error=null;loading=true;searchStarted=Date.now();$('#progress-label').textContent='Searching…';progressTimer=setInterval(()=>{$('#progress-label').textContent=`Searching… ${Math.floor((Date.now()-searchStarted)/1000)}s`;},1000);render();$('#status').textContent='Searching. Please wait.';
  try {
    const result=await fetch('/api/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,freshness:$('#freshness').value,refresh}),signal:controller.signal});
    let payload;
    try {payload=await result.json();}catch{throw new Error('Start SearchAssist with “node scripts/start-local.mjs” to enable live web search.');}
    if(id!==requestId)return;
    if(!result.ok||payload.error)error={code:payload.error?.code,message:payload.error?.message??'The search engine could not complete the request.',sourceUrl:payload.sourceUrl};
    else if(!Array.isArray(payload.results))throw new Error('The search server returned an unreadable response.');
    else {response=payload;void loadHistory();}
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
async function openSaved(id) {
  cancel();const current=requestId;error=null;previousQuery=null;
  try {
    const result=await fetch(`/api/history/${id}`);const saved=await result.json();
    if(current!==requestId)return;
    if(!result.ok)throw new Error('This saved search is no longer available.');
    response=saved;$('#query').value=saved.query;$('#freshness').value=saved.freshness;
    $('#status').textContent='Saved results opened. No API search used.';render();
  }catch(cause){if(current!==requestId)return;historyMessage=cause.message;renderHistory();}
}
async function deleteSaved(id) {
  try {
    const result=await fetch(id?`/api/history/${id}`:'/api/history',{method:'DELETE',headers:{'Content-Type':'application/json'}});
    if(!result.ok)throw new Error();
    if(!id||response?.savedSearchId===Number(id)){response=null;error=null;previousQuery=null;render();}
    await loadHistory();$('#status').textContent=id?'Saved search deleted.':'Saved searches cleared.';
  }catch{historyMessage='Could not delete saved searches. Please try again.';renderHistory();}
}
$('#history-filter').addEventListener('input',()=>{clearTimeout(historyTimer);historyRequest++;historyTimer=setTimeout(()=>void loadHistory(),200);});
$('#history-list').addEventListener('click',event=>{
  const open=event.target.closest('[data-history-open]'),remove=event.target.closest('[data-history-delete]');
  if(loading)return;
  if(open)void openSaved(open.dataset.historyOpen);
  if(remove)void deleteSaved(remove.dataset.historyDelete);
});
$('#clear-history').addEventListener('click',()=>{if(confirm('Delete all saved searches from this computer?'))void deleteSaved();});
$('#saved-context').addEventListener('click',event=>{if(event.target.id==='refresh-results')void run({refresh:true});});
$('#cancel-search').addEventListener('click',()=>{cancel();response=null;error=null;previousQuery=null;render();$('#status').textContent='Search cancelled.';});
$('#search-form').addEventListener('submit',event=>{event.preventDefault();void run();});
$('#query').addEventListener('input',edited);
$('#freshness').addEventListener('change',edited);
$('#explanation-style').addEventListener('change',render);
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
  const button=event.target.closest('[data-record]');
  const result=response?.results.find(item=>item.id===button?.dataset.record);
  const url=safeURL(result?.url);
  if(!result||!url)return;
  $('#detail-content').innerHTML=`<div class="eyebrow">SEARCH-RESULT SNIPPET</div><h2 id="detail-title">${esc(result.title)}</h2><p>${esc(result.snippet)}</p><p class="web-source">${esc(url)}</p>${reason(result)}${checks(result)}<div class="detail-section"><p>This check uses the search engine’s snippet. The source page has not been independently read or verified.</p><a class="primary external-search" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open source page</a></div>`;
  dialog.showModal();
});
dialog.querySelector('.dialog-close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();});
document.addEventListener('keydown',event=>{
  if(dialog.open)return;
  if(event.key==='/'&&!['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName)){event.preventDefault();$('#query').focus();}
  if(event.key==='Escape'&&document.activeElement===$('#query')){$('#query').value='';edited();}
  if(event.key==='ArrowDown'&&document.activeElement===$('#query')){event.preventDefault();$('#results .result-title')?.focus();}
});
render();

void loadHistory();
