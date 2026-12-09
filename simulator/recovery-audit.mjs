import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createGunzip} from 'node:zlib';
import {Readable} from 'node:stream';
import {createInterface} from 'node:readline';
import {validateRecovery,assertRecoveryBaseline,assertRecoveryCandidate,accepted} from './recovery-validation.mjs';
import {validateConfig,resolveProfile} from './config.mjs';
import {simulateTrial} from './runner.mjs';
import {diagnosticTrial} from './recovery-audit-trial.mjs';
import {MAX_EXTRA_INSPECTIONS} from './policy-v5-2.mjs';
import {classifySelection,sha256} from './validation.mjs';
import {search} from '../dist/engine.mjs';

export const RECOVERY_AUDIT_VERSION='frozen-v5.2-residual-mechanisms-v1';
export const REFERENCE_SHA256='88bb71afe1aebd9858576f6251abb7998a67b337f4dc8578778a9266942471ac';
export const cellKey=t=>JSON.stringify([t.seed,t.profile,t.caseId,t.condition,t.recordOrder]);
export function validateRecoveryAuditConfig(input={}) {
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['format','schemaVersion'].includes(k)))throw new Error('Unknown audit fields; the reference matrix and diagnostic definitions are fixed.');
  const c={format:'searchassist-recovery-audit-config',schemaVersion:1,...input};
  if(c.format!=='searchassist-recovery-audit-config'||c.schemaVersion!==1)throw new Error('Unsupported recovery audit format.');
  return c;
}
export async function loadRecoveryAuditReference() {
  const bytes=await readFile(new URL('../tests/fixtures/recovery-v5-2-audit-reference.json',import.meta.url));
  if(sha256(bytes)!==REFERENCE_SHA256)throw new Error('Captured V5.2 reference changed.');
  const r=JSON.parse(bytes);assert.equal(r.failures.length,32);return r;
}
const evidence=t=>({trace:t.trace,ledger:t.ledger});
const compact=(t,ids)=>({outcome:classifySelection(t.selectedId,ids),selectedId:t.selectedId,termination:t.termination,finalQuery:t.finalQuery,
  modeledActiveMs:t.modeledActiveMs,actions:t.actions,manualRewrites:t.manualRewrites,cardReads:t.cardReads,detailReads:t.detailReads,traceSha256:sha256(JSON.stringify(evidence(t)))});
