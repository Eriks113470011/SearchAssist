import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {gzipSync,gunzipSync} from 'node:zlib';
import {distinguishingSupport,recoveryProposals,normalizeQuery} from '../simulator/recovery-v5-3.mjs';
import {withoutV53Registration} from '../simulator/frozen-v5-3.mjs';
import {assertRecoveryCandidate} from '../simulator/recovery-validation.mjs';
import {validateConfig,resolveProfile} from '../simulator/config.mjs';
import {simulateTrial} from '../simulator/runner.mjs';
import {createPolicyV53} from '../simulator/policy-v5-3.mjs';
import {createModelAdapter} from '../simulator/model-adapter.mjs';
import {loadV53Cases,validateV53,validateV53Config,assertV53Freeze} from '../simulator/recovery-v5-3-validation.mjs';
import {writeRecoveryValidation} from '../simulator/recovery-v5-3-report.mjs';
import {sha256} from '../simulator/validation.mjs';
const dev=async id=>(await loadV53Cases()).cases.find(c=>c.id===id&&c.split==='development');
function run(c,version='v5.3',condition='A'){
 const profile='first-result-chooser',config=validateConfig({masterSeed:401,profiles:[profile],policyVersion:version});
 return simulateTrial({task:{type:c.family,prompt:c.prompt,query:c.query,target:null},condition,profile:resolveProfile(config,profile),config,agentKey:['recovery-v5.3-validation',profile,c.id],taskKey:[c.id],records:c.records});
}
test('V5.3 rejects an unresolved two-of-three service match without blanket all-word matching',()=>{
 const c={serviceTerms:['cobalt','sheet','repair']};
 assert.equal(distinguishingSupport(c,{},'Cobalt container repair','').sufficient,false);
 assert.equal(distinguishingSupport(c,{},'Cobalt sheet repair','').sufficient,true);
 const p={serviceTerms:['beginner','pottery','safety','instruction']};
 const supported=distinguishingSupport(p,{},'Introductory pottery safety instruction','');assert.equal(supported.paraphraseAllowance,true);assert.equal(supported.sufficient,true);
 // A rewritten title does not create the starting-query identity cue.
 assert.equal(distinguishingSupport(c,{},'Cobalt Repair Cobalt container repair','Cobalt Repair').sufficient,false);
});
test('proposal history normalizes equivalent queries and retains paid title phrases without novel goal terms',()=>{
 const candidates=[{title:'Microscopy Request',cardText:'Microscopy galleries'},{title:'Microscopy Review',cardText:'Microscopy displays'}];
 const p=recoveryProposals('Find petrology core microscopy.','microscopy','microscopy',candidates,new Set(['microscopy','petrology','core']));
 assert.ok(p.some(q=>q.query==='Microscopy Request'&&q.titleQuery));assert.equal(normalizeQuery('  Microscopy-Request! '),'microscopy request');
 const tried=new Set(p.map(q=>normalizeQuery(q.query)));assert.deepEqual(recoveryProposals('Find petrology core microscopy.','microscopy','microscopy',candidates,new Set([...tried,'microscopy','petrology','core'])),[]);
 const uniform=candidates.map(c=>({...c,title:'Microscopy Request'}));assert.ok(recoveryProposals('Find petrology core microscopy.','microscopy','microscopy',uniform,new Set(['microscopy'])).every(q=>!q.titleQuery));
});
test('development contrasts recover later evidence and preserve clear, paraphrase and multiple-valid cases',async()=>{
 for(const id of ['v53-dev-substrate','v53-dev-battery','v53-dev-glass','v53-dev-violin','v53-dev-clear-wheel','v53-dev-multiple-stencil']){
  const c=await dev(id);for(const condition of ['A','B','C']){const t=run(c,'v5.3',condition);assert.ok(c.acceptableIds.includes(t.selectedId),id+' '+condition+' '+t.termination);const s=t.trace.find(a=>a.type==='submit');assert.ok(s.decisionEvidence.detailsVerified&&s.decisionEvidence.recoverySupport.sufficient);assert.ok(t.ledger.some(a=>a.type==='read_details'&&a.readingMs>0));}
 }
 for(const id of ['v53-dev-missing-mold','v53-dev-closed-press'])assert.equal(run(await dev(id)).selectedId,null);
});
test('public decisions are invariant to opaque IDs and neither candidate module imports evaluator or search data',async()=>{
 const c=await dev('v53-dev-substrate'),a=run(c),b=run({...c,acceptableIds:[],records:c.records.map(r=>({...r,id:'changed-'+r.id}))});
 assert.deepEqual(a.trace,b.trace);assert.deepEqual(a.ledger,b.ledger);assert.equal(b.selectedId,'changed-'+a.selectedId);
 for(const path of ['policy-v5-3.mjs','recovery-v5-3.mjs']){
  const s=(await readFile(new URL('../simulator/'+path,import.meta.url),'utf8')).replace(/\/\/.*$/gm,'');assert.ok(!/acceptableIds|expectedTarget|targetId|dist\/|engine|\.record\.|readFile|validation|v53-dev|v53-eval/.test(s));
 }
});
test('V5.2 freezes permit only exact additive V5.3 registration and reject baseline mutations',async()=>{
 await assertRecoveryCandidate();
 const freeze=JSON.parse(await readFile(new URL('../simulator/recovery-v5-2-freeze.json',import.meta.url),'utf8'));
 for(const f of freeze.sourceFiles){const bytes=await readFile(new URL('../'+f.path,import.meta.url),'utf8');assert.equal(sha256(withoutV53Registration(f.path,bytes)),f.sha256);assert.notEqual(sha256(withoutV53Registration(f.path,bytes+'\n// baseline mutation')),f.sha256);}
});
test('V5.3 evaluation refuses tuning fields and partial matrices; dependency freeze remains verifiable',async()=>{
 for(const bad of [{limits:{}},{profileOverrides:{}},{caseIds:['anything']},{policyVersions:['v4','v5.3']},{seeds:[401,401]},{splits:['development','evaluation']},{splits:['evaluation'],seeds:[401]}])assert.throws(()=>validateV53Config(bad));
 const freeze=await assertV53Freeze();assert.equal(freeze.preparationCommit,'6c92ab21c00c0b2cc18f9dc890119dcd1d96791d');
 // This test never calls the evaluation runner. Development does not read labels before terminal decisions.
 assert.deepEqual(validateV53Config().splits,['development']);
});
test('V5.3 development artifacts independently replay; duplicate archives and forged costs fail verification',async()=>{
 const r=await validateV53({seeds:[401],profiles:['first-result-chooser'],conditions:['A'],recordOrders:['original']});
 assert.equal(r.rows.length,24);assert.equal(r.pairs.length,12);assert.ok(r.cases.every(c=>c.split==='development'));
 const root=await mkdtemp(join(tmpdir(),'searchassist-v53-')),output=join(root,'result');
 const verify=()=>spawnSync('python3',['tests/verify-recovery-v5-3.py',output],{cwd:new URL('..',import.meta.url),encoding:'utf8'});
 const refresh=async path=>{const m=JSON.parse(await readFile(join(output,'manifest.json'),'utf8')),f=m.files.find(f=>f.path===path),b=await readFile(join(output,path));f.bytes=b.length;f.sha256=sha256(b);await writeFile(join(output,'manifest.json'),JSON.stringify(m));};
 try{
  await writeRecoveryValidation(r,{root,output});let v=verify();assert.equal(v.status,0,v.stderr+v.stdout);
  const archive=await readFile(join(output,'traces.jsonl.gz')),lines=gunzipSync(archive).toString().trim().split('\n');
  await writeFile(join(output,'traces.jsonl.gz'),gzipSync(lines.concat(lines[0]).join('\n')+'\n'));await refresh('traces.jsonl.gz');assert.notEqual(verify().status,0);
  const first=JSON.parse(lines[0]);first.ledger[0].decisionMs++;lines[0]=JSON.stringify(first);
  await writeFile(join(output,'traces.jsonl.gz'),gzipSync(lines.join('\n')+'\n'));await refresh('traces.jsonl.gz');assert.notEqual(verify().status,0);
 }finally{await rm(root,{recursive:true,force:true});}
});

