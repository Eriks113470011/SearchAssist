// Preparation contracts only: no policy, runner, adapter or performance evaluator import.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {search,normalize} from '../dist/engine.mjs';
import {contentWords} from '../simulator/text.mjs';
import {PROFILES,DEFAULT_CONFIG} from '../simulator/config.mjs';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const digest=x=>createHash('sha256').update(x).digest('hex');
const suiteBytes=await read('simulator/recovery-v5-3-cases.json'),suite=JSON.parse(suiteBytes),manifest=JSON.parse(await read('simulator/recovery-v5-3-preparation.json'));
const has=(text,phrase)=>(' '+normalize(text)+' ').includes(' '+normalize(phrase)+' ');
const publicText=r=>[r.title,r.description,...r.tags].join(' ');
const families=['distinguishing-concept','paraphrase-support','title-refinement','budget-workload','abstention-contrast','clear-and-multiple-valid'];
const selectors=['development','evaluation','regression'];
const modes={A:'exact',B:'fuzzy',C:'assist'};

test('V5.3 preparation pins 36 fixtures and 33 intents with disjoint development/evaluation identities',async()=>{
 assert.equal(digest(suiteBytes),'e95631a5bef8aaf561f789e6b4d268e4762d04126571421c01b1de9c0800fc9c');
 assert.equal(suite.format,'searchassist-v5.3-preimplementation-cases');assert.equal(suite.stage,'preimplementation');assert.equal(suite.preparedForPolicy,'v5.3');assert.equal(suite.dataOrigin,'synthetic');assert.equal(suite.calibrationStatus,'uncalibrated');
 assert.equal(suite.cases.length,36);assert.equal(new Set(suite.cases.map(c=>c.id)).size,36);assert.equal(new Set(suite.cases.map(c=>c.intentId)).size,33);
 const allowedCase=['id','intentId','split','family','prompt','query','records','acceptableIds','rationale','checks'].sort(),allowedRecord=['id','title','description','category','tags','aliases'].sort();
 for(const c of suite.cases){
  assert.deepEqual(Object.keys(c).sort(),allowedCase);assert.ok(['development','evaluation'].includes(c.split));assert.ok(families.includes(c.family));
  assert.ok(c.prompt.length>10&&c.prompt.length<=256&&c.query.trim()&&c.query.length<=256&&c.rationale.length>30&&c.checks.length);
  assert.ok(c.records.length>=1&&c.records.length<=24);assert.equal(new Set(c.records.map(r=>r.id)).size,c.records.length);
  assert.equal(new Set(c.acceptableIds).size,c.acceptableIds.length);assert.ok(c.acceptableIds.every(id=>c.records.some(r=>r.id===id)));
  for(const r of c.records){assert.deepEqual(Object.keys(r).sort(),allowedRecord);assert.match(r.id,/^entry-[a-f0-9]{8}$/);assert.ok(r.title&&r.description&&r.category==='Resources');assert.deepEqual(r.tags,[]);assert.deepEqual(r.aliases,[]);assert.ok(!/acceptableIds|rationale|targetId|correct answer/i.test(publicText(r)));}
 }
 for(const family of families){const cs=suite.cases.filter(c=>c.family===family);assert.equal(cs.length,6);assert.equal(cs.filter(c=>c.split==='development').length,2);assert.equal(cs.filter(c=>c.split==='evaluation').length,4);}
 const d=new Set(suite.cases.filter(c=>c.split==='development').map(c=>c.intentId));assert.ok(suite.cases.filter(c=>c.split==='evaluation').every(c=>!d.has(c.intentId)));
 const oldPrompts=new Set();for(const f of manifest.regressionSources)for(const c of JSON.parse(await read(f.path)).cases)oldPrompts.add(normalize(c.prompt));
 assert.ok(suite.cases.every(c=>!oldPrompts.has(normalize(c.prompt))));
 const prompts=new Map();for(const c of suite.cases){const p=normalize(c.prompt);if(prompts.has(p))assert.equal(c.intentId,prompts.get(p));else prompts.set(p,c.intentId);}
 for(const f of manifest.files)assert.equal(digest(await read(f.path)),f.sha256,f.path);
 assert.equal(manifest.policyExecutedOnFreshFixtures,false);assert.equal(manifest.freshFixtures,36);assert.equal(manifest.freshIntents,33);assert.equal(manifest.developmentFixtures,12);assert.equal(manifest.evaluationFixtures,24);
 const frozenBytes=await read('simulator/recovery-v5-2-freeze.json');assert.equal(digest(frozenBytes),manifest.baselineFreezeSha256);assert.deepEqual(manifest.baselineSourceFiles,JSON.parse(frozenBytes).sourceFiles);
});

