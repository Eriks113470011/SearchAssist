import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile, mkdir} from 'node:fs/promises';
import {resolve, extname, sep} from 'node:path';
import {chromium} from 'playwright';
import {records} from '../dist/data.mjs';
import {search} from '../dist/engine.mjs';
import '../scripts/build-frontend.mjs';

const root = resolve('build');
const server = createServer(async (request, response) => {
  try {
    let pathname = new URL(request.url, 'http://localhost').pathname;
    if (pathname.endsWith('/')) pathname += 'index.html';
    const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + sep)) return response.writeHead(403).end();
    const content = await readFile(file);
    response.writeHead(200, {'Content-Type': {'.html':'text/html', '.mjs':'text/javascript', '.css':'text/css'}[extname(file)] ?? 'application/octet-stream'}).end(content);
  } catch {response.writeHead(404).end();}
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const url = `http://127.0.0.1:${server.address().port}`;
let browser;
let page;
const errors = [];
try {
  browser = await chromium.launch({headless: true, ...(process.env.SEARCHASSIST_CHROMIUM_PATH ? {executablePath:process.env.SEARCHASSIST_CHROMIUM_PATH} : {})});
  page = await browser.newPage({viewport:{width:1440,height:1000}});
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {if (response.status() >= 400 && response.url().startsWith(url)) errors.push(`${response.status()} ${response.url()}`);});
  await page.goto(`${url}/demo/`);
  await page.locator('#category-shortcuts button').last().waitFor();
  // Ranking and candidate membership must stay identical to the shared engine.
  for (const mode of ['exact','fuzzy','assist']) {
    await page.locator(`[data-mode="${mode}"]`).click();
    for (const query of ['calender','NYC','laptop','reset pass','not-a-directory-term-zzzz']) {
      await page.locator('#query').fill(query);
      const expected = search(records, query, {mode, category:'All categories',field:'all',related:true});
      const shown = await page.locator('#results .result-title').evaluateAll(nodes => nodes.map(node => node.dataset.record));
      const ordered = mode === 'assist' ? [...expected.filter(m => ['direct','browse'].includes(m.kind)),...expected.filter(m => !['direct','browse'].includes(m.kind))] : expected;
      assert.deepEqual(shown, ordered.slice(0,12).map(match => match.record.id));
    }
  }
  // The product must load search without importing research/study code.
  const productRequests = [];
  page.on('request', request => productRequests.push(request.url()));
  await page.goto(url);
  await page.locator('#category-shortcuts button').last().waitFor();
  assert.equal(await page.locator('[data-mode],#view-study,#view-research,#view-workspace,#study-banner').count(), 0);
  assert.equal(await page.locator('a[href*="demo"],a[href="#study"],a[href="#workspace"]').count(), 0);
  assert.deepEqual(productRequests.filter(request => /\/core\/(app|study|workspace[^/]*)\.mjs/.test(request)), []);
  for (const query of ['calender','NYC','laptop','reset pass','zzzz-not-found']) {
    await page.locator('#query').fill(query);
    const expected = search(records,query,{mode:'assist',category:'All categories',field:'all',related:true});
    const ordered = [...expected.filter(match => ['direct','browse'].includes(match.kind)),...expected.filter(match => !['direct','browse'].includes(match.kind))];
    assert.deepEqual(await page.locator('#results .result-title').evaluateAll(nodes => nodes.map(node => node.dataset.record)), ordered.slice(0,12).map(match => match.record.id));
  }
  await page.locator('[data-example="calender"]').click();
  assert.equal(await page.locator('#query').inputValue(), 'calender');
  await page.locator('#suggested-query').fill('campus calendar');
  await page.locator('#apply-suggestion').click();
  assert.equal(await page.locator('#query').inputValue(), 'campus calendar');
  await page.locator('#undo-query').click();
  assert.equal(await page.locator('#query').inputValue(), 'calender');
  assert.equal(await page.locator('.recovery-notice h3').textContent(), 'Close matches worth a look');
  await page.locator('#clear-query').click();
  await page.locator('[data-category="Forms"]').click();
  assert.equal(await page.locator('#category').inputValue(), 'Forms');
  assert.equal(await page.locator('#result-count').textContent(), '7 entries');
  await page.locator('#field').selectOption('title');
  await page.locator('#reset-filters').click();
  assert.equal(await page.locator('#category').inputValue(), 'All categories');
  assert.equal(await page.locator('#field').inputValue(), 'all');
  assert.equal(await page.locator('#reset-filters').isVisible(), false);
  await page.locator('[data-example="calender"]').click();
  await page.locator('#options-toggle').click();
  await page.locator('#approx-style').selectOption('request');
  assert.equal(await page.locator('#results .result-card').count(), 0);
  await page.locator('[data-action="reveal"]').click();
  assert.equal(await page.locator('#results .result-card').count(), 3);
  await page.locator('#approx-style').selectOption('none');
  assert.equal(await page.locator('#results .result-card').count(), 0);
  await page.locator('#approx-style').selectOption('separate');
  await page.locator('#query').press('ArrowDown');
  assert.equal(await page.locator('#results .result-title').first().evaluate(node => node === document.activeElement), true);
  await page.keyboard.press('Enter');
  await page.locator('#detail-dialog[open]').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#detail-dialog').isVisible(), false);
  await mkdir('test-results/frontend', {recursive:true});
  await page.locator('#options-toggle').click();
  await page.locator('#clear-query').click();
  await page.locator('[data-action="more"]').click();
  assert.equal(await page.locator('#results .result-card').count(),24);
  for (const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:1000});
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),false,`Product overflow at ${width}px`);
    await page.screenshot({path:`test-results/frontend/product-${width}.png`,fullPage:true});
  }
  await page.goto(`${url}/demo/`);
  await page.locator('#category-shortcuts button').last().waitFor();
  // The separate professor demo retains comparison and secondary workflows.
  for (const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:1000});
    for (const view of ['search','research','study','workspace']) {
      await page.locator(`nav [data-view="${view}"]`).click();
      await page.locator(`#view-${view}`).waitFor();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      assert.equal(overflow, false, `Page overflow at ${width}px on ${view}`);
      if (view === 'search') {
        const clipped = await page.locator('[data-mode]').evaluateAll(buttons => buttons.filter(button => button.scrollWidth > button.clientWidth + 1).map(button => button.textContent));
        assert.deepEqual(clipped, [], `Clipped search-mode label at ${width}px`);
      }
    }
    await page.locator('nav [data-view="search"]').click();
    await page.screenshot({path:`test-results/frontend/search-${width}.png`,fullPage:true});
  }
  await page.goto(`${url}/demo/?simulation=1#study`);
  await page.locator('#participant-code').fill('SIM_FRONTEND_QA');
  await page.locator('#start-study input[type=checkbox]').check();
  await page.locator('#start-study button.primary').click();
  await page.locator('#study-banner').waitFor();
  assert.equal(await page.locator('#category-shortcuts').isVisible(), false);
  assert.equal(await page.locator('#mode-description').isVisible(), false);
  assert.equal(await page.locator('#examples').isVisible(), false);
  await page.locator('#pause-task').click();
  await page.locator('#resume-session').waitFor();
  await page.locator('#resume-session').click();
  assert.equal(await page.locator('#study-banner').isVisible(), true);
  // Even a saved synthetic study must not activate evaluation UI in the product.
  await page.goto(`${url}/?simulation=1#workspace`);
  await page.locator('#category-shortcuts button').last().waitFor();
  assert.equal(await page.locator('#view-search').isVisible(),true);
  assert.equal(await page.locator('#simulation-notice,#study-banner,#participant-code,[data-mode]').count(),0);
  assert.deepEqual(errors, []);
  console.log('Frontend QA passed: isolated search product and separate professor demo, shared-engine parity, editable corrections and undo, filters, preferences, keyboard/dialogs, 4 responsive widths, all views, and synthetic task pause/resume.');
} catch (error) {
  if (page) {
    await mkdir('test-results/frontend', {recursive:true});
    await page.screenshot({path:'test-results/frontend/failure.png',fullPage:true}).catch(() => {});
    console.error('Frontend failure context:', {url:page.url(),viewport:page.viewportSize(),errors});
  }
  throw error;
} finally {
  await browser?.close();
  await new Promise(done => server.close(done));
}
