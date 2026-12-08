import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {gzipSync,gunzipSync} from 'node:zlib';
import {auditRecovery,validateRecoveryAuditConfig} from '../simulator/recovery-audit.mjs';
import {diagnosticTrial} from '../simulator/recovery-audit-trial.mjs';
import {writeRecoveryAudit,recoveryAuditPayloads} from '../simulator/recovery-audit-report.mjs';
import {sha256} from '../simulator/validation.mjs';
import {validateConfig,resolveProfile} from '../simulator/config.mjs';
let cached;const full=()=>cached??=auditRecovery();
test('audit options cannot retune the frozen matrix, production policy or diagnostic controls',()=>{
 assert.deepEqual(validateRecoveryAuditConfig(),{format:'searchassist-recovery-audit-config',schemaVersion:1});
 for(const input of [{policyVersion:'v5.3'},{seeds:[301]},{profiles:['careful-scanner']},{limits:{}},{requireComplete:true},{schemaVersion:2}])assert.throws(()=>validateRecoveryAuditConfig(input));
});
test('the complete V5.2 comparator grid and all 32 residual trace/cost ledgers match the archived main run',async()=>{
 const r=await full();assert.equal(r.summary.baselineTrials,6480);assert.equal(r.summary.v52Trials,3240);assert.equal(r.failures.length,32);assert.equal(r.traces.length,128);assert.equal(r.summary.controlTrials,96);
 assert.equal(sha256(JSON.stringify(r.baselineRows)),r.reference.allRowsSha256);assert.ok(r.failures.every(f=>f.baselineParity));
 assert.equal(r.failures.filter(f=>f.outcome==='wrong-selection').length,30);assert.equal(r.failures.filter(f=>f.termination==='time-budget').length,2);
});
test('complete-evidence abstention is distinguished from retrieval; the inspection comparison changes only scanLimit',async()=>{
 const r=await full();
 for(const f of r.failures.filter(f=>f.outcome==='wrong-selection')){
  assert.equal(f.diagnostic.targetInspected,false);assert.deepEqual(f.diagnostic.missingServiceTerms,['specimen']);assert.equal(f.diagnostic.queries[0].acceptableRanks[0].rank,6);
  const guard=f.controls.find(c=>c.name==='require-complete-only'),scan=f.controls.find(c=>c.name==='inspect-two-more-only'),both=f.controls.find(c=>c.name==='complete-and-inspect-two-more');
  assert.equal(guard.outcome,'answerable-skip');assert.equal(guard.interventions.length,1);assert.deepEqual(guard.profileOverride,{});assert.deepEqual(guard.limitsOverride,{});
  assert.equal(scan.outcome,'correct-selection');assert.equal(both.outcome,'correct-selection');assert.equal(scan.cardReads,6);assert.equal(scan.profileOverride.scanLimit,f.diagnostic.configuredScanLimit+2);assert.deepEqual(scan.limitsOverride,{});
 }
});
test('both budget stops are at an uncharged submit; a public rewrite replacement recovers within the original budget',async()=>{
 const r=await full(),fs=r.failures.filter(f=>f.termination==='time-budget');assert.deepEqual(fs.map(f=>f.diagnostic.budgetProposal.shortfallMs),[1118,2130]);
 for(const f of fs){
  const p=f.diagnostic.budgetProposal,baseline=r.traces.find(t=>t.id===f.id&&t.control==='baseline');assert.equal(p.action.type,'submit');assert.equal(p.elapsedMs,f.modeledActiveMs);assert.equal(baseline.trace.at(-1).durationMs,0);
  assert.ok(!baseline.ledger.some(c=>c.type==='submit'));
  const extension=f.controls.find(c=>c.name==='time-plus-5000-only'),replacement=f.controls.find(c=>c.name==='replace-uninformative-title-only');
  assert.equal(extension.outcome,'correct-selection');assert.equal(extension.modeledActiveMs,p.projectedActiveMs);assert.deepEqual(extension.limitsOverride,{maxModeledActiveMs:125000});
  const more=r.traces.find(t=>t.id===f.id&&t.control===extension.name);assert.deepEqual(more.trace.slice(0,-1),baseline.trace.slice(0,-1));
  assert.equal(replacement.outcome,'correct-selection');assert.ok(replacement.modeledActiveMs<120000);assert.equal(replacement.cardReads,9);assert.deepEqual(replacement.limitsOverride,{});
  assert.equal(replacement.interventions[0].replacement,'mineral');assert.equal(f.diagnostic.queries[1].sameResultOrderAsPrevious,true);
 }
});
test('diagnostic action interventions cannot import evaluator data; changing opaque IDs leaves public actions and costs identical',async()=>{
 const source=await readFile(new URL('../simulator/recovery-audit-driver.mjs',import.meta.url),'utf8');
 const imports=[...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map(m=>m[1]);assert.deepEqual(imports,['./policy-v5-2.mjs','./recovery-v5-2.mjs','./relevance.mjs','./text.mjs']);
 assert.ok(!/acceptableIds|expectedTarget|targetId|\.record\.|dist\/|engine|sessionStorage/.test(source.replace(/\/\/.*$/gm,'')));
 const r=await full(),f=r.failures.find(f=>f.termination==='time-budget'),c=r.cases.find(c=>c.id===f.caseId),config=validateConfig({masterSeed:f.seed,policyVersion:'v5.2',profiles:[f.profile]});
 const args={task:{type:c.family,prompt:c.prompt,query:c.query,target:null},condition:f.condition,profile:resolveProfile(config,f.profile),config,agentKey:['recovery-validation',f.profile,c.id],taskKey:[c.id],records:c.records,intervention:{replaceUninformativeTitle:true}};
 const a=diagnosticTrial(args),b=diagnosticTrial({...args,task:{...args.task,target:'hidden-does-not-matter'},records:c.records.map(x=>({...x,id:'opaque-'+x.id}))});
 assert.deepEqual(a.trace,b.trace);assert.deepEqual(a.ledger,b.ledger);assert.deepEqual(a.interventions,b.interventions);assert.equal(b.selectedId,'opaque-'+a.selectedId);
});
test('audit reports verify all traces and reject duplicated controls or altered blocked costs even after refreshing payload hashes',async()=>{
 const r=await full(),root=await mkdtemp(join(tmpdir(),'v52-audit-')),output=join(root,'result');
 const verify=()=>spawnSync('python3',['tests/verify-recovery-audit.py',output],{cwd:new URL('..',import.meta.url),encoding:'utf8'});
 const refresh=async name=>{const m=JSON.parse(await readFile(join(output,'manifest.json'),'utf8')),b=await readFile(join(output,name)),f=m.files.find(f=>f.path===name);f.bytes=b.length;f.sha256=sha256(b);await writeFile(join(output,'manifest.json'),JSON.stringify(m));};
 try{
  await writeRecoveryAudit(r,{root,output});const good=verify();assert.equal(good.status,0,good.stdout+good.stderr);
  const gz=await readFile(join(output,'traces.jsonl.gz')),lines=gunzipSync(gz).toString().trim().split('\n');await writeFile(join(output,'traces.jsonl.gz'),gzipSync(lines.concat(lines[0]).join('\n')+'\n'));await refresh('traces.jsonl.gz');assert.notEqual(verify().status,0);
  await writeFile(join(output,'traces.jsonl.gz'),gz);await refresh('traces.jsonl.gz');
  const t=lines.map(x=>JSON.parse(x)),stopped=t.find(t=>t.control==='baseline'&&t.budgetProposal);stopped.budgetProposal.cost.durationMs++;await writeFile(join(output,'traces.jsonl.gz'),gzipSync(t.map(x=>JSON.stringify(x)).join('\n')+'\n'));await refresh('traces.jsonl.gz');assert.notEqual(verify().status,0);
  const x=structuredClone(r);x.failures[0].prompt='<script>alert(1)</script>';const html=recoveryAuditPayloads(x).get('report.html');assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>alert'));
 }finally{await rm(root,{recursive:true,force:true});}
});
