import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createSearchApi} from '../local/searchapi.mjs';
import {startLocalServer} from '../local/server.mjs';
import '../scripts/build-frontend.mjs';

// Deterministic task walkthroughs, not human-usability or live-web measurements.
let app,browser,page,calls=0,failRefresh=false,retryFails=true;
try{
  const provider=createSearchApi({apiKey:'fixture-only',fetchImpl:async url=>{
    calls++;const query=url.searchParams.get('q'),period=url.searchParams.get('time_period');
    if(failRefresh)return new Response('',{status:500});
    if(query==='retry me'&&retryFails){retryFails=false;return new Response('',{status:500});}
    if(query==='limit')return new Response('',{status:429});
    if(query==='setup')return new Response('',{status:401});
    return Response.json({organic_results:query==='nothing'&&period?[ ]:[{title:`Result for ${query}`,link:'https://example.org/'+encodeURIComponent(query),snippet:'The museum is closed. No new bookings are available.'}]});
  }});
  app=await startLocalServer({port:0,provider});
  browser=await chromium.launch({headless:true,chromiumSandbox:true,...(process.env.SEARCHASSIST_CHROMIUM_PATH?{executablePath:process.env.SEARCHASSIST_CHROMIUM_PATH}:{})});
  page=await browser.newPage({viewport:{width:1440,height:1000}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(app.origin);
  await page.locator('#open-help').click();await page.locator('#help-dialog[open]').waitFor();
  await page.locator('#help-filter').fill('corrections');
  assert.equal(await page.locator('#help-dialog article:not([hidden])').count(),1);
  await page.locator('#help-filter').fill('zzzz-no-match');await page.locator('#help-empty').waitFor();
  await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#help-dialog').open&&document.activeElement===document.querySelector('#open-help'));assert.equal(await page.locator('#open-help').evaluate(n=>n===document.activeElement),true);assert.equal(calls,0);
  await page.locator('#query').fill('open museum');await page.locator('#query').press('Enter');
  await page.getByRole('link',{name:'Result for open museum'}).waitFor();assert.equal(calls,1);
  assert.equal(await page.locator('.inspect-result').textContent(),'Why this result?');
  await page.locator('.inspect-result').click();await page.locator('#detail-dialog[open]').waitFor();
  assert.match(await page.locator('#detail-content').textContent(),/short description/);await page.keyboard.press('Escape');
  await page.locator('#query').fill('edited query');await page.locator('#freshness').selectOption('week');
  assert.equal(await page.getByRole('link',{name:'Result for open museum'}).isVisible(),true);assert.equal(calls,1);
  await page.locator('.draft-notice').waitFor();await page.locator('#restore-displayed').click();
  assert.equal(await page.locator('#query').inputValue(),'open museum');assert.equal(await page.locator('#freshness').inputValue(),'any');
  failRefresh=true;await page.locator('#refresh-results').click();await page.locator('#search-feedback:not([hidden])').waitFor();
  assert.equal(await page.getByRole('link',{name:'Result for open museum'}).isVisible(),true);assert.match(await page.locator('#search-feedback').textContent(),/previous results are shown below/);
  failRefresh=false;await page.locator('#retry-search').click();await page.locator('#search-feedback').waitFor({state:'hidden'});assert.equal(calls,3);
  await page.locator('#query').fill('retry me');await page.locator('#query').press('Enter');await page.locator('#retry-search').waitFor();
  assert.equal(await page.getByRole('link',{name:'Result for open museum'}).isVisible(),true);
  await page.locator('#retry-search').click();await page.getByRole('link',{name:'Result for retry me'}).waitFor();assert.equal(calls,5);
  await page.locator('#saved-searches summary').click();
  const row=page.locator('.history-row').filter({hasText:'retry me'});
  await row.locator('[data-history-delete]').click();await page.locator('#undo-delete').waitFor();
  await page.waitForFunction(()=>![...document.querySelectorAll('.history-open strong')].some(n=>n.textContent==='retry me'));
  assert.equal(await page.getByRole('link',{name:'Result for retry me'}).isVisible(),true);
  await page.locator('#undo-delete').click();await row.locator('[data-history-open]').waitFor();assert.equal(calls,5);
  await page.locator('#query').fill('limit');await page.locator('#query').press('Enter');await page.getByRole('heading',{name:'Search limit reached'}).waitFor();
  assert.equal(await page.locator('#retry-search').count(),0);await page.locator('#open-saved-results').click();assert.equal(await page.locator('#saved-searches').evaluate(n=>n.open),true);
  await page.locator('[data-help="limits"]').click();await page.locator('#help-dialog[open]').waitFor();assert.equal(await page.locator('#help-filter').inputValue(),'limits');await page.keyboard.press('Escape');
  await page.locator('#query').fill('setup');await page.locator('#query').press('Enter');await page.getByRole('heading',{name:'Web search needs setup'}).waitFor();
  await page.locator('[data-help="setup"]').click();await page.locator('#help-dialog[open]').waitFor();await page.keyboard.press('Escape');
  await page.locator('#query').fill('nothing');await page.locator('#freshness').selectOption('week');await page.locator('#query').press('Enter');await page.locator('#search-any-time').waitFor();
  const before=calls;await page.locator('#search-any-time').click();await page.getByRole('link',{name:'Result for nothing'}).waitFor();assert.equal(calls,before+1);assert.equal(await page.locator('#freshness').inputValue(),'any');
  await mkdir('test-results/heuristics',{recursive:true});
  for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`Page overflow ${width}`);
    await page.locator('#open-help').click();await page.locator('#help-dialog[open]').waitFor();
    assert.equal(await page.locator('#help-dialog').evaluate(n=>n.scrollWidth>n.clientWidth+1),false,`Help overflow ${width}`);
    await page.screenshot({path:`test-results/heuristics/help-${width}.png`,fullPage:true});await page.keyboard.press('Escape');
  }
  assert.deepEqual(errors,[]);
  console.log('Verified five usability improvements: searchable Help, retained results, failed-refresh recovery, deletion Undo, plain consistent labels, contextual retry/history/setup/time-filter actions and four widths. No paid searches.');
}catch(error){await mkdir('test-results/heuristics',{recursive:true});await page?.screenshot({path:'test-results/heuristics/failure.png',fullPage:true}).catch(()=>{});throw error;}
finally{await browser?.close();await app?.close();}