function replay(query,condition,records,ids) {
  const matches=search(records,query,{mode:{A:'exact',B:'fuzzy',C:'assist'}[condition],category:'All categories',field:'all',related:true});
  return {query,resultCount:matches.length,results:matches.map((m,i)=>({id:m.record.id,title:m.record.title,rank:i+1})),acceptableRanks:ids.map(id=>({id,rank:matches.findIndex(m=>m.record.id===id)+1||null}))};
}
function diagnostics(meta,c,t,profile,records) {
  // These evaluator-only engine replays run after terminal execution. Their IDs,
  // ranks and correctness are never sent back to a baseline/control policy.
  const queries=[...new Set([c.query,...t.trace.map(a=>a.queryAfter).filter(q=>typeof q==='string')])].map(q=>replay(q,meta.condition,records,c.acceptableIds));
  for(let i=1;i<queries.length;i++)queries[i].sameResultOrderAsPrevious=JSON.stringify(queries[i].results.map(r=>r.id))===JSON.stringify(queries[i-1].results.map(r=>r.id));
  const inspections=t.trace.filter(a=>a.attendedText&&a.handle).map(a=>{
    const q=queries.find(q=>q.query===a.queryBefore),rank=Number(/^e\d+-r(\d+)$/.exec(a.handle)[1])+1,r=q.results[rank-1];assert.ok(r);
    return {type:a.type,query:a.queryBefore,handle:a.handle,rank,recordId:r.id,acceptable:c.acceptableIds.includes(r.id),attendedText:a.attendedText,evidence:a.evidenceAfter};
  });
  const submission=t.trace.find(a=>a.type==='submit')?.decisionEvidence??null;
  const missingServiceTerms=submission?.recoverySupport.terms.filter(x=>!submission.recoverySupport.matched.includes(x))??[];
  return {basis:'Post-terminal engine replay and charged model observations; not browser visibility or human attention.',queries,inspections,
    targetReturned:queries.some(q=>q.acceptableRanks.some(x=>x.rank!==null)),targetInspected:inspections.some(x=>x.acceptable),
    configuredScanLimit:profile.scanLimit,extraInspectionAllowance:MAX_EXTRA_INSPECTIONS,initialInspectionBound:profile.scanLimit+MAX_EXTRA_INSPECTIONS,
    submission,missingServiceTerms,budgetProposal:t.budgetProposal};
}
export async function auditRecovery(input={}, {onProgress=()=>{}}={}) {
  const config=validateRecoveryAuditConfig(input);await assertRecoveryBaseline();await assertRecoveryCandidate();const reference=await loadRecoveryAuditReference();
  const baseline=await validateRecovery(reference.config,{onProgress:p=>onProgress({phase:'baseline',...p})});
  assert.equal(sha256(JSON.stringify(baseline.rows)),reference.allRowsSha256,'Full frozen comparator grid differs from the archived main artifact.');
  const v52=baseline.rows.filter(t=>t.policyVersion==='v5.2');assert.equal(sha256(JSON.stringify(v52)),reference.v52RowsSha256);
  assert.deepEqual(baseline.summaries.overall,reference.summaries);
  const residualRows=v52.filter(t=>!accepted(t.outcome));assert.deepEqual(residualRows,reference.failures);
  const wanted=new Set(residualRows.map(cellKey)),archivedTraces=new Map();
  for await(const line of createInterface({input:Readable.from([baseline.traceArchive]).pipe(createGunzip()),crlfDelay:Infinity})){
    const t=JSON.parse(line);if(t.policyVersion==='v5.2'&&wanted.has(cellKey(t)))archivedTraces.set(cellKey(t),t);
  }
  assert.equal(archivedTraces.size,32);
  const cases=new Map(baseline.cases.map(c=>[c.id,c])),failures=[],traces=[];
  for(const meta of residualRows){
    onProgress({phase:'controls',...Object.fromEntries(['seed','profile','caseId','condition'].map(k=>[k,meta[k]]))});
    const c=cases.get(meta.caseId),cfg=validateConfig({masterSeed:meta.seed,policyVersion:'v5.2',profiles:[meta.profile]}),profile=resolveProfile(cfg,meta.profile);
    const records=meta.recordOrder==='original'?c.records:[...c.records].reverse(),args={task:{type:c.family,prompt:c.prompt,query:c.query,target:null},condition:meta.condition,profile,config:cfg,
      agentKey:['recovery-validation',meta.profile,c.id],taskKey:[c.id],records};
    const replayed=diagnosticTrial(args),original=simulateTrial(args),base=archivedTraces.get(cellKey(meta));
    // Require exact baseline trace AND cost parity in the new diagnostic harness.
    assert.deepEqual(evidence(replayed),evidence(original));assert.deepEqual(evidence(replayed),evidence(base));
    for(const k of ['selectedId','termination','finalQuery','modeledActiveMs','actions','manualRewrites','cardReads','detailReads'])assert.equal(replayed[k],meta[k]);
    const diagnostic=diagnostics(meta,c,replayed,profile,records);
    const group=meta.outcome==='wrong-selection'?'partial-evidence-before-rank-six':'repeated-result-rewrite-before-time-stop';
    const definitions=meta.outcome==='wrong-selection'?[
      {name:'require-complete-only',requireComplete:true},
      {name:'inspect-two-more-only',scanLimitDelta:2},
      {name:'complete-and-inspect-two-more',requireComplete:true,scanLimitDelta:2}
    ]:[
      {name:'time-plus-5000-only',timeBudgetDeltaMs:5000},
      {name:'replace-uninformative-title-only',replaceUninformativeTitle:true},
      {name:'replacement-and-time-plus-5000',replaceUninformativeTitle:true,timeBudgetDeltaMs:5000}
    ];
    const controls=definitions.map(def=>{
      const profileOverride=def.scanLimitDelta?{scanLimit:profile.scanLimit+def.scanLimitDelta}:{},limitsOverride=def.timeBudgetDeltaMs?{maxModeledActiveMs:cfg.limits.maxModeledActiveMs+def.timeBudgetDeltaMs}:{};
      const resolved=validateConfig({masterSeed:meta.seed,policyVersion:'v5.2',profiles:[meta.profile],profileOverrides:Object.keys(profileOverride).length?{[meta.profile]:profileOverride}:{},limits:{...cfg.limits,...limitsOverride}});
      const intervention={requireComplete:!!def.requireComplete,replaceUninformativeTitle:!!def.replaceUninformativeTitle};
      const t=diagnosticTrial({...args,config:resolved,profile:resolveProfile(resolved,meta.profile),intervention});
      const row={name:def.name,profileOverride,limitsOverride,intervention,...compact(t,c.acceptableIds),
        deltaModeledActiveMs:t.modeledActiveMs-meta.modeledActiveMs,deltaCardReads:t.cardReads-meta.cardReads,deltaRewrites:t.manualRewrites-meta.manualRewrites,
        interventions:t.interventions,budgetProposal:t.budgetProposal};
      traces.push({id:cellKey(meta),control:def.name,config:resolved,...evidence(t),interventions:t.interventions,budgetProposal:t.budgetProposal});return row;
    });
    traces.push({id:cellKey(meta),control:'baseline',config:cfg,...evidence(replayed),interventions:replayed.interventions,budgetProposal:replayed.budgetProposal});
    failures.push({id:cellKey(meta),...meta,group,prompt:c.prompt,acceptableIds:c.acceptableIds,baselineParity:true,diagnostic,controls});
  }
  const controls=[...new Set(failures.flatMap(f=>f.controls.map(c=>c.name)))].map(name=>{
    const ts=failures.flatMap(f=>f.controls.filter(c=>c.name===name));
    return {name,trials:ts.length,correctSelection:ts.filter(c=>c.outcome==='correct-selection').length,wrongSelection:ts.filter(c=>c.outcome==='wrong-selection').length,
      answerableSkip:ts.filter(c=>c.outcome==='answerable-skip').length,correctAbstention:ts.filter(c=>c.outcome==='correct-abstention').length,
      meanModeledActiveMs:ts.reduce((n,t)=>n+t.modeledActiveMs,0)/ts.length,meanDeltaModeledActiveMs:ts.reduce((n,t)=>n+t.deltaModeledActiveMs,0)/ts.length};
  });
  return {format:'searchassist-v5.2-recovery-audit',schemaVersion:1,auditVersion:RECOVERY_AUDIT_VERSION,dataOrigin:'synthetic',calibrationStatus:'uncalibrated',humanRatings:null,runner:'model',config,
    scope:'Reproduction of the archived 6,480-trial V5.1/V5.2 evaluation grid, followed by a failure-conditioned diagnostic audit of all 32 V5.2 residual cells. No production policy, engine, interface, threshold, profile or budget is changed.',
    reference,baselineConfig:baseline.config,baselineRows:baseline.rows,cases:baseline.cases,
    summary:{baselineTrials:baseline.rows.length,v52Trials:v52.length,residualTrials:failures.length,controlTrials:controls.reduce((n,c)=>n+c.trials,0),baseline:baseline.summaries.overall,
      groups:[...new Set(failures.map(f=>f.group))].map(group=>({group,trials:failures.filter(f=>f.group===group).length})),controls},failures,traces};
}