test('V5.3 pays recovery work and permits one observed typing mismatch correction without outcome feedback',async()=>{
 const c=await dev('v53-dev-battery'),adapter=createModelAdapter({condition:'A',initialQuery:c.query,records:c.records});
 const config=validateConfig({profiles:['first-result-chooser']}),profile={...resolveProfile(config,'first-result-chooser'),typingErrorRate:.5};
 const draw=(kind,n)=>kind==='typing-slip'?(n===1?0:.99):.5;
 const p=createPolicyV53(c.prompt,c.query,profile,draw),actions=[];
 for(let i=0;i<24;i++){const a=p.decide(adapter.observe(),config.limits);actions.push(a);p.receive(adapter.execute(a));if(['submit','skip'].includes(a.type))break;}
 const rewrites=actions.filter(a=>a.type==='rewrite');assert.ok(rewrites.length>=2&&rewrites.length<=4);assert.ok(rewrites[0].typingSlip);assert.ok(rewrites[1].correctionAttempt);assert.equal(rewrites[1].intendedQuery,rewrites[0].intendedQuery);assert.equal(rewrites[1].correctsQuery,rewrites[0].query);
 assert.equal(actions.at(-1).type,'submit');assert.ok(c.acceptableIds.includes(adapter.selectionId(actions.at(-1).handle)));
});
test('long development workloads keep all real reading charges and any budget stop in the outcome',async()=>{
 const c=await dev('v53-work-embroidery-long'),t=run(c);
 assert.equal(t.ledger.reduce((n,a)=>n+a.durationMs,0),t.modeledActiveMs);assert.ok(t.modeledActiveMs<=120000);assert.ok(t.actions<=24&&t.manualRewrites<=4);
 const reads=t.ledger.filter(a=>a.type==='read_card');assert.ok(reads.length&&reads.every(a=>a.readWords>60&&a.readingMs>0));
 if(t.selectedId!==null)assert.ok(t.trace.find(a=>a.type==='submit').decisionEvidence.detailsVerified);
 else assert.ok(['time-budget','action-budget','agent-skip'].includes(t.termination));
});
test('a paid title can supply a distinguishing concept absent from the description',()=>{
 const c={id:'title-evidence-control',family:'mechanism',prompt:'Find library journal articles.',query:'library',records:[{id:'entry-a',title:'Library Hours',description:'Opening times and study spaces.',category:'Resources',tags:[],aliases:[]},{id:'entry-b',title:'Library Journal Articles',description:'Search journal articles and publications.',category:'Resources',tags:[],aliases:[]}],acceptableIds:['entry-b']};
 for(const condition of ['A','B','C'])assert.equal(run(c,'v5.3',condition).selectedId,'entry-b');
});
test('existing starting-query identity and generic provision verbs remain alternate public support',()=>{
 assert.ok(distinguishingSupport({serviceTerms:['city','five','boroughs']},{queryCue:'attended-title-initials'},'New York City information','New York City').sufficient);
 const c=distinguishingSupport({serviceTerms:['cafe','serving','coffee']},{},'Cafe coffee and food','Cafe');assert.ok(c.sufficient);assert.deepEqual(c.terms,['cafe','coffee']);
 assert.equal(distinguishingSupport({serviceTerms:['ceramic','mold','repair']},{},'Ceramic tile repair','').sufficient,false);
});
test('reused regression export preserves all 74 historical cases and independently verifies their order',async()=>{
 const r=await validateV53({splits:['regression'],seeds:[401],profiles:['first-result-chooser'],conditions:['A'],recordOrders:['original']});
 assert.equal(r.cases.length,74);assert.equal(r.rows.length,148);assert.ok(r.cases.every(c=>c.split==='regression'));
 const root=await mkdtemp(join(tmpdir(),'searchassist-v53-regression-')),output=join(root,'result');
 try{await writeRecoveryValidation(r,{root,output});const v=spawnSync('python3',['tests/verify-recovery-v5-3.py',output],{cwd:new URL('..',import.meta.url),encoding:'utf8'});assert.equal(v.status,0,v.stderr+v.stdout);}
 finally{await rm(root,{recursive:true,force:true});}
});
