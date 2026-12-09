import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {loadConstraintCases,validateConstraintConfig} from '../constraint-validation.mjs';
import {validateConfig,resolveProfile} from '../config.mjs';
import {simulateTrial} from '../runner.mjs';
import {createModelAdapter} from '../model-adapter.mjs';
import {createBrowserAdapter} from '../browser-adapter.mjs';
import {startBrowserServer} from '../browser-server.mjs';
import {readBrowserDownload} from '../browser-downloads.mjs';
import {classifySelection,summarizeValidation,sha256} from '../validation.mjs';
import {publicChallenge,installChallengeRoutes} from './challenge-fixtures.mjs';
import {driveChallenge,verifyModelDriver,compareStep,compareExecutedStep,compareRunners} from './challenge-driver.mjs';
import {assertFrozenChallengeSource} from './challenge-artifacts.mjs';

export function validateChallengeBrowserConfig(input,cases) {
  if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('Invalid browser challenge configuration.');
  const config=validateConstraintConfig({...input,policyVersions:input.policyVersions??['v4','v5.1']},cases);
  if(JSON.stringify(config.policyVersions)!=='["v4","v5.1"]')throw new Error('Browser challenges compare frozen V4 / V5.1 only.');
  const count=cases.filter(c=>config.caseIds.includes(c.id)&&config.splits.includes(c.split)).length*config.seeds.length*config.profiles.length*2*config.conditions.length*config.recordOrders.length;
  if(count>4000)throw new Error('At most 4,000 browser trials per batch; split seeds across configurations.');
  return config;
}
export function reconcileChallengeRecording(recording,t,condition) {
  assert.equal(recording.dataOrigin,'synthetic');assert.equal(recording.runner,'browser');assert.equal(recording.humanRatings,null);assert.deepEqual(recording.ratings,[]);
  assert.equal(recording.trials.length,1,'Exactly one challenge is executed per isolated context.');
  const r=recording.trials[0];assert.equal(r.targetId,null,'No expected answer is loaded into the page.');assert.equal(r.condition,condition);
  for(const key of ['selectedId','finalQuery','resultOpens'])assert.equal(r[key],t[key],`Browser recorder mismatch: ${key}`);
  assert.equal(r.skipped,t.termination!=='submitted');assert.equal(r.initialQuery,t.initialQuery);
  const edits=t.trace.filter(a=>'queryBefore'in a&&a.queryBefore!==a.queryAfter);
  assert.equal(r.queryReformulations,edits.length);
  const events=recording.events.filter(e=>e.taskIndex===0);
  assert.deepEqual(events.filter(e=>['query','suggestion_applied','suggestion_undone'].includes(e.type)).map(e=>e.query),edits.map(a=>a.queryAfter));
  assert.equal(events.filter(e=>e.type==='task_completed').length,1);
  for(const key of ['activeElapsedMs','wallElapsedMs'])assert.ok(Number.isFinite(r[key])&&r[key]>=0);
  // Legacy success/incorrect flags use the null placeholder, so deliberately discard them.
  return {observedBrowserActiveMs:r.activeElapsedMs,observedBrowserWallMs:r.wallElapsedMs,recordingVerified:true};
}

