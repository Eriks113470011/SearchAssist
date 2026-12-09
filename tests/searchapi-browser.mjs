import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startLocalServer} from '../local/server.mjs';
import {createSearchApi} from '../local/searchapi.mjs';
import '../scripts/build-frontend.mjs';

// Labelled JSON fixtures: no credentials or paid external requests are used.
let calls=0,browser,app;
const secret='fixture-private-key';
try{
  const provider=createSearchApi({apiKey:secret,fetchImpl:async url=>{
    calls++;const query=url.searchParams.get('q');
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
  assert.equal(calls,3);assert.deepEqual(errors,[]);
  console.log('Verified SearchApi JSON fixtures through local HTTP and browser UI; no paid requests.');
}finally{await browser?.close();await app?.close();}
