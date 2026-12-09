// Public-action/cost replay; no policy import or policy execution.
import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {createReadStream} from 'node:fs';import {createGunzip} from 'node:zlib';import {createInterface} from 'node:readline';import {join} from 'node:path';
import {taskSets} from '../dist/study.mjs';import {createModelAdapter} from '../simulator/model-adapter.mjs';import {validateConfig,resolveProfile} from '../simulator/v5-4/config.mjs';import {randomUnit} from '../simulator/random.mjs';import {actionCost} from '../simulator/timing.mjs';
const root=process.argv[2],r=JSON.parse(await readFile(join(root,'investigation.json'),'utf8'));
const key=t=>JSON.stringify([t.seed,t.policyVersion,t.variant,t.profile,t.replicate,t.order,t.setRotation,t.taskIndex]);const index=new Map(r.observations.map(t=>[key(t),t])),seen=new Set();
for await(const line of createInterface({input:createReadStream(join(root,'traces.jsonl.gz')).pipe(createGunzip()),crlfDelay:Infinity})){
 const t=JSON.parse(line),k=key(t),row=index.get(k);assert.ok(row&&!seen.has(k));seen.add(k);
 for(const f of ['selectedId','finalQuery','modeledActiveMs','manualRewrites'])assert.equal(t[f],row[f]);
 const run=r.runs.find(x=>x.seed===t.seed&&x.policyVersion===t.policyVersion&&x.variant===t.variant),block=Math.floor((t.taskIndex-1)/4),taskSet=(block+t.setRotation)%3,task=taskSets[taskSet][(t.taskIndex-1)%4];assert.equal(t.prompt,task.prompt);assert.equal(t.initialQuery,task.query);
 const {browser,...modelInput}=run.config,config=validateConfig({...modelInput,runner:'model'}),profile=resolveProfile(config,t.profile),draw=(...keys)=>randomUnit(t.seed,[t.profile,t.replicate-1,t.slot],[taskSet,(t.taskIndex-1)%4],...keys);
 const adapter=createModelAdapter({condition:t.condition,initialQuery:task.query}),occurrences={};let active=0,costIndex=0,selected=null;
 for(const a of t.trace){
  assert.equal(a.modeledAtMs,active);if(a.type==='budget_stop'){assert.equal(a.durationMs,0);continue;}
  let preview=a.type==='acquire_task'?{readingText:task.prompt+' '+task.query,keyCount:0,clicks:0,waits:0}:adapter.preview(a);
  if(t.runner==='browser'&&typeof a.attendedText==='string')preview={...preview,readingText:a.attendedText};
  if(t.runner==='browser'&&a.attendedSuggestion)preview={...preview,readingText:'Did you mean '+a.attendedSuggestion};
  const cost=actionCost(a,preview,config.timing,profile.timeScale,draw,occurrences[a.type]??0);assert.deepEqual(t.ledger[costIndex++],cost);assert.equal(a.durationMs,cost.durationMs);active+=cost.durationMs;
  if(a.type==='acquire_task')continue;assert.equal(a.queryBefore,adapter.observe().query);const result=adapter.execute(a);
  if(t.runner==='model'&&result.card)assert.equal(a.attendedText,result.card.text);
  if(a.type==='submit')selected=adapter.selectionId(a.handle);assert.equal(a.queryAfter,adapter.observe().query);occurrences[a.type]=(occurrences[a.type]??0)+1;
 }
 assert.equal(costIndex,t.ledger.length);assert.equal(active,t.modeledActiveMs);assert.equal(selected,t.selectedId);
}
assert.equal(seen.size,index.size);console.log('Replayed',seen.size,'complete directory action/cost traces. Browser reads use the charged DOM text retained during recorder-verified execution.');
