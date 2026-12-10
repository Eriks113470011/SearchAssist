import test from 'node:test';
import assert from 'node:assert/strict';
import {suggestLiveCorrection} from '../local/corrections.mjs';
import {createSearchApi} from '../local/searchapi.mjs';
import {createHistory} from '../local/history.mjs';
const rows=[{title:'Balloon decorations',link:'https://example.org/a',snippet:'Balloon ideas for parties.'},{title:'Balloon supplies',link:'https://example.net/b',snippet:'Browse party supplies.'}];
test('live spelling hints require repeated unambiguous evidence and preserve query formatting',()=>{
  assert.equal(suggestLiveCorrection('bullon',rows),'balloon');
  assert.equal(suggestLiveCorrection('Bullon  party',rows),'Balloon  party');
  assert.equal(suggestLiveCorrection('BULLON',rows),'BALLOON');
  assert.equal(suggestLiveCorrection('balloon',rows),null);
  assert.equal(suggestLiveCorrection('bullon',[rows[0]]),null);
  assert.equal(suggestLiveCorrection('bullon',[...rows,{title:'Bullon is a name'}]),null);
  assert.equal(suggestLiveCorrection('cot',[{title:'coat coast'},{title:'coat coast'}]),null);
  assert.equal(suggestLiveCorrection('cotton',[{title:'cotten cotten'},{title:'cotten cotten'},{title:'cotton'}]),null);
  for(const query of ['"bullon"','bullon site:example.org','bullon2026','日本語','bullon -red','https://bullon.com',null,'x'.repeat(601)])assert.equal(suggestLiveCorrection(query,rows),null);
  assert.equal(suggestLiveCorrection('tezt',[{title:'test text'},{title:'test text'}]),null);
});
test('SearchApi offers editable two-edit hint without replacing queries, rank or requesting again',async()=>{
  let calls=0;
  const provider=createSearchApi({apiKey:'fixture',fetchImpl:async url=>{
    calls++;assert.equal(url.searchParams.get('q'),'bullon');assert.equal(url.searchParams.get('nfpr'),'1');
    return Response.json({organic_results:rows});
  }});
  const result=await provider.search({query:'bullon'});
  assert.equal(result.suggestion,'balloon');assert.equal(result.query,'bullon');assert.equal(result.displayedQuery,'bullon');assert.equal(calls,1);
  assert.deepEqual(result.results.map(r=>r.title),rows.map(r=>r.title));await provider.close();
});
test('older saved live results derive corrections without changing the stored query or requiring an API',()=>{
  const history=createHistory();
  try{
    const stored=history.save({query:'bullon',freshness:'any'},{status:'success',mode:'live-api',query:'bullon',results:rows,suggestion:null});
    assert.equal(stored.suggestion,'balloon');assert.equal(history.get(stored.savedSearchId).suggestion,'balloon');assert.equal(history.find('bullon','any').query,'bullon');
  }finally{history.close();}
});
