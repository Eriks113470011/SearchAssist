import {checkConstraints} from '../simulator/constraints-v5-1.mjs';
// Independent action/observation/cost replay. Deliberately imports no policy.
import assert from 'node:assert/strict';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {readFile as read} from 'node:fs/promises';
import {createGunzip} from 'node:zlib';
import {createInterface} from 'node:readline';
import {join} from 'node:path';
import {createModelAdapter} from '../simulator/model-adapter.mjs';
import {validateConfig,resolveProfile} from '../simulator/v5-4/config.mjs';
import {randomUnit} from '../simulator/random.mjs';
import {actionCost} from '../simulator/timing.mjs';
const root=process.argv[2],report=JSON.parse(await read(join(root,'validation.json'),'utf8'));
const hash=t=>createHash('sha256').update(JSON.stringify({trace:t.trace,ledger:t.ledger})).digest('hex');
for(const s of report.samples)assert.equal(hash(s),s.traceSha256);
const cases=new Map(report.cases.map(c=>[c.id,c]));let count=0;
for await(const line of createInterface({input:createReadStream(join(root,'traces.jsonl.gz')).pipe(createGunzip()),crlfDelay:Infinity})){
  const t=JSON.parse(line);assert.equal(hash(t),t.traceSha256);
  const c=cases.get(t.caseId),config=validateConfig({masterSeed:t.seed,policyVersion:t.policyVersion,profiles:[t.profile]}),profile=resolveProfile(config,t.profile);
  const adapter=createModelAdapter({condition:t.condition,initialQuery:c.query,records:t.recordOrder==='original'?c.records:[...c.records].reverse()});
  const agentKey=[c.split==='original-residuals'?'recovery-validation':c.split==='regression'?'constraint-validation':'recovery-v5.4-validation',t.profile,c.id],taskKey=[c.id];
  const draw=(...keys)=>randomUnit(t.seed,agentKey,taskKey,...keys),occurrences={};let active=0,ledger=0,selected=null,rewrite=0;const attended=new Map();
  for(const a of t.trace){
    assert.equal(a.modeledAtMs,active);
    if(a.type==='budget_stop'){assert.equal(a.durationMs,0);continue;}
    const preview=a.type==='acquire_task'?{readingText:c.prompt+' '+c.query,keyCount:0,clicks:0,waits:0}:adapter.preview(a);
    const cost=actionCost(a,preview,config.timing,profile.timeScale,draw,occurrences[a.type]??0);
    assert.deepEqual(t.ledger[ledger++],cost);assert.equal(a.durationMs,cost.durationMs);active+=cost.durationMs;
    if(a.type==='acquire_task')continue;
    assert.equal(a.queryBefore,adapter.observe().query);
    if(a.type==='rewrite'&&['v5.3','v5.4'].includes(t.policyVersion)){
      rewrite++;const q=a.intendedQuery;let typed=q;
      const slip=q.length>3&&draw('typing-slip',rewrite)<profile.typingErrorRate;
      if(slip){const i=Math.min(q.length-2,Math.floor(draw('slip-position',rewrite)*(q.length-1)));typed=q.slice(0,i)+q[i+1]+q[i]+q.slice(i+2);}
      assert.equal(a.query,typed);assert.equal(a.typingSlip,slip);
    }
    const observation=adapter.execute(a);
    if(observation.card){const c=observation.card,old=attended.get(c.handle)??{};if(c.title)old.title=c.title;old[c.kind]=c.text;attended.set(c.handle,old);}
    for(const e of [a.decisionEvidence,a.evidenceAfter].filter(Boolean)){
      const paid=attended.get(e.handle);if(!paid?.card)continue;
      const summary=checkConstraints(c.prompt,paid.card,{title:paid.title??''}),detail=e.detailsVerified?checkConstraints(c.prompt,paid.details,{title:paid.title??''}):null;
      assert.ok(!e.detailsVerified||paid.details);
      assert.deepEqual(e.constraints,{...summary,detailCheck:detail,qualified:summary.qualified&&(!detail||detail.qualified),reason:detail&&!detail.qualified?'detail-'+detail.reason:summary.reason});
    }
    if(observation.card)assert.equal(a.attendedText,observation.card.text);
    else assert.equal(a.attendedText,undefined);
    if(observation.suggestion)assert.equal(a.attendedSuggestion,observation.suggestion.query);
    if(a.type==='submit')selected=adapter.selectionId(a.handle);
    assert.equal(a.queryAfter,adapter.observe().query);occurrences[a.type]=(occurrences[a.type]??0)+1;
  }
  assert.equal(ledger,t.ledger.length);assert.equal(active,t.modeledActiveMs);assert.equal(selected,t.selectedId);assert.equal(adapter.observe().query,t.finalQuery);count++;
}
process.stdout.write(`Replayed ${count} complete action/observation/cost traces without importing a policy.\n`);
