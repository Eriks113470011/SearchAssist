// Independent action/observation/cost replay. No policy or intervention driver import.
import assert from 'node:assert/strict';
import {readFile,createReadStream} from 'node:fs';
import {readFile as read} from 'node:fs/promises';
import {createGunzip} from 'node:zlib';
import {createInterface} from 'node:readline';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {createModelAdapter} from '../simulator/model-adapter.mjs';
import {validateConfig,resolveProfile} from '../simulator/config.mjs';
import {randomUnit} from '../simulator/random.mjs';
import {actionCost} from '../simulator/timing.mjs';
import {scoreEvidence} from '../simulator/relevance.mjs';
import {contentWords} from '../simulator/text.mjs';
import {copiedPromptQueries} from '../simulator/recovery-v5-2.mjs';
import {search} from '../dist/engine.mjs';
const root=process.argv[2],audit=JSON.parse(await read(join(root,'audit.json'),'utf8'));
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
assert.equal(hash(audit.baselineRows),audit.reference.allRowsSha256);
assert.equal(hash(audit.baselineRows.filter(t=>t.policyVersion==='v5.2')),audit.reference.v52RowsSha256);
const cases=new Map(audit.cases.map(c=>[c.id,c])),failures=new Map(audit.failures.map(f=>[f.id,f]));let count=0;
for await(const line of createInterface({input:createReadStream(join(root,'traces.jsonl.gz')).pipe(createGunzip()),crlfDelay:Infinity})){
 const t=JSON.parse(line),f=failures.get(t.id),c=cases.get(f.caseId),row=t.control==='baseline'?f:f.controls.find(x=>x.name===t.control);
 assert.equal(hash({trace:t.trace,ledger:t.ledger}),row.traceSha256);
 const config=validateConfig(t.config),profile=resolveProfile(config,f.profile),records=f.recordOrder==='original'?c.records:[...c.records].reverse();
 const adapter=createModelAdapter({condition:f.condition,initialQuery:c.query,records}),draw=(...keys)=>randomUnit(f.seed,['recovery-validation',f.profile,c.id],[c.id],...keys),occurrences={};
 let active=0,ledger=0,selected=null,rewrites=0,eventCount=0;const issued=new Set([c.query.toLowerCase()]);
 const topicTerms=new Set(scoreEvidence(c.prompt,'').topicTerms),topicSet=q=>contentWords(q).filter(x=>topicTerms.has(x)).sort().join('|');
 for(const a of t.trace){
  assert.equal(a.modeledAtMs,active);
  if(a.type==='budget_stop'){
   const p=t.budgetProposal;assert.ok(p);assert.equal(p.action.type,a.attemptedAction);
   const cost=actionCost(p.action,adapter.preview(p.action),config.timing,profile.timeScale,draw,occurrences[p.action.type]??0);
   assert.deepEqual(p.cost,cost);assert.equal(p.elapsedMs,active);assert.equal(p.projectedActiveMs,active+cost.durationMs);assert.equal(p.shortfallMs,p.projectedActiveMs-config.limits.maxModeledActiveMs);assert.ok(p.shortfallMs>0);continue;
  }
  const preview=a.type==='acquire_task'?{readingText:c.prompt+' '+c.query,keyCount:0,clicks:0,waits:0}:adapter.preview(a);
  const cost=actionCost(a,preview,config.timing,profile.timeScale,draw,occurrences[a.type]??0);
  assert.deepEqual(cost,t.ledger[ledger++]);assert.equal(a.durationMs,cost.durationMs);active+=cost.durationMs;
  if(a.type==='acquire_task')continue;
  assert.equal(a.queryBefore,adapter.observe().query);issued.add(a.queryBefore.toLowerCase());
  if(a.type==='rewrite'){
   rewrites++;const q=a.intendedQuery;let typed=q;const slip=q.length>3&&draw('typing-slip',rewrites)<profile.typingErrorRate;
   if(slip){const i=Math.min(q.length-2,Math.floor(draw('slip-position',rewrites)*(q.length-1)));typed=q.slice(0,i)+q[i+1]+q[i]+q.slice(i+2);}
   assert.equal(a.query,typed);assert.equal(a.typingSlip,slip);
   if(a.diagnosticReplacement){
    const event=t.interventions[eventCount++];assert.equal(event.kind,'public-prompt-replacement');assert.equal(event.epoch,Number(/^e(\d+)-/.exec(t.trace.find(x=>x.type==='read_card'&&x.queryBefore===a.queryBefore).handle)[1]));
    assert.equal(event.observedQuery,a.queryBefore);assert.equal(event.proposedAction.reason,'Refine using an attended eligible title.');assert.equal(topicSet(event.proposedAction.intendedQuery),topicSet(a.queryBefore));
    const expected=copiedPromptQueries(c.prompt,c.query).find(q=>!issued.has(q.toLowerCase())&&topicSet(q)!==topicSet(a.queryBefore));
    assert.equal(event.replacement,expected);assert.equal(a.intendedQuery,expected);assert.equal(event.typed,a.query);assert.equal(event.typingSlip,a.typingSlip);
   }
   issued.add(a.query.toLowerCase());
  }
  if(a.type==='close_details'&&a.reason.startsWith('Diagnostic guard')){
   const event=t.interventions[eventCount++];assert.equal(event.kind,'incomplete-submission-veto');assert.equal(event.proposedAction.type,'submit');assert.equal(event.evidence.recoverySupport.complete,false);assert.equal(event.evidence.detailsVerified,true);assert.equal(adapter.observe().openDetail,event.handle);
  }
  const observed=adapter.execute(a);assert.equal(a.queryAfter,adapter.observe().query);
  if(observed.card)assert.equal(a.attendedText,observed.card.text);else assert.equal(a.attendedText,undefined);
  if(observed.suggestion)assert.equal(a.attendedSuggestion,observed.suggestion.query);
  if(a.type==='submit')selected=adapter.selectionId(a.handle);occurrences[a.type]=(occurrences[a.type]??0)+1;
 }
 assert.equal(eventCount,t.interventions.length);assert.equal(ledger,t.ledger.length);assert.equal(active,row.modeledActiveMs);assert.equal(selected,row.selectedId);assert.equal(adapter.observe().query,row.finalQuery);
 if(t.control==='baseline'){
  const qmap=new Map();let previous=null;
  for(const q of f.diagnostic.queries){
   const matches=search(records,q.query,{mode:{A:'exact',B:'fuzzy',C:'assist'}[f.condition],category:'All categories',field:'all',related:true});
   const results=matches.map((m,i)=>({id:m.record.id,title:m.record.title,rank:i+1}));assert.deepEqual(q.results,results);assert.equal(q.resultCount,results.length);
   assert.deepEqual(q.acceptableRanks,c.acceptableIds.map(id=>({id,rank:results.findIndex(r=>r.id===id)+1||null})));
   if(previous)assert.equal(q.sameResultOrderAsPrevious,JSON.stringify(results.map(r=>r.id))===JSON.stringify(previous.map(r=>r.id)));
   previous=results;qmap.set(q.query,q);
  }
  const expected=t.trace.filter(a=>a.attendedText&&a.handle).map(a=>{const rank=Number(/^e\d+-r(\d+)$/.exec(a.handle)[1])+1,r=qmap.get(a.queryBefore).results[rank-1];return {type:a.type,query:a.queryBefore,handle:a.handle,rank,recordId:r.id,acceptable:c.acceptableIds.includes(r.id),attendedText:a.attendedText,evidence:a.evidenceAfter};});
  assert.deepEqual(f.diagnostic.inspections,expected);assert.deepEqual(f.diagnostic.budgetProposal,t.budgetProposal);
 }
 count++;
}
assert.equal(count,128);process.stdout.write(`Independently replayed ${count} baseline/control traces, all proposed costs and evaluator-only query diagnostics.\n`);
