import {withoutV52Registration} from './frozen-registry.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {simulate,simulateTrial} from './runner.mjs';
import {validateConfig,resolveProfile,PROFILES} from './config.mjs';
import {taskSets,orders} from '../dist/study.mjs';
import {records as directory} from '../dist/data.mjs';
import {search} from '../dist/engine.mjs';
import {benchmarkCases} from './benchmark-cases.mjs';
import {recoveryQueries} from './recovery.mjs';
import {scoreEvidence} from './relevance.mjs';
import {randomUnit} from './random.mjs';
import {classifySelection,sha256} from './validation.mjs';

export const RESIDUAL_AUDIT_VERSION='frozen-v5.1-residual-audit-v1';
const accepted=o=>['correct-selection','correct-abstention'].includes(o);
const modes={A:'exact',B:'fuzzy',C:'assist'};
export function validateResidualConfig(input={}) {
  const defaults={format:'searchassist-residual-audit-config',schemaVersion:1,seeds:[201,202,203,204,205],profiles:Object.keys(PROFILES)};
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!Object.hasOwn(defaults,k)))throw new Error('Unknown residual audit options; policy, engine, thresholds and budgets stay fixed.');
  const config={...defaults,...structuredClone(input)};
  if(config.format!==defaults.format||config.schemaVersion!==1)throw new Error('Unsupported residual audit configuration.');
  if(!Array.isArray(config.seeds)||!config.seeds.length||config.seeds.length>10||new Set(config.seeds).size!==config.seeds.length||config.seeds.some(s=>!Number.isInteger(s)||s<0||s>0xffffffff))throw new Error('Choose 1–10 unique unsigned seeds.');
  if(!Array.isArray(config.profiles)||!config.profiles.length||new Set(config.profiles).size!==config.profiles.length||config.profiles.some(p=>!Object.hasOwn(PROFILES,p)))throw new Error('Choose unique known profiles.');
  return config;
}
export async function assertResidualFreeze() {
  const freeze=JSON.parse(await readFile(new URL('./constraint-v5-1-freeze.json',import.meta.url),'utf8'));
  for(const f of freeze.sourceFiles)assert.equal(sha256(withoutV52Registration(f.path,await readFile(new URL('../'+f.path,import.meta.url),'utf8'))),f.sha256,'Frozen dependency changed: '+f.path);
}
const evidence=t=>({trace:t.trace,ledger:t.ledger});
const compact=(t,ids)=>({outcome:classifySelection(t.selectedId,ids),selectedId:t.selectedId,termination:t.termination,finalQuery:t.finalQuery,
  actions:t.actions,manualRewrites:t.manualRewrites,modeledActiveMs:t.modeledActiveMs,traceSha256:sha256(JSON.stringify(evidence(t)))});