export async function validateBrowserChallenges(input={}, {onProgress=()=>{}}={}) {
  await assertFrozenChallengeSource();
  const loaded=await loadConstraintCases(),config=validateChallengeBrowserConfig(input,loaded.cases);
  const cases=loaded.cases.filter(c=>config.caseIds.includes(c.id)&&config.splits.includes(c.split));
  const rows=[],runnerPairs=[],evidence=[],screenshots=new Map(),screenshotSamples=new Set(),controller=new AbortController();
  let server,browser,deadline,current=null,browserVersion=null,failedEvidence=null;
  const result=()=>({format:'searchassist-browser-challenge-validation',schemaVersion:1,dataOrigin:'synthetic',calibrationStatus:'uncalibrated',humanRatings:null,
    runner:'matched-model-browser',browserVersion,config,cases,rows,runnerPairs,evidence,screenshots,
    fixtureHashes:{constraint:sha256(JSON.stringify(loaded.suite)),regression:loaded.regressionSha256},
    summaries:summarizeValidation(rows,['runner','policyVersion']),
    screenshotDefinition:'First difference per case/policy: planned differences captured before the action, executed trace/ledger differences after the action, and terminal-only differences after completion. Every differing trial retains its own paired trace. Screenshots are diagnostic samples, not exhaustive.',
    scope:'Reused authored fixtures; no fresh held-out cases, human measurements or policy tuning. Browser runs have no interruption injections and no pacing. Raw recorder success/incorrect flags use null task targets and are not evaluation results.'});
  try {
    const {chromium}=await import('playwright');server=await startBrowserServer();
    browser=await chromium.launch({headless:true,timeout:30000,...(process.env.SEARCHASSIST_CHROMIUM_PATH?{executablePath:process.env.SEARCHASSIST_CHROMIUM_PATH}:{})});browserVersion=browser.version();
    deadline=setTimeout(()=>{controller.abort(new Error('Browser challenge batch exceeded 30 minutes.'));void browser.close().catch(()=>{});},1800000);
    for(const seed of config.seeds)for(const profileName of config.profiles)for(const c of cases)for(const condition of config.conditions)for(const recordOrder of config.recordOrders)for(const policyVersion of config.policyVersions) {
      controller.signal.throwIfAborted();
      const meta={seed,profile:profileName,caseId:c.id,family:c.family,split:c.split,condition,recordOrder,policyVersion};current=meta;
      const trialId=`T${String(runnerPairs.length+1).padStart(5,'0')}`,fixture=publicChallenge(c,recordOrder),resolved=validateConfig({masterSeed:seed,policyVersion,profiles:[profileName]}),profile=resolveProfile(resolved,profileName);
      const args={prompt:fixture.prompt,query:fixture.query,profile,config:resolved,agentKey:['constraint-validation',profileName,c.id],taskKey:[c.id]};
      const model=await driveChallenge({...args,adapter:createModelAdapter({condition,initialQuery:fixture.query,records:fixture.records})});
      verifyModelDriver(model,simulateTrial({...args,task:{type:c.family,prompt:fixture.prompt,query:fixture.query,target:null},condition,records:fixture.records}));
      model.outcome=classifySelection(model.selectedId,c.acceptableIds);
      const context=await browser.newContext({acceptDownloads:true,serviceWorkers:'block',viewport:{width:1440,height:1000}});
      let browserTrial,recording,screenshot=null,screenshotStage=null;const errors=[];
      try {
        context.setDefaultTimeout(10000);context.setDefaultNavigationTimeout(10000);
        const isolation=await installChallengeRoutes(context,server.origin,fixture),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
        await page.goto(server.origin+'/?simulation=1#study');await page.locator('#simulation-notice').waitFor({state:'visible'});
        // Data injection is confined to owned fixture modules. All interactions below use shipped controls.
        await page.locator('#participant-code').fill(trialId);await page.locator('#condition-order').selectOption({A:'ABC',B:'BAC',C:'CAB'}[condition]);
        await page.locator('#start-study input[type=checkbox]').check();await page.locator('#start-study button').click();
        await page.locator('#pause-task').waitFor({state:'visible'});
        const prompt=(await page.locator('#study-banner h2').textContent()).trim(),query=await page.locator('#query').inputValue();assert.equal(prompt,fixture.prompt);assert.equal(query,fixture.query);
        const adapter=createBrowserAdapter(page),sampleKey=JSON.stringify([c.id,policyVersion]);
        const capture=async(stage)=>{
          if(screenshotSamples.has(sampleKey))return;
          screenshot=`screenshots/${trialId}.png`;screenshotStage=stage;
          const bytes=await page.screenshot({type:'png',animations:'disabled'});screenshots.set(screenshot,bytes);screenshotSamples.add(sampleKey);
        };
        browserTrial=await driveChallenge({...args,prompt,query,adapter,signal:controller.signal,beforeAction:async(step,i)=>{
          if(compareStep(model.steps[i],step,i))await capture('before-action');
        },afterAction:async(executed,i)=>{
          if(compareExecutedStep(model,executed,i))await capture(['submit','skip'].includes(executed.trace.at(-1).type)?'after-terminal':'after-action');
        }});
        browserTrial.outcome=classifySelection(browserTrial.selectedId,c.acceptableIds);
        if(!compareRunners(model,browserTrial).traceMatch)await capture('after-terminal');
        if(['time-budget','action-budget'].includes(browserTrial.termination)){
          if((await adapter.observe()).openDetail)await adapter.execute({type:'close_details'});
          await adapter.execute({type:'skip'});
        }
        // The shipped app has advanced to an unused placeholder task. Pause it to expose Export.
        await page.locator('#pause-task').click();
        recording=JSON.parse((await readBrowserDownload(page,'#export-json')).text);
        Object.assign(browserTrial,reconcileChallengeRecording(recording,{...browserTrial,initialQuery:query},condition));
        assert.deepEqual(errors,[]);
        // Shipped CSS may request remote fonts. Requests remain blocked, but their attempted
        // origins are diagnostic metadata, not a search/recording failure.
        browserTrial.blockedExternalOrigins=[...new Set(isolation.blocked)].sort();
      } catch(error) {
        const page=context.pages()[0];let screenshot=null;
        if(page&&!page.isClosed())try {screenshot=`screenshots/${trialId}.png`;screenshots.set(screenshot,await page.screenshot({type:'png',animations:'disabled',timeout:5000}));}catch{screenshot=null;}
        failedEvidence={trialId,...meta,model,browser:browserTrial??error.challengePartialTrial??null,recording:recording??null,screenshot,pageErrors:errors};throw error;
      } finally {await context.close();}
      const comparison={trialId,...meta,...compareRunners(model,browserTrial),screenshot,screenshotStage};
      const summary=(t,runner)=>({trialId,...meta,runner,outcome:t.outcome,selectedId:t.selectedId,termination:t.termination,initialQuery:fixture.query,finalQuery:t.finalQuery,
        modeledActiveMs:t.modeledActiveMs,actions:t.actions,manualRewrites:t.manualRewrites,
        observedBrowserActiveMs:t.observedBrowserActiveMs??null,observedBrowserWallMs:t.observedBrowserWallMs??null,recordingVerified:t.recordingVerified??null,
        submissionQualified:t.trace.find(a=>a.type==='submit')?.decisionEvidence?.constraints?.qualified??null,
        submissionDetailsVerified:t.trace.find(a=>a.type==='submit')?.decisionEvidence?.detailsVerified??null});
      rows.push(summary(model,'model'),summary(browserTrial,'browser'));runnerPairs.push(comparison);
      evidence.push({trialId,...meta,model,browser:browserTrial,recording});
      // A hard cap prevents an unexpectedly large run from silently exhausting artifact memory.
      if(evidence.length%50===0&&Buffer.byteLength(JSON.stringify(evidence))>128*1024*1024)throw new Error('Evidence exceeds 128 MiB; split the matrix into smaller batches.');
      onProgress({completed:runnerPairs.length,...meta,outcomeMatch:comparison.outcomeMatch,traceMatch:comparison.traceMatch});
    }
    return result();
  } catch(error) {
    error.challengeFailure={...result(),status:'failed',failedTrial:current,failedEvidence,reason:error.message};throw error;
  } finally {clearTimeout(deadline);controller.abort();await browser?.close().catch(()=>{});await server?.close();}
}