test('declared missing concepts, paraphrases, denials and valid answer sets have explicit authored public evidence',()=>{
 for(const c of suite.cases)for(const check of c.checks){
  if(check.type==='missing-concept'){
   assert.ok(has(c.prompt,check.term));
   for(const id of check.recordIds){const r=c.records.find(r=>r.id===id);assert.ok(r);assert.ok(!has(publicText(r),check.term));assert.ok(!c.acceptableIds.includes(id));}
   for(const id of c.acceptableIds)assert.ok(has(publicText(c.records.find(r=>r.id===id)),check.term));
   if(c.family==='distinguishing-concept')for(const id of check.recordIds){const visible=new Set(contentWords(publicText(c.records.find(r=>r.id===id))));assert.equal(contentWords(c.prompt).filter(w=>visible.has(w)).length,2);}
  }else if(check.type==='paraphrase'){
   assert.ok(has(c.prompt,check.promptTerm));assert.ok(check.recordIds.every(id=>c.acceptableIds.includes(id)));
   for(const id of check.recordIds){const text=publicText(c.records.find(r=>r.id===id));assert.ok(!has(text,check.promptTerm));assert.ok(has(text,check.evidencePhrase));}
  }else if(check.type==='denial'){
   assert.equal(c.acceptableIds.length,0);for(const id of check.recordIds)assert.ok(has(publicText(c.records.find(r=>r.id===id)),check.evidencePhrase));
  }else if(check.type==='answer-set'){
   assert.ok([1,2].includes(check.count));assert.equal(c.acceptableIds.length,check.count);assert.deepEqual(new Set(c.acceptableIds),new Set(c.records.map(r=>r.id)));
  }
 }
 assert.equal(suite.cases.filter(c=>c.family==='abstention-contrast').length,6);assert.ok(suite.cases.filter(c=>c.family==='abstention-contrast').every(c=>!c.acceptableIds.length));
});

test('offline title probes separate useful rank improvements from redundant queries without executing a policy',()=>{
 for(const c of suite.cases)for(const check of c.checks){
  if(check.type==='original-rank')for(const mode of Object.values(modes)){
   const rs=search(c.records,c.query,{mode});assert.equal(rs.findIndex(m=>c.acceptableIds.includes(m.record.id))+1,check.rank);
  }
  if(check.type!=='title-refinement')continue;
  assert.equal(check.query,c.records.find(r=>r.id===check.sourceRecordId).title);
  const goal=new Set(contentWords(c.prompt)),topics=q=>new Set(contentWords(q).filter(w=>goal.has(w)));
  assert.deepEqual(topics(check.query),topics(c.query));assert.equal(check.addsLiteralGoalTerms,false);
  for(const mode of Object.values(modes))for(const reversed of [false,true]){
   const records=reversed?[...c.records].reverse():c.records,initial=search(records,c.query,{mode}),refined=search(records,check.query,{mode}),ids=rs=>rs.map(m=>m.record.id),rank=rs=>rs.findIndex(m=>c.acceptableIds.includes(m.record.id))+1;
   assert.ok(initial.slice(0,8).some(m=>m.record.title===check.query));
   if(!reversed)assert.equal(rank(initial),check.originalAnswerRank);
   assert.ok(c.acceptableIds.every(id=>refined.some(m=>m.record.id===id)));
   if(check.relation==='useful'){
    assert.equal(rank(refined),check.refinedAnswerRank);assert.ok(rank(refined)<rank(initial));
    if(mode==='exact'){assert.ok(refined.length<initial.length);assert.ok(ids(refined).every(id=>ids(initial).includes(id)));}
    else assert.deepEqual(new Set(ids(refined)),new Set(ids(initial)));
   }else{assert.equal(check.relation,'redundant');assert.deepEqual(ids(refined),ids(initial));if(!reversed)assert.equal(rank(refined),check.refinedAnswerRank);}
  }
 }
});

