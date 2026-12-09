import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createSearchApi} from '../local/searchapi.mjs';
import {startLocalServer} from '../local/server.mjs';
import '../scripts/build-frontend.mjs';
let app,browser,page,calls=0;
try{
  const provider=createSearchApi({apiKey:'fixture-only',fetchImpl:async(url,options)=>{
    calls++;const q=url.searchParams.get('q');
    if(q==='slow')await new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('cancelled')),{once:true}));
    return Response.json({organic_results:[{title:q==='calender'?'Calendar resources':`Result for ${q}`,link:'https://example.org/'+encodeURIComponent(q),snippet:q==='calender'?'A calendar for planning events.':'A useful public resource.'}]});
  }});
  app=await startLocalServer({port:0,provider});
  browser=await chromium.launch({headless:true,chromiumSandbox:true,...(process.env.SEARCHASSIST_CHROMIUM_PATH?{executablePath:process.env.SEARCHASSIST_CHROMIUM_PATH}:{})});
  page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const query of ['learn Python','calender'])await page.request.post(app.origin+'/api/search',{data:{query}});
  await page.goto(app.origin);await page.locator('#saved-searches summary').click();await page.waitForFunction(()=>document.querySelectorAll('.history-row').length===2);
  const focused=async selector=>assert.equal(await page.locator(selector).evaluate(n=>n===document.activeElement),true,`Expected focus on ${selector}; active: ${await page.evaluate(()=>document.activeElement?.outerHTML.slice(0,300))}`);
  // Reproduce the reported empty history-field → Clear all interaction.
  await page.locator('#history-filter').focus();await page.keyboard.press('ArrowRight');await focused('#clear-history');
  await page.keyboard.press('ArrowLeft');await focused('#history-filter');assert.equal(calls,2);
  await page.locator('#history-filter').fill('learn');await page.locator('#history-filter').evaluate(n=>n.setSelectionRange(1,1));
  await page.keyboard.press('ArrowRight');await focused('#history-filter');assert.equal(await page.locator('#history-filter').evaluate(n=>n.selectionStart),2);
  await page.keyboard.press('Shift+ArrowRight');await focused('#history-filter');assert.notEqual(await page.locator('#history-filter').evaluate(n=>n.selectionStart===n.selectionEnd),true);
  await page.locator('#history-filter').evaluate(n=>n.setSelectionRange(0,0));await page.keyboard.press('ArrowLeft');await focused('#saved-searches summary');
  const resetResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/history'&&new URL(r.url()).searchParams.get('q')==='');
  await page.locator('#history-filter').fill('');await resetResponse;await page.waitForFunction(()=>document.querySelectorAll('.history-row').length===2);
  await page.locator('#freshness').focus();await page.keyboard.press('ArrowDown');await focused('#freshness');assert.equal(await page.locator('#freshness').inputValue(),'day');
  await page.keyboard.press('ArrowRight');await focused('#explanation-style');await page.keyboard.press('ArrowLeft');await focused('#freshness');
  // All currently visible enabled buttons must be reachable using arrows alone.
  async function verifyAllButtons(){
    const wanted=await page.evaluate(()=>[...document.querySelectorAll('button')].filter(n=>!n.disabled&&n.getClientRects().length&&!n.closest('[hidden]')).map((n,i)=>{n.dataset.arrowTestId=String(i);return String(i);}));
    const visited=new Set();await page.locator('.brand').focus();
    for(let i=0;i<120&&visited.size<wanted.length;i++){
      await page.evaluate(()=>{const n=document.activeElement;if(n?.matches('input[type=search],input[type=text]'))n.setSelectionRange(n.value.length,n.value.length);});
      await page.keyboard.press('ArrowRight');const id=await page.evaluate(()=>document.activeElement?.dataset.arrowTestId);if(id!==undefined)visited.add(id);
    }
    assert.deepEqual([...visited].sort(),wanted.sort());
  }
  await verifyAllButtons();assert.equal(calls,2,'Arrows must never activate actions');
  await page.locator('#query').fill('calender');await page.locator('#freshness').selectOption('any');await page.locator('#query').press('Enter');await page.locator('#suggested-query').waitFor();
  await page.locator('#suggested-query').focus();await page.locator('#suggested-query').evaluate(n=>n.setSelectionRange(n.value.length,n.value.length));await page.keyboard.press('ArrowRight');await focused('#apply-suggestion');
  await page.keyboard.press('Enter');await page.getByRole('link',{name:'Result for calendar'}).waitFor();await page.locator('#undo-query').waitFor();await page.waitForFunction(()=>document.querySelectorAll('.history-row').length===3);
  const before=calls;await verifyAllButtons();assert.equal(calls,before);
  await page.locator('.inspect-result').focus();await page.keyboard.press('Space');await page.locator('#detail-dialog[open]').waitFor();
  await page.locator('#detail-dialog .dialog-close').focus();await page.keyboard.press('ArrowLeft');await focused('#detail-dialog a');await page.keyboard.press('ArrowRight');await focused('#detail-dialog .dialog-close');await page.keyboard.press('Enter');
  await page.waitForFunction(()=>document.activeElement?.matches('.inspect-result'));
  await page.locator('#open-help').focus();await page.keyboard.press('Enter');await page.locator('#help-filter').focus();await page.keyboard.press('ArrowRight');await focused('#help-dialog .dialog-close');await page.keyboard.press('ArrowUp');await focused('#help-filter');await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#help-dialog').open&&document.activeElement?.id==='open-help');
  await page.locator('#query').fill('slow');await page.locator('#query').press('Enter');await page.locator('#cancel-search').waitFor();
  await page.locator('#explanation-style').focus();await page.keyboard.press('ArrowRight');await focused('#cancel-search');await page.keyboard.press('Enter');await page.locator('#search-progress').waitFor({state:'hidden'});
  await page.setViewportSize({width:390,height:1000});await verifyAllButtons();
  assert.deepEqual(errors,[]);console.log('Verified arrow reachability across all visible buttons, caret/selection preservation, native dropdown choices, dynamic correction/Undo/Cancel actions, dialog boundaries, Enter/Space and mobile layout. Fixture searches only.');
}catch(error){await mkdir('test-results/arrows',{recursive:true});await page?.screenshot({path:'test-results/arrows/failure.png',fullPage:true}).catch(()=>{});throw error;}
finally{await browser?.close();await app?.close();}
