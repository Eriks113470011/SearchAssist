import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import {startLocalServer} from '../local/server.mjs';
import {createSearchApi} from '../local/searchapi.mjs';
import '../scripts/build-frontend.mjs';

// Labelled JSON fixtures: no credentials or paid external requests are used.
let calls=0,browser,app,release;
const submitted=[];
const secret='fixture-private-key';
try{
  const provider=createSearchApi({apiKey:secret,fetchImpl:async (url,options)=>{
    calls++;const query=url.searchParams.get('q');submitted.push(query);
    if(['bullon','balloon','pink balloon'].includes(query))return Response.json({organic_results:[{title:'Balloon decorations',link:'https://example.org/balloon',snippet:'Balloon party ideas.'},{title:'Balloon supplies',link:'https://example.net/balloon',snippet:'Party decorations.'}]});
    if(['slow','cancel'].includes(query))await new Promise((done,reject)=>{release=done;options.signal.addEventListener('abort',()=>reject(new Error('cancelled')),{once:true});});
    if(query==='quota')return new Response('private upstream error',{status:429});
    return Response.json({organic_results:query==='empty'?[]:[{title:'Pokemon',link:'https://www.pokemon.com/',snippet:'The official Pokemon website.'}]});
  }});
  app=await startLocalServer({port:0,provider});
  browser=await chromium.launch({headless:true,chromiumSandbox:true,...(process.env.SEARCHASSIST_CHROMIUM_PATH?{executablePath:process.env.SEARCHASSIST_CHROMIUM_PATH}:{})});
  const page=await browser.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(app.origin);await page.locator('#query').fill('Pokemon');assert.equal(calls,0);
  await page.locator('.search-button').click();await page.getByText('Google via SearchApi',{exact:false}).waitFor();
  assert.equal(await page.locator('#results .result-title').getAttribute('href'),'https://www.pokemon.com/');
  assert.equal((await page.content()).includes(secret),false);
  await page.locator('#explanation-style').selectOption('off');assert.equal(calls,1);
  await page.locator('#query').fill('empty');await page.locator('.search-button').click();await page.waitForFunction(()=>document.querySelector('#results-heading').textContent.toLowerCase().includes('no results'));
  await page.locator('#query').fill('quota');await page.locator('.search-button').click();await page.getByText('Search limit reached',{exact:true}).waitFor();
  assert.equal(calls,3);
  await page.locator('#saved-searches summary').click();
  await page.locator('[data-history-open]').filter({hasText:'Pokemon'}).click();
  await page.getByText('Saved results — no new web search',{exact:true}).waitFor();assert.equal(calls,3);
  await page.locator('#refresh-results').click();await page.getByText('Results retrieved',{exact:true}).waitFor();assert.equal(calls,4);
  await page.locator('.search-button').click();await page.getByText('Saved results — no new web search',{exact:true}).waitFor();assert.equal(calls,4);
  await page.reload();await page.locator('#saved-searches summary').click();
  await page.locator('[data-history-open]').filter({hasText:'Pokemon'}).click();
  await page.getByText('Saved results — no new web search',{exact:true}).waitFor();assert.equal(calls,4);
  await page.locator('#query').fill('slow');await page.locator('.search-button').click();
  await page.locator('#search-progress:not([hidden])').waitFor();
  assert.equal(await page.locator('[role=progressbar]').getAttribute('aria-valuenow'),null);
  // Wait until the fixture request is pending before releasing the provider response.
  await page.waitForFunction(()=>document.querySelector('#search-form').getAttribute('aria-busy')==='true');
  const deadline=Date.now()+3000;while(!release&&Date.now()<deadline)await new Promise(done=>setTimeout(done,10));assert.equal(typeof release,'function');release();release=null;
  await page.locator('#search-progress').waitFor({state:'hidden'});
  await page.locator('#query').fill('cancel');await page.locator('.search-button').click();
  await page.locator('#search-progress:not([hidden])').waitFor();await page.locator('#cancel-search').click();
  await page.locator('#search-progress').waitFor({state:'hidden'});assert.equal(await page.locator('.search-button').isEnabled(),true);
  const savedPokemon=page.locator('.history-row').filter({hasText:'Pokemon'});
  await savedPokemon.locator('[data-history-delete]').click();await page.waitForFunction(()=>![...document.querySelectorAll('.history-open strong')].some(n=>n.textContent==='Pokemon'));
  page.once('dialog',dialog=>dialog.accept());await page.locator('#clear-history').click();
  await page.waitForFunction(()=>document.querySelectorAll('.history-row').length===0);
  await mkdir('test-results/search-history',{recursive:true});
  for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:1000});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    await page.screenshot({path:`test-results/search-history/history-${width}.png`,fullPage:true});
  }
  // Editable correction is derived from real pipeline fixtures, with no extra
  // request for offering, editing or restoring the cached original query.
  await page.locator('#query').fill('bullon');await page.locator('.search-button').click();
  await page.locator('#suggested-query').waitFor();assert.equal(await page.locator('#suggested-query').inputValue(),'balloon');
  assert.equal(await page.locator('#query').inputValue(),'bullon');
  const beforeApply=calls;
  await page.locator('#suggested-query').fill('pink balloon');assert.equal(calls,beforeApply);
  await page.locator('#apply-suggestion').click();await page.locator('#undo-query').waitFor();
  await page.locator('#search-progress').waitFor({state:'hidden'});
  assert.equal(await page.locator('#query').inputValue(),'pink balloon');assert.equal(submitted.at(-1),'pink balloon');assert.equal(calls,beforeApply+1);
  await page.locator('#undo-query').click();await page.locator('#suggested-query').waitFor();
  assert.equal(await page.locator('#query').inputValue(),'bullon');assert.equal(calls,beforeApply+1);
  assert.equal(await page.locator('#suggested-query').inputValue(),'balloon');
  await page.setViewportSize({width:390,height:1000});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await page.screenshot({path:'test-results/search-history/editable-correction.png',fullPage:true});
  assert.deepEqual(errors,[]);
  console.log('Verified SearchApi fixture pipeline, progress/cancel, saved history/reload/refresh/delete, and responsive layouts; no paid requests.');
}finally{await browser?.close();await app?.close();}
