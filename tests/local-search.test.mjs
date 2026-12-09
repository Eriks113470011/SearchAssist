import test from 'node:test';
import assert from 'node:assert/strict';
import {destination,validateSearch,normalizeResults,searchURL} from '../local/results.mjs';
import {createBrowserSearch,SearchError} from '../local/browser-search.mjs';
import {startLocalServer} from '../local/server.mjs';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('public search preserves Unicode and operators and bounds input',()=>{
  assert.deepEqual(validateSearch({query:'  日本語 site:example.org  ',freshness:'week'}),{query:'日本語 site:example.org',freshness:'week'});
  for(const query of ['',null,'x'.repeat(601),'a\nb'])assert.throws(()=>validateSearch({query}));
  assert.throws(()=>validateSearch({query:'valid',freshness:'arbitrary'}));
  const url=new URL(searchURL('a & b','week'));
  assert.equal(url.hostname,'html.duckduckgo.com');assert.equal(url.searchParams.get('q'),'a & b');assert.equal(url.searchParams.get('df'),'w');
});
test('external result URLs decode engine redirects but reject executable URLs and ads',()=>{
  assert.equal(destination('//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.org%2Fpage'),'https://example.org/page');
  for(const url of ['javascript:alert(1)','data:text/html,hello','https://user:pass@example.org','https://duckduckgo.com/y.js?ad=1'])assert.equal(destination(url),null);
});
test('result normalization preserves provider order, deduplicates and annotates public snippets',()=>{
  const raw={rows:[{title:'Calendar resources',url:'https://example.org/a',snippet:'Calendar events for students.'},{title:'Duplicate',url:'https://example.org/a'},{title:'Other result',url:'https://example.net/b',snippet:'Something else'},{title:'Bad link',url:'javascript:alert(1)'}]};
  const result=normalizeResults(raw,'calender');
  assert.deepEqual(result.results.map(r=>r.url),['https://example.org/a','https://example.net/b']);
  assert.equal(result.suggestion,'calendar');assert.equal(result.results[0].kind,'spelling');assert.equal(result.results[1].kind,'provider');
  assert.equal(normalizeResults(raw,'日本語').results[0].kind,'provider');
});
test('snippet constraints expose uncertainty and conflicts without silently removing results',()=>{
  const {results}=normalizeResults({rows:[{title:'Museum entry',url:'https://example.org',snippet:'The museum is closed. No new bookings are available.'}]},'open museum');
  assert.equal(results.length,1);assert.ok(results[0].contradiction);assert.ok(results[0].requirements.some(r=>r.term==='open'&&r.status!=='supported'));
});
test('V5.4 positive paraphrase rules remain bounded to descriptive snippet evidence',()=>{
  const rows=[{title:'Parcel labels',url:'https://example.org',snippet:'Parcel labels remain readable and attached after soaking in water.'}];
  const {results}=normalizeResults({rows},'waterproof parcel labels');
  assert.equal(results[0].positivePhrases[0].term,'waterproof');
  assert.equal(results[0].positivePhrases[0].source,'search-result-snippet');
  rows[0].snippet='Parcel labels do not remain readable and attached after soaking in water.';
  assert.equal(normalizeResults({rows},'waterproof parcel labels').results[0].positivePhrases.length,0);
});
function fakeBrowser(snapshot,{status=200,pause}={}) {
  let closes=0;
  return {on(){},async newContext(){return {async newPage(){return {setDefaultTimeout(){},async goto(){await pause;return {status:()=>status,ok:()=>status===200};},async evaluate(){return snapshot;}};},async close(){closes++;}};},async close(){},get closes(){return closes;}};
}
test('browser adapter distinguishes no-results, blocks, layout failures and launch failures',async()=>{
  for(const [snapshot,status,expected] of [[{rows:[],noResults:true},200,'no-results'],[{rows:[],challenge:true},200,'verification_required'],[{rows:[]},403,'access_denied'],[{rows:[]},429,'rate_limited'],[{rows:[]},200,'layout_changed']]) {
    const browser=fakeBrowser(snapshot,{status});const adapter=createBrowserSearch({launchBrowser:async()=>browser,minimumInterval:0});
    if(expected==='no-results')assert.equal((await adapter.search({query:'nothing'})).status,expected);
    else await assert.rejects(adapter.search({query:'anything'}),error=>error.code===expected&&(!['access_denied','rate_limited'].includes(expected)||error.providerStatus===status));
    assert.equal(browser.closes,1);await adapter.close();
  }
  const adapter=createBrowserSearch({launchBrowser:async()=>{throw new Error('private filesystem path');},minimumInterval:0});
  await assert.rejects(adapter.search({query:'test'}),error=>error.code==='browser_unavailable'&&!error.message.includes('private filesystem'));
});
test('browser adapter permits one active search and releases the context afterward',async()=>{
  let release;const pause=new Promise(done=>{release=done;});
  const browser=fakeBrowser({rows:[],noResults:true},{pause});
  const adapter=createBrowserSearch({launchBrowser:async()=>browser,minimumInterval:0});
  const first=adapter.search({query:'first'});
  await assert.rejects(adapter.search({query:'second'}),error=>error.code==='busy');
  release();await first;assert.equal(browser.closes,1);await adapter.close();
  await assert.rejects(adapter.search({query:'third'}),error=>error.code==='unavailable');
});
test('loopback server serves only assets and validates method, origin, request size and query',async()=>{
  const root=await mkdtemp(join(tmpdir(),'searchassist-http-'));let calls=0;
  await writeFile(join(root,'index.html'),'<h1>Search</h1>');await writeFile(join(root,'.env'),'SECRET=not-public');
  const app=await startLocalServer({root,port:0,provider:{async search(input){calls++;if(input.query==='blocked')throw new SearchError('blocked','Stopped at challenge.');return {status:'success',query:input.query,results:[]};}}});
  const request=(body,headers={})=>fetch(app.origin+'/api/search',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  try {
    assert.equal((await fetch(app.origin)).status,200);
    assert.equal((await fetch(app.origin+'/.env')).status,404);
    assert.equal((await fetch(app.origin+'/api/search')).status,405);
    assert.equal((await request({query:'test'},{Origin:'https://evil.example'})).status,403);
    assert.equal((await request({query:''})).status,400);
    assert.equal((await request({query:'x'.repeat(5000)})).status,413);
    assert.equal(calls,0);
    const valid=await request({query:'日本語'});assert.equal((await valid.json()).query,'日本語');
    const blocked=await request({query:'blocked'});assert.equal(blocked.status,502);assert.equal((await blocked.json()).error.code,'blocked');
    assert.equal(calls,2);
  }finally{await app.close();await rm(root,{recursive:true,force:true});}
});