function queryReplay(query,condition,records,ids) {
  const list=search(records,query,{mode:modes[condition],category:'All categories',field:'all',related:true});
  return {query,resultCount:list.length,acceptableRanks:ids.map(id=>({id,rank:list.findIndex(m=>m.record.id===id)+1||null})),
    results:list.map((m,i)=>({id:m.record.id,title:m.record.title,rank:i+1,kind:m.kind}))};
}
const returned=q=>q.acceptableRanks.some(t=>t.rank!==null);
export function inspectResidualTrial({trial,task,condition,profile,config,agentKey,taskKey,records,acceptableIds}) {
  // Evaluator-only, after terminal execution. Replay rankings are not observed visibility.
  const issued=[...new Set([trial.initialQuery,...trial.trace.flatMap(a=>[a.queryBefore,a.queryAfter]),trial.finalQuery].filter(q=>typeof q==='string'))];
  const queries=issued.map(q=>queryReplay(q,condition,records,acceptableIds));
  const inspections=trial.trace.filter(a=>a.attendedText&&a.handle).map(a=>{
    const match=/^e\d+-r(\d+)$/.exec(a.handle);assert.ok(match,'Invalid attended handle.');
    const replay=queryReplay(a.queryBefore,condition,records,acceptableIds),r=replay.results[Number(match[1])];assert.ok(r,'Attended handle has no replay result.');
    return {type:a.type,query:a.queryBefore,recordId:r.id,title:r.title,acceptable:acceptableIds.includes(r.id),attendedText:a.attendedText,evidence:a.evidenceAfter??null};
  });
  const queue=recoveryQueries(task.prompt,task.query,profile.vocabulary),topics=scoreEvidence(task.prompt,'').topicTerms;
  const promptProbes=topics.map(q=>({...queryReplay(q,condition,records,acceptableIds),inRecoveryQueue:queue.includes(q),issued:issued.includes(q)}));
  const plans=[],tried=new Set([task.query.toLowerCase()]);let rewrite=0;
  // All observed residuals use basic vocabulary, whose queue cannot include attended-title
  // proposals. Do not pretend to reconstruct broad-vocabulary dynamic title recovery here.
  if(profile.vocabulary==='basic')for(const action of trial.trace.filter(a=>a.type==='rewrite')){
    const intended=queue.find(q=>!tried.has(q.toLowerCase()));assert.ok(intended,'Missing basic-vocabulary rewrite plan.');rewrite++;tried.add(intended.toLowerCase());
    const draw=(...keys)=>randomUnit(config.masterSeed,agentKey,taskKey,...keys);
    const slip=intended.length>3&&draw('typing-slip',rewrite)<profile.typingErrorRate;
    let typed=intended;
    if(slip){const i=Math.min(intended.length-2,Math.floor(draw('slip-position',rewrite)*(intended.length-1)));typed=intended.slice(0,i)+intended[i+1]+intended[i]+intended.slice(i+2);tried.add(typed.toLowerCase());}
    assert.equal(action.query,typed,'Frozen rewrite reconstruction differs.');assert.equal(action.typingSlip,slip);
    plans.push({intended,typed,typingSlip:slip,intendedWasIssued:issued.includes(intended),intendedReplay:queryReplay(intended,condition,records,acceptableIds)});
  }
  return {basis:'Post-terminal matching-engine replay and frozen basic-queue reconstruction; not browser visibility, human attention or a causal population estimate.',
    queries,inspections,targetEverReturned:queries.some(returned),targetInspected:inspections.some(r=>r.acceptable),recoveryQueue:queue,promptProbes,rewritePlans:plans,
    submissionEvidence:trial.trace.find(a=>a.type==='submit')?.decisionEvidence??null};
}
export async function auditResiduals(input={}, {onProgress=()=>{}}={}) {
  await assertResidualFreeze();const config=validateResidualConfig(input),rows=[],failures=[],traces=[];
  function auditFailure(meta,trial,task,records,ids,agentKey,taskKey) {
    const base=validateConfig({masterSeed:meta.seed,policyVersion:'v5.1',profiles:[meta.profile]}),profile=resolveProfile(base,meta.profile);
    const diagnostic=inspectResidualTrial({trial,task,condition:meta.condition,profile,config:base,records,acceptableIds:ids,agentKey,taskKey});
    const presets=[['no-typing-errors',{typingErrorRate:0}],['no-recognition-noise',{recognitionNoise:0}],meta.suite==='directory'?['broad-vocabulary',{vocabulary:'broad'}]:['inspect-two',{scanLimit:2}]];
    const controls=presets.map(([name,override])=>{
      const cfg=validateConfig({masterSeed:meta.seed,policyVersion:'v5.1',profiles:[meta.profile],profileOverrides:{[meta.profile]:override}});
      const t=simulateTrial({task,condition:meta.condition,profile:resolveProfile(cfg,meta.profile),config:cfg,agentKey,taskKey,records});
      return {name,override,...compact(t,ids),evidence:evidence(t)};
    });
    const noTyping=controls.find(c=>c.name==='no-typing-errors');
    let mechanism='unclassified-residual';
    if(meta.suite==='directory'&&!diagnostic.targetEverReturned){
      if(diagnostic.recoveryQueue.every(q=>!returned(queryReplay(q,meta.condition,records,ids)))&&diagnostic.promptProbes.some(q=>!q.inRecoveryQueue&&returned(q)))mechanism='vocabulary-excludes-retrieving-prompt-terms';
      else if(diagnostic.rewritePlans.some(p=>p.typingSlip&&!p.intendedWasIssued&&returned(p.intendedReplay))&&accepted(noTyping.outcome))mechanism='typed-recovery-not-retried';
    } else if(meta.suite==='sanity'&&diagnostic.targetEverReturned&&!diagnostic.targetInspected&&diagnostic.submissionEvidence?.constraints?.qualified)mechanism='weak-topic-first-result';
    const baseline=compact(trial,ids);
    failures.push({...meta,prompt:task.prompt,initialQuery:task.query,acceptableIds:ids,...baseline,mechanism,diagnostic,controls:controls.map(({evidence,...c})=>c)});
    traces.push({...meta,baseline:evidence(trial),controls:controls.map(c=>({name:c.name,...c.evidence}))});
  }
  for(const seed of config.seeds){
    onProgress({seed});const run=simulate({masterSeed:seed,policyVersion:'v5.1',profiles:config.profiles});
    for(const session of run.sessions)for(const trial of session.trials){
      const slot=session.setRotation*6+orders.indexOf(session.order),index=(trial.taskIndex-1)%4,set=(Math.floor((trial.taskIndex-1)/4)+session.setRotation)%3,task=taskSets[set][index];
      const meta={id:`D-${seed}-${session.profile}-${slot}-${trial.taskIndex}`,suite:'directory',seed,profile:session.profile,caseId:`set-${set+1}-task-${index+1}`,condition:trial.condition,assignmentSlot:slot,order:session.order,setRotation:session.setRotation,taskIndex:trial.taskIndex};
      const ids=[task.target],row={...meta,...compact(trial,ids)};rows.push(row);
      if(!accepted(row.outcome))auditFailure(meta,trial,task,directory,ids,[session.profile,0,slot],[set,index]);
    }
    for(const profileName of config.profiles)for(const c of benchmarkCases())for(const condition of ['A','B','C']){
      const cfg=validateConfig({masterSeed:seed,policyVersion:'v5.1',profiles:[profileName]}),task={type:c.type,prompt:c.prompt,query:c.query,target:c.acceptableIds[0]??null};
      const trial=simulateTrial({task,condition,profile:resolveProfile(cfg,profileName),config:cfg,agentKey:['benchmark',profileName,c.id],taskKey:[c.id],records:c.records});
      const meta={id:`S-${seed}-${profileName}-${c.id}-${condition}`,suite:'sanity',seed,profile:profileName,caseId:c.id,condition,assignmentSlot:null,order:null,setRotation:null,taskIndex:null};
      const row={...meta,...compact(trial,c.acceptableIds)};rows.push(row);
      if(!accepted(row.outcome))auditFailure(meta,trial,task,c.records,c.acceptableIds,['benchmark',profileName,c.id],[c.id]);
    }
  }
  const reference=JSON.parse(await readFile(new URL('../tests/fixtures/residual-browser-v5-1.json',import.meta.url),'utf8'));
  const ref=reference.trial,slot=reference.setRotation*6+orders.indexOf(reference.order),id=`D-${reference.seed}-${reference.profile}-${slot}-${ref.taskIndex}`,failure=failures.find(f=>f.id===id);
  let browserReference={reference,modelReplayId:id,inConfiguredMatrix:!!failure,matched:false};
  if(failure){
    const t=traces.find(t=>t.id===id).baseline;
    assert.equal(failure.condition,ref.condition);assert.equal(failure.selectedId,ref.selectedId);assert.equal(failure.finalQuery,ref.finalQuery);assert.equal(failure.initialQuery,ref.initialQuery);
    assert.equal(failure.acceptableIds[0],ref.targetId);assert.equal(ref.skipped,true);assert.equal(ref.resultOpens,t.trace.filter(a=>a.type==='open_details').length);
    const recorded=reference.events.filter(e=>['query','suggestion_applied','suggestion_undone'].includes(e.type)).map(e=>e.query);
    const modeled=t.trace.filter(a=>'queryBefore'in a&&a.queryBefore!==a.queryAfter).map(a=>a.queryAfter);assert.deepEqual(recorded,modeled);assert.equal(ref.queryReformulations,modeled.length);
    browserReference={...browserReference,matched:true,matchedFields:['condition','targetId','selectedId','skipped','initialQuery','finalQuery','queryReformulations','resultOpens','queryEvents'],
      limitation:'Archived CI app recording; current diagnostics are a deterministic model replay, not a fresh browser execution or a reconstruction of unavailable browser read traces.'};
  }
  return {format:'searchassist-residual-audit',schemaVersion:1,auditVersion:RESIDUAL_AUDIT_VERSION,dataOrigin:'synthetic',calibrationStatus:'uncalibrated',humanRatings:null,policyVersion:'v5.1',runner:'model-audit-with-archived-browser-reference',
    config,resolvedSimulation:validateConfig({policyVersion:'v5.1'}),scope:'All baseline cells are retained; diagnostic controls rerun only baseline failures with one declared profile property changed. Counts are failure-conditioned, not overall performance estimates or a tuned policy.',
    rows,failures,traces,browserReference,summary:summarizeResiduals(rows,failures)};
}
export function summarizeResiduals(rows,failures) {
  const groups=new Map();for(const f of failures){const key=JSON.stringify([f.suite,f.caseId,f.profile,f.condition,f.mechanism]);if(!groups.has(key))groups.set(key,{suite:f.suite,caseId:f.caseId,profile:f.profile,condition:f.condition,mechanism:f.mechanism,failures:0});groups.get(key).failures++;}
  const suites=['directory','sanity'].map(suite=>{const rs=rows.filter(r=>r.suite===suite);return {suite,trials:rs.length,accepted:rs.filter(r=>accepted(r.outcome)).length,failures:rs.filter(r=>!accepted(r.outcome)).length};});
  const mechanisms=Object.fromEntries([...new Set(failures.map(f=>f.mechanism))].sort().map(m=>[m,failures.filter(f=>f.mechanism===m).length]));
  const controls=[];for(const suite of ['directory','sanity'])for(const name of [...new Set(failures.filter(f=>f.suite===suite).flatMap(f=>f.controls.map(c=>c.name)))]){
    const fs=failures.filter(f=>f.suite===suite),cs=fs.map(f=>f.controls.find(c=>c.name===name));controls.push({suite,name,baselineFailures:fs.length,acceptedAfterControl:cs.filter(c=>accepted(c.outcome)).length,
      wrongAfterControl:cs.filter(c=>c.outcome==='wrong-selection').length,skippedAfterControl:cs.filter(c=>c.outcome==='answerable-skip').length});
  }
  return {suites,mechanisms,groups:[...groups.values()],controls};
}
