import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createPolicyV52,MAX_EXTRA_INSPECTIONS} from '../simulator/policy-v5-2.mjs';
import {createModelAdapter} from '../simulator/model-adapter.mjs';
import {PROFILES,validateConfig,resolveProfile} from '../simulator/config.mjs';
import {simulateTrial} from '../simulator/runner.mjs';
import {withoutV52Registration} from '../simulator/frozen-registry.mjs';
import {loadRecoveryCases,validateRecoveryConfig,validateRecovery,assertRecoveryBaseline,assertRecoveryCandidate,RECOVERY_CASE_SHA256} from '../simulator/recovery-validation.mjs';
import {writeRecoveryValidation} from '../simulator/recovery-validation-report.mjs';
import {sha256} from '../simulator/validation.mjs';
const dev=async id=>(await loadRecoveryCases()).cases.find(c=>c.id===id);
function trial(c,version='v5.2',condition='A',profile='first-result-chooser'){
 const config=validateConfig({masterSeed:301,policyVersion:version,profiles:[profile]});
 return simulateTrial({task:{type:c.family,prompt:c.prompt,query:c.query,target:null},condition,config,profile:resolveProfile(config,profile),agentKey:['recovery-validation',profile,c.id],taskKey:[c.id],records:c.records});
}
function driven(c,draw,limits={maxActionsPerTrial:24,maxRewrites:4}){
 const adapter=createModelAdapter({condition:'A',initialQuery:c.query,records:c.records}),p=createPolicyV52(c.prompt,c.query,{...PROFILES['first-result-chooser'],recognitionNoise:0,typingErrorRate:.5},draw),actions=[];
 for(let i=0;i<limits.maxActionsPerTrial;i++){
  const a=p.decide(adapter.observe(),limits);actions.push(a);p.receive(adapter.execute(a));if(['submit','skip'].includes(a.type))break;
 }
 return {actions,selected:actions.at(-1).type==='submit'?adapter.selectionId(actions.at(-1).handle):null};
}
test('preimplementation suite and configuration separate development from evaluation without tuning knobs',async()=>{
 const {suite,cases}=await loadRecoveryCases();assert.equal(suite.cases.length,30);assert.equal(suite.cases.filter(c=>c.split==='development').length,12);assert.equal(cases.filter(c=>c.split==='regression').length,44);
 assert.equal(sha256(await readFile(new URL('../simulator/recovery-v5-2-cases.json',import.meta.url))),RECOVERY_CASE_SHA256);
 for(const input of [{policyVersions:['v4','v5.2']},{profiles:['hidden']},{profileOverrides:{}},{limits:{}},{caseIds:['dev-map']},{seeds:[301,301]}])assert.throws(()=>validateRecoveryConfig(input));
 assert.deepEqual(validateRecoveryConfig().splits,['development']);await assertRecoveryBaseline();await assertRecoveryCandidate();
});
test('V5.2 and its helper can only consume public text; answer and opaque ID changes do not affect decisions',async()=>{
 for(const name of ['policy-v5-2.mjs','recovery-v5-2.mjs']){
  const source=await readFile(new URL('../simulator/'+name,import.meta.url),'utf8');
  assert.ok(!/acceptableIds|expectedTarget|targetId|dist\/|sessionStorage|engine|\.record\./.test(source.replace(/\/\/.*$/gm,'')));
 }
 const c=await dev('dev-marine'),a=trial(c),b=trial({...c,records:c.records.map(r=>({...r,id:'opaque-'+r.id}))});
 assert.deepEqual(a.trace,b.trace);assert.deepEqual(a.ledger,b.ledger);assert.equal(b.selectedId,'opaque-'+a.selectedId);
});
test('copying long words from the printed prompt recovers basic-vocabulary A without changing exact matching',async()=>{
 const c=await dev('dev-crystal'),old=trial(c,'v5.1'),patched=trial(c);
 assert.equal(old.selectedId,null);assert.equal(patched.selectedId,'match');assert.ok(patched.trace.some(a=>a.type==='rewrite'&&a.query==='crystallography'));
 assert.ok(patched.ledger.some(a=>a.type==='rewrite'&&a.typingMs>0));
});
test('a query/intention mismatch permits one charged retry and retries remain subject to typing slips',async()=>{
 const c=await dev('dev-refrigeration');
 const one=driven(c,(kind,n)=>kind==='typing-slip'?(n===1?0:.999999):kind==='slip-position'?0:.5);
 assert.equal(one.selected,'match');const rewrites=one.actions.filter(a=>a.type==='rewrite');assert.equal(rewrites[0].typingSlip,true);assert.equal(rewrites[1].correctionAttempt,true);assert.equal(rewrites[1].correctsQuery,rewrites[0].query);
 const repeats=driven(c,(kind)=>kind==='typing-slip'||kind==='slip-position'?0:.5);
 const rs=repeats.actions.filter(a=>a.type==='rewrite');assert.ok(rs.length<=4);assert.ok(rs.filter(a=>a.correctionAttempt).every(a=>a.typingSlip));
 for(let i=0;i<rs.length;i++)if(rs[i].correctionAttempt){assert.ok(i>0);assert.equal(rs[i-1].correctionAttempt,false);assert.equal(rs[i].intendedQuery,rs[i-1].intendedQuery);}
 const bounded=driven(c,()=>0,{maxActionsPerTrial:24,maxRewrites:1});assert.equal(bounded.actions.filter(a=>a.type==='rewrite').length,1);assert.equal(bounded.selected,null);
});
test('contrastive paid inspection reaches rank four and compares a two-word distractor without increasing the numeric threshold',async()=>{
 const c=await dev('dev-ceramic'),old=trial(c,'v5.1'),t=trial(c);
 assert.notEqual(old.selectedId,'match');assert.equal(t.selectedId,'match');assert.equal(t.trace.filter(a=>a.type==='read_card').length,4);
 const submit=t.trace.find(a=>a.type==='submit');assert.equal(submit.decisionEvidence.threshold,PROFILES['first-result-chooser'].threshold);assert.ok(submit.decisionEvidence.recoverySupport.sufficient);
 assert.ok(t.trace.some(a=>a.type==='read_details'&&a.handle===submit.handle&&a.durationMs>0));assert.equal(MAX_EXTRA_INSPECTIONS,3);
 assert.ok(t.trace.filter(a=>a.type==='read_card').every(a=>a.durationMs>0));
});
test('a clear single result avoids unconditional extra reads; a shared-word-only or closed result cannot pass',async()=>{
 const c=await dev('dev-map'),a=trial(c,'v5.1'),b=trial(c);assert.equal(b.selectedId,'match');assert.deepEqual(a.trace.map(a=>a.type),b.trace.map(a=>a.type));assert.deepEqual(a.ledger,b.ledger);
 for(const id of ['dev-absent-topic','dev-closed'])for(const condition of ['A','B','C'])assert.equal(trial(await dev(id),'v5.2',condition).selectedId,null);
});
test('V5.1 source normalization removes only additive registry entries, preserving existing freezes',async()=>{
 for(const path of ['simulator/policy.mjs','simulator/config.mjs']){
  const source=await readFile(new URL('../'+path,import.meta.url),'utf8'),old=withoutV52Registration(path,source);
  assert.notEqual(old,source);assert.ok(!old.includes('v5.2'));assert.notEqual(sha256(withoutV52Registration(path,source+'\n// changed baseline')),sha256(old));
 }
});
test('complete development artifacts verify; duplicate traces and invalid outcomes fail despite refreshed payload hashes',async()=>{
 const result=await validateRecovery({seeds:[301],profiles:['first-result-chooser'],conditions:['A'],recordOrders:['original']});
 const root=await mkdtemp(join(tmpdir(),'searchassist-v52-')),output=join(root,'result');
 const run=()=>spawnSync('python3',['tests/verify-recovery.py',output],{cwd:new URL('..',import.meta.url),encoding:'utf8'});
 const refresh=async path=>{const m=JSON.parse(await readFile(join(output,'manifest.json'),'utf8')),f=m.files.find(f=>f.path===path),b=await readFile(join(output,path));f.bytes=b.length;f.sha256=sha256(b);await writeFile(join(output,'manifest.json'),JSON.stringify(m));};
 try{
  await writeRecoveryValidation(result,{root,output});let check=run();assert.equal(check.status,0,check.stderr+check.stdout);
  const original=await readFile(join(output,'traces.jsonl.gz')),lines=gunzipSync(original).toString().trim().split('\n');
  await writeFile(join(output,'traces.jsonl.gz'),gzipSync(lines.concat(lines[0]).join('\n')+'\n'));await refresh('traces.jsonl.gz');assert.notEqual(run().status,0);
  await writeFile(join(output,'traces.jsonl.gz'),original);await refresh('traces.jsonl.gz');
  const bad=structuredClone(result);bad.rows[0].outcome='invented';
  const v=JSON.parse(await readFile(join(output,'validation.json'),'utf8'));v.rows[0].outcome='invented';await writeFile(join(output,'validation.json'),JSON.stringify(v));await refresh('validation.json');assert.notEqual(run().status,0);
 }finally{await rm(root,{recursive:true,force:true});}
});
