import test from 'node:test';
import assert from 'node:assert/strict';
import {createSearchApi,publicSearchURL} from '../local/searchapi.mjs';
const secret='fixture-secret-never-public';
const organic=[{title:'Pokemon',link:'https://www.pokemon.com/',snippet:'The official Pokemon website.'}];
const response=body=>new Response(JSON.stringify(body),{headers:{'Content-Type':'application/json'}});
test('SearchApi sends unchanged queries and time filters with a server-only header',async()=>{
  let calls=0;
  const provider=createSearchApi({apiKey:secret,fetchImpl:async(url,options)=>{
    calls++;assert.equal(url.origin,'https://www.searchapi.io');assert.equal(url.searchParams.get('q'),'Pokémon site:pokemon.com');assert.equal(url.searchParams.get('nfpr'),'1');assert.equal(url.searchParams.get('time_period'),'last_week');assert.equal(url.searchParams.has('api_key'),false);assert.equal(options.headers.Authorization,`Bearer ${secret}`);assert.equal(options.redirect,'error');
    return response({organic_results:organic,search_metadata:{status:'Success',private:secret}});
  }});
  const result=await provider.search({query:'Pokémon site:pokemon.com',freshness:'week'});
  assert.equal(result.provider,'Google via SearchApi');assert.equal(result.results[0].url,organic[0].link);assert.equal(result.status,'success');assert.equal(calls,1);assert.equal(JSON.stringify(result).includes(secret),false);assert.equal(new URL(result.sourceUrl).hostname,'www.google.com');await provider.close();
});
test('SearchApi preserves provider order, discards unsafe links and uses explicit empty results',async()=>{
  const provider=createSearchApi({apiKey:secret,fetchImpl:async()=>response({organic_results:[...organic,{title:'bad',link:'javascript:alert(1)'},...organic,{title:'Second',link:'https://example.org/'}]})});
  const result=await provider.search({query:'Pokemon'});assert.deepEqual(result.results.map(r=>r.title),['Pokemon','Second']);
  const empty=createSearchApi({apiKey:secret,fetchImpl:async()=>response({organic_results:[]})});assert.equal((await empty.search({query:'none'})).status,'no-results');
  assert.match(publicSearchURL('a&b','day'),/q=a%26b/);
});
test('SearchApi failures never echo upstream secrets and never retry',async()=>{
  for(const [status,code] of [[401,'credentials'],[403,'credentials'],[429,'rate_limited'],[500,'provider_error']]){
    let calls=0;const provider=createSearchApi({apiKey:secret,fetchImpl:async()=>{calls++;return new Response(secret,{status});}});
    await assert.rejects(provider.search({query:'test'}),e=>e.code===code&&!e.message.includes(secret));assert.equal(calls,1);
  }
  for(const body of [{error:secret},{},null,{organic_results:[{title:'bad',link:'javascript:alert(1)'}]},{organic_results:[{title:'missing URL'}]},{organic_results:[null]}]){
    const provider=createSearchApi({apiKey:secret,fetchImpl:async()=>response(body)});await assert.rejects(provider.search({query:'test'}),e=>e.code==='invalid_response'&&!e.message.includes(secret));
  }
  const provider=createSearchApi({apiKey:'',fetchImpl:()=>assert.fail('must not call upstream')});await assert.rejects(provider.search({query:'test'}),e=>e.code==='not_configured');
});
test('SearchApi limits concurrent searches, handles cancellation and releases its gate',async()=>{
  let release;const provider=createSearchApi({apiKey:secret,fetchImpl:()=>new Promise(done=>release=()=>done(response({organic_results:organic})))});
  const first=provider.search({query:'first'});await assert.rejects(provider.search({query:'second'}),e=>e.code==='busy');release();await first;await provider.close();await assert.rejects(provider.search({query:'third'}),e=>e.code==='unavailable');
  for(const cancelled of [false,true]){
    const controller=new AbortController();
    const adapter=createSearchApi({apiKey:secret,timeout:10,fetchImpl:async(_,options)=>new Promise((done,reject)=>{options.signal.addEventListener('abort',()=>reject(new Error(secret)),{once:true});})});
    const pending=adapter.search({query:'test'},{signal:controller.signal});if(cancelled)controller.abort();
    const keepAlive=setTimeout(()=>{},50);
    try{await assert.rejects(pending,e=>e.code===(cancelled?'cancelled':'timeout')&&!e.message.includes(secret));}finally{clearTimeout(keepAlive);}
  }
});
