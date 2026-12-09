import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createSearchApi} from '../local/searchapi.mjs';
import {startLocalServer} from '../local/server.mjs';
import '../scripts/build-frontend.mjs';
let app,browser,page,calls=0,release;
try{
  const provider=createSearchApi({apiKey:'fixture-only',fetchImpl:async(url,options)=>{
    calls++;const q=url.searchParams.get('q');
    if(q==='slow')await new Promise((done,reject)=>{release=done;options.signal.addEventListener('abort',()=>reject(new Error('cancelled')),{once:true});});
    return Response.json({organic_results:[{title:`Result for ${q}`,link:'https://example.org/'+encodeURIComponent(q),snippet:'A useful public result.'}]});
  }});
  app=await startLocalServer({port:0,provider});
  browser=await chromium.launch({headless:true,chromiumSandbox:true,...(process.env.SEARCHASSIST_CHROMIUM_PATH?{executablePath:process.env.SEARCHASSIST_CHROMIUM_PATH}:{})});
  page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(app.origin);
  const initialHeight=await page.locator('.page-heading').evaluate(n=>n.getBoundingClientRect().height);
  await page.keyboard.press('Tab');assert.equal(await page.getByRole('link',{name:'Skip to content'}).evaluate(n=>n===document.activeElement),true);
  assert.notEqual(await page.getByRole('link',{name:'Skip to content'}).evaluate(n=>getComputedStyle(n).outlineStyle),'none');
  await page.locator('#query').focus();await page.keyboard.press('Enter');assert.equal(calls,0);
  await page.locator('#explanation-style').selectOption('off');
  await page.reload();assert.equal(await page.locator('#explanation-style').inputValue(),'off');assert.equal(calls,0);
  await page.locator('#query').fill('first');await page.locator('#query').press('Enter');await page.getByRole('link',{name:'Result for first'}).waitFor();
  const firstHash=new URL(page.url()).hash;assert.match(firstHash,/^#saved-\d+$/);
  assert.ok(await page.locator('.page-heading').evaluate(n=>n.getBoundingClientRect().height)<initialHeight);
  await page.locator('#freshness').selectOption('week');await page.locator('#query').fill('second');await page.locator('#query').press('Enter');await page.getByRole('link',{name:'Result for second'}).waitFor();
  assert.equal(calls,2);const secondHash=new URL(page.url()).hash;
  await page.goBack();await page.getByRole('link',{name:'Result for first'}).waitFor();assert.equal(await page.locator('#freshness').inputValue(),'any');assert.equal(calls,2);
  await page.goForward();await page.getByRole('link',{name:'Result for second'}).waitFor();assert.equal(await page.locator('#freshness').inputValue(),'week');assert.equal(calls,2);
  await page.reload();await page.getByRole('link',{name:'Result for second'}).waitFor();assert.equal(calls,2);assert.equal(await page.locator('#explanation-style').inputValue(),'off');
  const stored=await page.evaluate(()=>({keys:Object.keys(localStorage),state:history.state}));assert.deepEqual(stored.keys,['searchassist.matchReasons']);assert.equal(JSON.stringify(stored.state).includes('second'),false);
  await page.locator('.inspect-result').click();await page.locator('#detail-dialog[open]').waitFor();await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.activeElement?.matches('.inspect-result'));
  await page.locator('#open-help').click();await page.locator('#help-dialog[open]').waitFor();
  await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.querySelector('#help-dialog').contains(document.activeElement)),true);await page.keyboard.press('Escape');await page.waitForFunction(()=>document.activeElement?.id==='open-help');
  // A deleted entry must not become a paid search when reached through Back.
  await page.request.delete(app.origin+'/api/history/'+firstHash.slice(7),{headers:{'Content-Type':'application/json'}});
  await page.goBack();await page.getByRole('heading',{name:'Saved search is no longer available'}).waitFor();assert.equal(calls,2);
  await page.goForward();await page.getByRole('link',{name:'Result for second'}).waitFor();assert.equal(calls,2);
  await page.emulateMedia({reducedMotion:'reduce'});await page.locator('#query').fill('slow');await page.locator('#query').press('Enter');await page.locator('#search-progress:not([hidden])').waitFor();
  assert.equal(await page.locator('.progress-track span').evaluate(n=>getComputedStyle(n).animationName),'none');
  assert.equal(await page.locator('#status').getAttribute('aria-live'),'polite');assert.equal(await page.locator('#results').getAttribute('aria-busy'),'true');
  const pendingDeadline=Date.now()+3000;while(calls<3&&Date.now()<pendingDeadline)await new Promise(done=>setTimeout(done,10));assert.equal(calls,3);
  await page.keyboard.press('Escape');await page.locator('#search-progress').waitFor({state:'hidden'});
  await page.goBack();await page.getByRole('heading',{name:'Saved search is no longer available'}).waitFor();await page.goBack();
  await page.waitForFunction(()=>!document.body.classList.contains('has-results'));assert.equal(await page.locator('#query').inputValue(),'');
  assert.equal(calls,3);
  await page.goto(app.origin+secondHash);await page.getByRole('link',{name:'Result for second'}).waitFor();assert.equal(calls,3);
  // CSS zoom exercises 200% enlargement; a 640px viewport also models desktop
  // browser zoom reducing a 1280px layout viewport. This is not a WCAG audit.
  await mkdir('test-results/navigation',{recursive:true});
  for(const {width,zoom} of [{width:320,zoom:1},{width:640,zoom:1},{width:1280,zoom:2}]){
    await page.setViewportSize({width,height:1000});
    await page.evaluate(value=>document.body.style.zoom=String(value),zoom);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`200% overflow ${width}`);
    await page.locator('#open-help').click();await page.locator('#help-dialog[open]').waitFor();
    assert.equal(await page.locator('#help-dialog').evaluate(n=>n.scrollWidth>n.clientWidth+1),false);
    await page.screenshot({path:`test-results/navigation/zoom-${width}.png`,fullPage:true});await page.keyboard.press('Escape');
    await page.evaluate(()=>document.body.style.zoom='');
  }
  // Browser storage restrictions must not prevent changing the setting.
  await page.evaluate(()=>Storage.prototype.setItem=()=>{throw new DOMException('Blocked','SecurityError');});
  await page.locator('#explanation-style').selectOption('demand');assert.equal(await page.locator('#explanation-style').inputValue(),'demand');assert.deepEqual(errors,[]);
  console.log('Verified saved-search Back/Forward/reload/deleted entries without paid requests, preference persistence, compact heading, keyboard/focus, reduced motion, live status, and 200% enlargement checks.');
}catch(error){await mkdir('test-results/navigation',{recursive:true});await page?.screenshot({path:'test-results/navigation/failure.png',fullPage:true}).catch(()=>{});throw error;}
finally{await browser?.close();await app?.close();}
