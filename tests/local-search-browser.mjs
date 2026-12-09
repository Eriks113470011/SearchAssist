import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createBrowserSearch} from '../local/browser-search.mjs';
import {startLocalServer} from '../local/server.mjs';
import '../scripts/build-frontend.mjs';

// Provider HTML fixtures exercise the real parser and HTTP/browser pipeline.
// These are software checks, not live search quality measurements.
const esc=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function fixture(query) {
  if(query==='blocked')return '<form id="challenge-form">Unfortunately, bots use DuckDuckGo too.</form>';
  if(query==='empty')return '<div class="no-results">No results found</div>';
  if(query==='changed-layout')return '<h1>Unknown search layout</h1>';
  const rows=query==='calender'?[
    ['Calendar resources','https://example.org/calendar','A calendar for planning events.']
  ]:query==='waterproof parcel labels'?[
    ['Parcel labels','https://example.org/labels','Parcel labels remain readable and attached after soaking in water.']
  ]:[
    ['James Webb telescope','https://science.nasa.gov/mission/webb/','James Webb telescope images and science.'],
    ['Museum entry','https://example.org/museum','The museum is closed. No new bookings are available.'],
    ['<img src=x onerror="window.PWNED=1">','javascript:alert(1)','Unsafe links are excluded.']
  ];
  return `<input name="q" value="${esc(query)}">${rows.map(([title,url,snippet])=>`<div class="result"><div class="result__body"><h2><a class="result__a" href="${esc(url)}">${esc(title)}</a></h2><a class="result__snippet">${esc(snippet)}</a></div></div>`).join('')}<div class="result--ad"><div class="result__body"><a class="result__a" href="https://ads.example">Advertisement</a></div></div>`;
}
let browser,app,page;
const errors=[],queries=[];
try {
  browser=await chromium.launch({headless:true,chromiumSandbox:true,...(process.env.SEARCHASSIST_CHROMIUM_PATH?{executablePath:process.env.SEARCHASSIST_CHROMIUM_PATH}:{})});
  const provider=createBrowserSearch({minimumInterval:0,launchBrowser:async()=>({
    on:browser.on.bind(browser),close:()=>browser.close(),
    async newContext() {
      const context=await browser.newContext();
      await context.route('https://html.duckduckgo.com/**',async route=>{
        const query=new URL(route.request().url()).searchParams.get('q');queries.push(query);
        await route.fulfill({status:query==='forbidden'?403:query==='rate-limited'?429:200,contentType:'text/html',body:fixture(query)});
      });
      return context;
    }
  })});
  app=await startLocalServer({port:0,provider});
  page=await browser.newPage({viewport:{width:1440,height:1000}});
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(app.origin);
  assert.equal(queries.length,0);
  assert.equal(await page.locator('[data-mode],#view-study,#study-banner,a[href*="demo"]').count(),0);
  await page.locator('#query').fill('James Webb telescope');
  assert.equal(queries.length,0,'Typing must not send searches');
  await page.locator('#query').press('Enter');
  await page.locator('#results .result-card').first().waitFor();
  assert.equal(await page.locator('#results .result-card').count(),2);
  assert.equal(await page.locator('#results .result-title').first().getAttribute('href'),'https://science.nasa.gov/mission/webb/');
  assert.equal(await page.locator('#results img').count(),0);
  await page.locator('#explanation-style').selectOption('off');
  assert.equal(await page.locator('#results .explanation').count(),0);
  assert.equal(queries.length,1);
  await page.locator('#explanation-style').selectOption('demand');
  await page.locator('#results .explanation summary').first().click();
  await page.locator('[data-record]').first().click();
  await page.locator('#detail-dialog[open]').waitFor();
  assert.equal(await page.locator('#detail-dialog a').getAttribute('href'),'https://science.nasa.gov/mission/webb/');
  await page.keyboard.press('Escape');
  await page.locator('#query').fill('calender');
  await page.locator('#query').press('Enter');
  await page.locator('#suggested-query').waitFor();
  assert.equal(await page.locator('#query').inputValue(),'calender');
  await page.locator('#suggested-query').fill('calendar');
  await page.locator('#apply-suggestion').click();
  await page.locator('#undo-query').waitFor();
  await page.locator('#results .result-card').first().waitFor();
  assert.equal(await page.locator('#query').inputValue(),'calendar');
  await page.locator('#undo-query').click();
  await page.locator('#suggested-query').waitFor();
  assert.equal(await page.locator('#query').inputValue(),'calender');
  await page.locator('#freshness').selectOption('week');
  const before=queries.length;
  assert.equal(await page.locator('#results .result-card').count(),1);
  assert.equal(queries.length,before,'Changing a filter must wait for submit');
  for(const query of ['blocked','forbidden','rate-limited','empty','changed-layout']) {
    const previousCount=await page.locator('#results .result-card').count();
    await page.locator('#query').fill(query);await page.locator('#query').press('Enter');
    await page.waitForFunction(()=>document.querySelector('#results').getAttribute('aria-busy')==='false');
    assert.equal(await page.locator('#results .result-card').count(),query==='empty'?0:previousCount);
    if(query==='empty')assert.equal(await page.locator('#results-heading').textContent(),'No results found');
    else {
      assert.equal(await page.locator('#search-feedback[role=alert]').isVisible(),true);
      const headings={blocked:'DuckDuckGo requires verification',forbidden:'DuckDuckGo refused this request','rate-limited':'Search limit reached'};
      if(headings[query])assert.equal(await page.locator('#search-feedback h3').textContent(),headings[query]);
    }
  }
  await page.locator('#query').fill('waterproof parcel labels');await page.locator('#query').press('Enter');
  await page.locator('.snippet-checks').waitFor();
  assert.match(await page.locator('.snippet-checks').textContent(),/The description supports waterproof/);
  await mkdir('test-results/local-search',{recursive:true});
  for(const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:1000});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`Page overflow at ${width}px`);
    await page.screenshot({path:`test-results/local-search/web-${width}.png`,fullPage:true});
  }
  await page.goto(`${app.origin}/demo/?simulation=1#study`);
  await page.locator('#participant-code').waitFor();
  await page.goto(`${app.origin}/?simulation=1#workspace`);
  assert.equal(await page.locator('#search-form').isVisible(),true);
  assert.equal(await page.locator('#simulation-notice,#study-banner,[data-mode]').count(),0);
  assert.deepEqual(errors,[]);
  console.log('Local web QA passed: real Chromium parser/HTTP/UI pipeline with labelled provider fixtures, safe links/ad exclusion, no requests on typing, corrections/Undo, requirements/paraphrases, failure states, four widths, and separate research demo. Live network quality is not asserted.');
} catch(error) {
  await mkdir('test-results/local-search',{recursive:true});
  await page?.screenshot({path:'test-results/local-search/failure.png',fullPage:true}).catch(()=>{});
  throw error;
} finally {await app?.close();await browser?.close();}
