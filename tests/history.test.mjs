import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHistory} from '../local/history.mjs';
import {startLocalServer} from '../local/server.mjs';
import {SearchError} from '../local/search-error.mjs';
const result=query=>({status:'success',provider:'Fixture',mode:'live-api',query,fetchedAt:'2026-12-09T12:00:00.000Z',results:[{id:'web-1',title:'Public result',url:'https://example.org/',snippet:'Public snippet'}],privateMetadata:'must-not-be-saved'});
test('SQLite persists snapshots across restart, separates filters, and safely deletes records',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'searchassist-history-'));const path=join(dir,'history.sqlite');let history=createHistory(path);
  try{
    const input={query:"日本語 ' OR 1=1; --",freshness:'any'};
    const saved=history.save(input,result(input.query));assert.equal(saved.fromHistory,true);assert.equal(saved.results.length,1);assert.equal(JSON.stringify(saved).includes('must-not-be-saved'),false);
    history.save({...input,freshness:'week'},result(input.query));assert.equal(history.list().length,2);
    const id=saved.savedSearchId;history.close();history=createHistory(path);
    assert.equal(history.get(id).query,input.query);assert.equal(history.find(input.query,'day'),null);
    assert.equal(history.list('日本語').length,2);assert.equal(history.list('not found').length,0);
    history.save(input,{...result(input.query),results:[]});assert.equal(history.list().length,2);assert.equal(history.get(id).results.length,0);
    assert.equal(history.delete(id),true);assert.equal(history.get(id),null);history.clear();assert.equal(history.list().length,0);
  }finally{history.close();await rm(dir,{recursive:true,force:true});}
});
test('HTTP saved history avoids paid queries, refreshes explicitly, and retains snapshots on failure',async()=>{
  const root=await mkdtemp(join(tmpdir(),'searchassist-history-http-'));await writeFile(join(root,'index.html'),'<h1>Search</h1>');
  let calls=0,fail=false;
  const app=await startLocalServer({root,port:0,provider:{async search(input){calls++;if(fail)throw new SearchError('quota','Quota reached',429);return result(input.query);}}});
  const search=(query,options={})=>fetch(app.origin+'/api/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,...options})});
  const get=path=>fetch(app.origin+path);
  const remove=(path,headers={})=>fetch(app.origin+path,{method:'DELETE',headers:{'Content-Type':'application/json',...headers}});
  try{
    const live=await (await search('one')).json();assert.equal(live.fromHistory,false);assert.equal(calls,1);
    const saved=await (await search('one')).json();assert.equal(saved.fromHistory,true);assert.equal(calls,1);
    const list=await (await get('/api/history?q=one')).json();assert.equal(list.searches[0].resultCount,1);
    const reopened=await (await get(`/api/history/${live.savedSearchId}`)).json();assert.equal(reopened.fromHistory,true);assert.equal(calls,1);
    assert.equal((await search('one',{refresh:true})).status,200);assert.equal(calls,2);
    assert.equal((await search('one',{freshness:'week'})).status,200);assert.equal(calls,3);
    fail=true;assert.equal((await search('one',{refresh:true})).status,429);assert.equal(calls,4);
    assert.equal((await (await search('one')).json()).fromHistory,true);assert.equal(calls,4);
    assert.equal((await search('never saved')).status,429);assert.equal((await (await get('/api/history')).json()).searches.length,2);
    assert.equal((await remove('/api/history',{Origin:'https://evil.example'})).status,403);
    assert.equal((await get('/api/history/not-an-id')).status,404);
    assert.equal((await search('one',{refresh:'yes'})).status,400);
    assert.equal((await get('/data/search-history.sqlite')).status,404);
    assert.equal((await remove(`/api/history/${live.savedSearchId}`)).status,200);
    assert.equal((await get(`/api/history/${live.savedSearchId}`)).status,404);
    await remove('/api/history');assert.equal((await (await get('/api/history')).json()).searches.length,0);
  }finally{await app.close();await rm(root,{recursive:true,force:true});}
});

test('deletion Undo restores once, expires, respects Clear all, and never overwrites a newer snapshot',()=>{
  let clock=1000;const history=createHistory(':memory:',{now:()=>clock,undoTtlMs:300000});
  const input={query:'one',freshness:'any'};
  try{
    const first=history.save(input,result('one'));
    const deleted=history.deleteWithUndo(first.savedSearchId);assert.equal(history.find('one','any'),null);
    const restored=history.undoDelete(deleted.undoToken);assert.equal(restored.restored,true);assert.equal(restored.search.savedSearchId,first.savedSearchId);assert.equal(history.undoDelete(deleted.undoToken),null);
    const conflict=history.deleteWithUndo(first.savedSearchId);
    history.save(input,{...result('one'),results:[{title:'Newer result',url:'https://example.org/new'}]});
    const kept=history.undoDelete(conflict.undoToken);assert.equal(kept.restored,false);assert.equal(kept.search.results[0].title,'Newer result');
    const expired=history.deleteWithUndo(kept.search.savedSearchId);clock+=300001;assert.equal(history.undoDelete(expired.undoToken),null);
    const second=history.save(input,result('one'));const cleared=history.deleteWithUndo(second.savedSearchId);history.clear();assert.equal(history.undoDelete(cleared.undoToken),null);
  }finally{history.close();}
});
test('Undo endpoint accepts only server-issued tokens from local JSON requests',async()=>{
  const root=await mkdtemp(join(tmpdir(),'searchassist-undo-'));await writeFile(join(root,'index.html'),'<h1>Search</h1>');
  const app=await startLocalServer({root,port:0,provider:{async search(input){return result(input.query);}}});
  const request=(path,body,headers={})=>fetch(app.origin+path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  try{
    const saved=await (await request('/api/search',{query:'undo me'})).json();
    const deleted=await (await fetch(app.origin+`/api/history/${saved.savedSearchId}`,{method:'DELETE',headers:{'Content-Type':'application/json'}})).json();
    assert.equal((await request('/api/history/undo',{token:deleted.undoToken},{Origin:'https://evil.example'})).status,403);
    assert.equal((await request('/api/history/undo',{payload:{query:'injected'}})).status,400);
    assert.equal((await request('/api/history/undo',{token:'x'.repeat(300)})).status,413);
    const restored=await (await request('/api/history/undo',{token:deleted.undoToken})).json();assert.equal(restored.restored,true);assert.equal(restored.search.query,'undo me');
    assert.equal((await request('/api/history/undo',{token:deleted.undoToken})).status,404);
  }finally{await app.close();await rm(root,{recursive:true,force:true});}
});