test('workload variants stay together and planned matrices fix scope without masquerading as executable configs',async()=>{
 const pairs=new Map();for(const c of suite.cases)for(const check of c.checks)if(check.type==='workload-pair'){if(!pairs.has(check.pairId))pairs.set(check.pairId,[]);pairs.get(check.pairId).push({c,check});}
 assert.equal(pairs.size,3);
 for(const [id,pair] of pairs){
  assert.equal(pair.length,2);const short=pair.find(x=>x.check.variant==='short'),long=pair.find(x=>x.check.variant==='long');assert.ok(short&&long);
  for(const field of ['intentId','split','prompt','query','acceptableIds'])assert.deepEqual(short.c[field],long.c[field]);assert.equal(short.c.intentId,id);assert.equal(short.check.padding,'');assert.ok(contentWords(long.check.padding).length>25);
  assert.equal(short.c.records.length,long.c.records.length);
  for(let i=0;i<short.c.records.length;i++){
   const a=short.c.records[i],b=long.c.records[i];assert.deepEqual({...a,description:b.description},b);assert.equal(b.description,a.description+' '+long.check.padding);
   const goal=new Set(contentWords(short.c.prompt)),matches=text=>new Set(contentWords(text).filter(w=>goal.has(w)));assert.deepEqual(matches(publicText(a)),matches(publicText(b)));assert.ok(normalize(b.description).split(' ').length>normalize(a.description).split(' ').length+60);
  }
 }
 let total=0;
 for(const split of selectors){
  const p=JSON.parse(await read(`configs/evaluation-plan-v5-3-${split}.json`));assert.equal(p.format,'searchassist-v5.3-evaluation-plan');assert.equal(p.stage,'preimplementation');assert.equal(p.runner,'model');assert.equal(p.split,split);
  assert.deepEqual(p.plannedPolicyVersions,['v5.2','v5.3']);assert.deepEqual(p.seeds,[401,402,403,404,405]);assert.deepEqual(p.profiles,Object.keys(PROFILES));assert.deepEqual(p.conditions,['A','B','C']);assert.deepEqual(p.recordOrders,['original','reversed']);assert.deepEqual(p.fixedLimits,DEFAULT_CONFIG.limits);
  const count=split==='regression'?manifest.regressionSources.reduce((n,f)=>n+f.fixtures,0):suite.cases.filter(c=>c.split===split).length;
  assert.equal(p.expectedFixtures,count);assert.equal(p.expectedTrialsPerPolicy,count*5*6*3*2);total+=p.expectedTrialsPerPolicy*2;
  assert.ok(!Object.hasOwn(p,'profileOverrides')&&!Object.hasOwn(p,'policyVersions'));
 }
 assert.equal(total,39600);assert.equal(manifest.regressionSources.reduce((n,f)=>n+f.fixtures,0),74);
 for(const f of manifest.regressionSources){const bytes=await read(f.path);assert.equal(digest(bytes),f.sha256);assert.equal(JSON.parse(bytes).cases.length,f.fixtures);}
});
