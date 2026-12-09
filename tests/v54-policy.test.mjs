import test from 'node:test';import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm,readdir} from 'node:fs/promises';import {spawnSync} from 'node:child_process';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {paraphraseSupport} from '../simulator/v5-4/evidence.mjs';
import {simulateTrial as oldTrial} from '../simulator/runner.mjs';import {simulateTrial} from '../simulator/v5-4/runner.mjs';
import {validateConfig,resolveProfile} from '../simulator/v5-4/config.mjs';import {compare,loadCases,validateComparison,assertCandidate} from '../simulator/v5-4/validation.mjs';
import {assertV53Freeze} from '../simulator/recovery-v5-3-validation.mjs';import {writeReport} from '../simulator/v5-4/report.mjs';
import {sha256} from '../simulator/validation.mjs';
const cwd=new URL('..',import.meta.url),read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const dev=async()=>(await loadCases()).cases.filter(c=>c.split==='development');
function run(c,version='v5.4',condition='A'){
 const profile='first-result-chooser',config=validateConfig({policyVersion:version,profiles:[profile],masterSeed:501});
 return simulateTrial({task:{type:c.family,prompt:c.prompt,query:c.query,target:null},condition,config,profile:resolveProfile(config,profile),agentKey:['recovery-v5.4-validation',profile,c.id],taskKey:[c.id],records:c.records});
}
test('positive-description proof requires same-object anchors and rejects denied, wrong-object and merely related evidence',()=>{
 const constraints={serviceTerms:['portable','soil','analyser']};
 const good=paraphraseSupport(constraints,{},'Soil Analyser Resources The soil analyser can be carried by one person between sites.','Soil Analyser');assert.ok(good.positiveParaphrase);assert.equal(good.paraphraseEvidence[0].rule,'carriable');
 for(const text of ['The soil analyser cannot be carried by one person.','The storage case can be carried by one person. The soil analyser is installed on a bench.','The soil analyser has a handle drawn in a photograph.'])assert.equal(paraphraseSupport(constraints,{},text,'Soil Analyser').sufficient,false);
 assert.equal(paraphraseSupport(constraints,{},'Soil Analyser Resources A storage case can be carried by one person.','Soil Analyser').sufficient,false);
});
test('all development controls preserve abstention and select only declared acceptable results',async()=>{
 for(const c of await dev())for(const condition of ['A','B','C']){const t=run(c,'v5.4',condition);assert.ok(c.acceptableIds.length?c.acceptableIds.includes(t.selectedId):t.selectedId===null,c.id+' '+condition+' '+t.termination);if(t.selectedId){const s=t.trace.find(a=>a.type==='submit');assert.ok(s.decisionEvidence.constraints.qualified&&s.decisionEvidence.detailsVerified&&s.decisionEvidence.recoverySupport.sufficient);}}
});
test('local V5.3 runner is action/cost compatible with frozen V5.3 and baseline source bytes remain unchanged',async()=>{
 await assertV53Freeze();
 for(const c of (await dev()).slice(0,8))for(const condition of ['A','B','C']){
  const profile='careful-scanner',config=validateConfig({policyVersion:'v5.3',profiles:[profile],masterSeed:501});const input={task:{type:c.family,prompt:c.prompt,query:c.query,target:null},condition,config,profile:resolveProfile(config,profile),agentKey:['compatibility',c.id],taskKey:[c.id],records:c.records};assert.deepEqual(simulateTrial(input),oldTrial(input));
 }
 // The browser runner differs only in relative imports and its local factory/config.
 const before=await read('simulator/browser-runner.mjs'),expected=before.replaceAll("from './","from '../").replaceAll("from '../dist/","from '../../dist/").replace("from '../policy.mjs'","from './factory.mjs'").replace("from '../config.mjs'","from './config.mjs'").replace("from '../browser-config.mjs'","from './config.mjs'");assert.equal(await read('simulator/v5-4/browser-runner.mjs'),expected);
});
test('evaluator labels and opaque IDs do not affect candidate decisions; no policy imports private search inputs',async()=>{
 const c=(await dev())[0],a=run(c),b=run({...c,acceptableIds:[],declaredConcept:'unrelated annotation',records:c.records.map(r=>({...r,id:'opaque-'+r.id}))});assert.deepEqual(a.trace,b.trace);assert.deepEqual(a.ledger,b.ledger);
 for(const path of ['policy.mjs','evidence.mjs']){const source=(await read('simulator/v5-4/'+path)).replace(/\/\/.*$/gm,'');assert.ok(!/acceptableIds|declaredConcept|publicEvidence|expectedTarget|\.record\.|dist\/|engine|readFile/.test(source));}
});
test('comparison rejects unplanned tuning and incomplete evaluation matrices; new modules parse',async()=>{
 for(const c of [{limits:{}},{profileOverrides:{}},{seeds:[401]},{splits:['evaluation'],conditions:['A']},{policyVersions:['v5.2','v5.4']},{splits:['development','evaluation']}])assert.throws(()=>validateComparison(c));
 for(const name of await readdir(new URL('../simulator/v5-4/',import.meta.url)))if(name.endsWith('.mjs')){const r=spawnSync(process.execPath,['--check','simulator/v5-4/'+name],{cwd,encoding:'utf8'});assert.equal(r.status,0,r.stderr);}
 await assertCandidate();
});
test('development artifacts independently verify and forged proof/outcomes still fail after payload hashes are refreshed',async()=>{
 const r=await compare({seeds:[501],profiles:['first-result-chooser'],conditions:['A'],recordOrders:['original']});const root=await mkdtemp(join(tmpdir(),'v54-dev-')),output=join(root,'result');
 const verify=()=>spawnSync('python3',['tests/verify-v54.py',output],{cwd,encoding:'utf8'});
 try{await writeReport(r,{root,output});const v=verify();assert.equal(v.status,0,v.stderr+v.stdout);
  const m=JSON.parse(await readFile(join(output,'manifest.json'),'utf8')),p=JSON.parse(await readFile(join(output,'validation.json'),'utf8'));p.rows[0].outcome='forged';const bytes=JSON.stringify(p);await writeFile(join(output,'validation.json'),bytes);const f=m.files.find(f=>f.path==='validation.json');f.bytes=Buffer.byteLength(bytes);f.sha256=sha256(bytes);await writeFile(join(output,'manifest.json'),JSON.stringify(m));assert.notEqual(verify().status,0);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('original 32 residual cells are complete historical paired regressions and remain successful',async()=>{
 const r=await compare({splits:['original-residuals']});assert.equal(r.coverageCells.length,32);assert.equal(r.rows.length,64);assert.equal(r.pairs.length,32);assert.equal(r.pairs.filter(p=>p.regressed).length,0);assert.ok(r.rows.every(t=>t.outcome==='correct-selection'));
 const root=await mkdtemp(join(tmpdir(),'v54-original32-')),output=join(root,'result');try{await writeReport(r,{root,output});const v=spawnSync('python3',['tests/verify-v54.py',output],{cwd,encoding:'utf8'});assert.equal(v.status,0,v.stderr+v.stdout);}finally{await rm(root,{recursive:true,force:true});}
});
test('directory comparison retains complete ledgers and independently replays all controlled-task traces',async()=>{
 const {investigate}=await import('../simulator/v5-4/investigate.mjs');
 const r=await investigate({seeds:[201],policyVersions:['v5.3','v5.4'],simulation:{profiles:['first-result-chooser']},variants:['baseline']});
 assert.equal(r.observations.length,432);assert.ok(r.traceArchive.length>0);
 const root=await mkdtemp(join(tmpdir(),'v54-directory-')),output=join(root,'result');try{await writeReport(r,{root,output});const v=spawnSync('python3',['tests/verify-investigation-v54.py',output],{cwd,encoding:'utf8'});assert.equal(v.status,0,v.stderr+v.stdout);assert.match(v.stdout,/Replayed 432 complete directory/);}finally{await rm(root,{recursive:true,force:true});}
});
