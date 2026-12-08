import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {gunzipSync} from 'node:zlib';
import {loadConstraintCases} from '../simulator/constraint-validation.mjs';
import {validateChallengeBrowserConfig,reconcileChallengeRecording} from '../simulator/challenge-browser.mjs';
import {publicChallenge,fixtureModules,installChallengeRoutes} from '../simulator/challenge-fixtures.mjs';
import {driveChallenge,verifyModelDriver,compareRunners,compareStep} from '../simulator/challenge-driver.mjs';
import {createModelAdapter} from '../simulator/model-adapter.mjs';
import {validateConfig,resolveProfile,PROFILES} from '../simulator/config.mjs';
import {simulateTrial} from '../simulator/runner.mjs';
import {classifySelection,summarizeValidation,sha256} from '../simulator/validation.mjs';
import {challengePayloads,assertFrozenChallengeSource,writeChallengeArtifacts} from '../simulator/challenge-artifacts.mjs';
const {cases}=await loadConstraintCases();

test('new browser matrix cannot change frozen policies, engine, budgets or profile settings',async()=>{
  await assertFrozenChallengeSource();
  assert.equal(validateChallengeBrowserConfig({seeds:[201],profiles:['careful-scanner']},cases).caseIds.length,44);
  for(const input of [{engine:'other'},{limits:{maxActionsPerTrial:80}},{profileOverrides:{}},{policyVersions:['v5','v5.1']},{seeds:[201,202,203,204,205]}])assert.throws(()=>validateChallengeBrowserConfig(input,cases));
});
test('public fixtures allowlist fields; permutations of evaluator labels cannot reach page modules',async()=>{
  for(const c of cases){
    const fixture=publicChallenge(c),modules=await fixtureModules(fixture),changed=structuredClone(c);
    changed.acceptableIds=['EVALUATOR_SECRET'];changed.rationale='EVALUATOR_SECRET';changed.records[0].evaluatorOnly='EVALUATOR_SECRET';
    assert.deepEqual(await fixtureModules(publicChallenge(changed)),modules);
    for(const source of modules.values())assert.ok(!source.includes('EVALUATOR_SECRET')&&!source.includes('acceptableIds')&&!source.includes('rationale'));
    const study=modules.get('/study.mjs'),tasks=JSON.parse(study.match(/export const taskSets=(.*);\nexport const orders=/s)[1]);
    assert.equal(tasks.flat().length,12);assert.ok(tasks.flat().every(t=>t.target===null&&t.prompt===c.prompt&&t.query===c.query));
    assert.deepEqual(publicChallenge(c,'reversed').records,[...fixture.records].reverse());
  }
  assert.throws(()=>publicChallenge({...cases[0],prompt:'<img src=x onerror=alert(1)>'}),/plain text/);
});
test('fixture routing is scoped to one context and the owned origin, with only data/task module replacement',async()=>{
  let handler;const context={route:async(pattern,fn)=>{assert.equal(pattern,'**/*');handler=fn;}};
  const {blocked}=await installChallengeRoutes(context,'http://127.0.0.1:1234',publicChallenge(cases[0]));
  const call=async url=>{let result;await handler({request:()=>({url:()=>url}),continue:()=>{result='continue';},abort:()=>{result='abort';},fulfill:r=>{result=r;}});return result;};
  assert.equal(await call('https://example.com/data.mjs'),'abort');assert.deepEqual(blocked,['https://example.com']);
  assert.equal(await call('http://127.0.0.1:1234/app.mjs'),'continue');assert.equal(await call('http://127.0.0.1:1234/engine.mjs'),'continue');
  assert.equal((await call('http://127.0.0.1:1234/data.mjs')).contentType,'text/javascript');
});
test('instrumented driver exactly preserves frozen model actions, evidence, timing and stopping over all 44 fixtures and six profiles',async()=>{
  for(const seed of [201,202])for(const policyVersion of ['v4','v5.1'])for(const name of Object.keys(PROFILES))for(const c of cases)for(const condition of ['A','B','C'])for(const recordOrder of ['original','reversed']){
    const config=validateConfig({masterSeed:seed,policyVersion,profiles:[name]}),fixture=publicChallenge(c,recordOrder),profile=resolveProfile(config,name);
    const args={prompt:fixture.prompt,query:fixture.query,profile,config,agentKey:['constraint-validation',name,c.id],taskKey:[c.id]};
    const actual=await driveChallenge({...args,adapter:createModelAdapter({condition,initialQuery:fixture.query,records:fixture.records})});
    verifyModelDriver(actual,simulateTrial({...args,task:{type:c.family,prompt:fixture.prompt,query:fixture.query,target:null},condition,records:fixture.records}));
  }
});
test('comparison distinguishes observations, decisions, evidence, costs and terminal differences',()=>{
  const step={observation:{query:'a'},action:{type:'read_card'},preview:{readingText:'a'},decisionEvidence:{score:1},cost:{durationMs:10}};
  for(const [key,kind] of [['observation','observation'],['action','decision'],['preview','attended-evidence'],['decisionEvidence','policy-evidence'],['cost','modeled-cost']]){
    const changed=structuredClone(step);changed[key]={changed:true};assert.equal(compareStep(step,changed,2).kind,kind);
  }
  const base={steps:[step],selectedId:'a',outcome:'correct-selection',termination:'submitted',modeledActiveMs:10};
  assert.equal(compareRunners(base,base).traceMatch,true);
  const changed={...base,selectedId:'b',outcome:'wrong-selection'};const pair=compareRunners(base,changed);
  assert.equal(pair.firstDifference.kind,'terminal');assert.equal(pair.outcomeMatch,false);assert.equal(pair.selectionMatch,false);
  assert.equal(compareStep(null,step,0).kind,'action-count');
});
test('recorder reconciliation discards legacy correctness but rejects action, selection and timing inconsistencies',()=>{
  const t={selectedId:'a',finalQuery:'q',initialQuery:'q',termination:'submitted',resultOpens:1,trace:[]};
  const r={dataOrigin:'synthetic',runner:'browser',humanRatings:null,ratings:[],events:[{taskIndex:0,type:'task_completed'}],trials:[{targetId:null,condition:'A',selectedId:'a',finalQuery:'q',initialQuery:'q',skipped:false,resultOpens:1,queryReformulations:0,activeElapsedMs:100,wallElapsedMs:100,success:false}]};
  assert.equal(reconcileChallengeRecording(r,t,'A').recordingVerified,true);
  for(const [key,value] of [['targetId','a'],['selectedId','b'],['resultOpens',2],['activeElapsedMs',-1]]){const changed=structuredClone(r);changed.trials[0][key]=value;assert.throws(()=>reconcileChallengeRecording(changed,t,'A'));}
});
test('injected browser disagreement persists both traces, escaped HTML and independently checked artifact hashes',async()=>{
  const c=cases[0],config=validateChallengeBrowserConfig({seeds:[201],profiles:['careful-scanner'],conditions:['A'],recordOrders:['original'],caseIds:[c.id]},cases);
  const rows=[],evidence=[],runnerPairs=[];
  for(const policyVersion of config.policyVersions){
    const sim=validateConfig({masterSeed:201,policyVersion,profiles:config.profiles}),args={prompt:c.prompt,query:c.query,profile:resolveProfile(sim,'careful-scanner'),config:sim,agentKey:['constraint-validation','careful-scanner',c.id],taskKey:[c.id]};
    const model=await driveChallenge({...args,adapter:createModelAdapter({condition:'A',initialQuery:c.query,records:c.records})});model.outcome=classifySelection(model.selectedId,c.acceptableIds);
    const browser=structuredClone(model);browser.steps[0].observation.query='<script>injected</script>';Object.assign(browser,{observedBrowserActiveMs:100,observedBrowserWallMs:100,recordingVerified:true});
    const trialId=`T${String(runnerPairs.length+1).padStart(5,'0')}`,meta={trialId,seed:201,profile:'careful-scanner',caseId:c.id,family:c.family,split:c.split,condition:'A',recordOrder:'original',policyVersion};
    for(const [runner,t] of [['model',model],['browser',browser]])rows.push({...meta,runner,outcome:t.outcome,selectedId:t.selectedId,termination:t.termination,initialQuery:c.query,finalQuery:t.finalQuery,actions:t.actions,modeledActiveMs:t.modeledActiveMs,observedBrowserActiveMs:t.observedBrowserActiveMs??null,observedBrowserWallMs:t.observedBrowserWallMs??null,recordingVerified:t.recordingVerified??null,submissionQualified:t.trace.find(a=>a.type==='submit')?.decisionEvidence?.constraints?.qualified??null,submissionDetailsVerified:t.trace.find(a=>a.type==='submit')?.decisionEvidence?.detailsVerified??null});
    runnerPairs.push({...meta,...compareRunners(model,browser),screenshot:null,screenshotStage:null});evidence.push({...meta,model,browser,recording:null});
  }
  const result={format:'searchassist-browser-challenge-validation',schemaVersion:1,dataOrigin:'synthetic',calibrationStatus:'uncalibrated',humanRatings:null,runner:'matched-model-browser',browserVersion:'unit-fixture',config,cases:[c],rows,evidence,runnerPairs,screenshots:new Map(),summaries:summarizeValidation(rows,['runner','policyVersion']),scope:'Unit artifact fixture',screenshotDefinition:'No screenshot in this injected unit fixture.'};
  const files=challengePayloads(result);assert.ok(files.get('report.html').includes('&lt;script&gt;injected&lt;/script&gt;'));assert.ok(!files.get('report.html').includes('<script>'));
  assert.equal(gunzipSync(files.get('traces.jsonl.gz')).toString().trim().split('\n').length,2);
  const root=await mkdtemp(join(tmpdir(),'searchassist-challenge-'));try{
    await writeChallengeArtifacts(result,{root,output:join(root,'run')});
    const manifest=JSON.parse(await readFile(join(root,'run','manifest.json'),'utf8'));
    for(const f of manifest.files)assert.equal(sha256(await readFile(join(root,'run',f.path))),f.sha256);
    const checked=spawnSync('python3',['tests/verify-challenge-browser.py',join(root,'run'),'--unit-fixture'],{encoding:'utf8'});assert.equal(checked.status,0,checked.stdout+checked.stderr);
  }finally{await rm(root,{recursive:true,force:true});}
});
