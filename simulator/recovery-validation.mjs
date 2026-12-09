import {withoutV53Registration} from './frozen-v5-3.mjs';
import {readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {simulateTrial} from './runner.mjs';
import {validateConfig,resolveProfile,PROFILES} from './config.mjs';
import {loadConstraintCases} from './constraint-validation.mjs';
import {classifySelection,summarizeValidation,sha256} from './validation.mjs';
import {withoutV52Registration} from './frozen-registry.mjs';

export const RECOVERY_CASE_SHA256='8e7aa7c479c1ff50ee9cfbcb7cfcc9583d1f29eea6b63fdf7d521102e8c1e2ad';
export const FIXTURE_COMMIT='ecdc2ebfb3b19276d0686948f4204ba7db9d63a3';
export const accepted=outcome=>['correct-selection','correct-abstention'].includes(outcome);
export async function assertRecoveryBaseline() {
  const freeze=JSON.parse(await readFile(new URL('./constraint-v5-1-freeze.json',import.meta.url),'utf8'));
  for(const f of freeze.sourceFiles)if(sha256(withoutV52Registration(f.path,await readFile(new URL('../'+f.path,import.meta.url),'utf8')))!==f.sha256)throw new Error('Frozen V5.1 dependency changed: '+f.path);
}
export async function assertRecoveryCandidate() {
  const freeze=JSON.parse(await readFile(new URL('./recovery-v5-2-freeze.json',import.meta.url),'utf8'));
  if(freeze.format!=='searchassist-recovery-candidate-freeze'||freeze.fixtureCommit!==FIXTURE_COMMIT||freeze.freshCasesSha256!==RECOVERY_CASE_SHA256)throw new Error('Invalid candidate freeze.');
  const baseline=JSON.parse(await readFile(new URL('./constraint-v5-1-freeze.json',import.meta.url),'utf8'));
  const expected=[...baseline.sourceFiles.map(f=>f.path),'simulator/policy-v5-2.mjs','simulator/recovery-v5-2.mjs','simulator/frozen-registry.mjs'].sort();
  if(JSON.stringify(freeze.sourceFiles.map(f=>f.path).sort())!==JSON.stringify(expected))throw new Error('Incomplete candidate dependency freeze.');
  for(const f of freeze.sourceFiles)if(sha256(withoutV53Registration(f.path,await readFile(new URL('../'+f.path,import.meta.url),'utf8')))!==f.sha256)throw new Error('Frozen V5.2 dependency changed: '+f.path);
  return freeze;
}
export async function loadRecoveryCases() {
  const bytes=await readFile(new URL('./recovery-v5-2-cases.json',import.meta.url));
  if(sha256(bytes)!==RECOVERY_CASE_SHA256)throw new Error('Pre-implementation V5.2 cases changed; create a new evaluation suite.');
  const suite=JSON.parse(bytes),old=await loadConstraintCases();
  if(suite.cases.length!==30||suite.cases.filter(c=>c.split==='development').length!==12)throw new Error('Invalid recovery case coverage.');
  const cases=[...suite.cases,...old.cases.map(c=>({...c,split:'regression'}))],ids=new Set();
  for(const c of cases){
    if(ids.has(c.id)||!c.id||!c.prompt||!c.query||!c.rationale||!c.records.length||c.records.length>24)throw new Error('Invalid recovery case.');ids.add(c.id);
    const rs=new Set(c.records.map(r=>r.id));
    if(rs.size!==c.records.length||c.records.some(r=>!r.title||!r.description||!Array.isArray(r.tags)||!Array.isArray(r.aliases))||new Set(c.acceptableIds).size!==c.acceptableIds.length||c.acceptableIds.some(id=>!rs.has(id)))throw new Error('Invalid records or evaluator answers.');
  }
  return {suite,cases};
}
export function validateRecoveryConfig(input={}) {
  const defaults={format:'searchassist-recovery-validation-config',schemaVersion:1,seeds:[301,302,303,304,305],profiles:Object.keys(PROFILES),policyVersions:['v5.1','v5.2'],conditions:['A','B','C'],recordOrders:['original','reversed'],splits:['development']};
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!Object.hasOwn(defaults,k)))throw new Error('Unknown recovery validation fields; engine, thresholds, budgets and profiles are fixed.');
  const c={...defaults,...structuredClone(input)};
  if(c.format!==defaults.format||c.schemaVersion!==1||JSON.stringify(c.policyVersions)!=='["v5.1","v5.2"]')throw new Error('Recovery validation compares V5.1 and V5.2 in that order.');
  if(!Array.isArray(c.seeds)||!c.seeds.length||c.seeds.length>10||new Set(c.seeds).size!==c.seeds.length||c.seeds.some(s=>!Number.isInteger(s)||s<0||s>0xffffffff))throw new Error('Choose 1–10 unique unsigned seeds.');
  for(const [k,allowed] of [['profiles',Object.keys(PROFILES)],['conditions',['A','B','C']],['recordOrders',['original','reversed']],['splits',['development','evaluation','regression']]])if(!Array.isArray(c[k])||!c[k].length||new Set(c[k]).size!==c[k].length||c[k].some(x=>!allowed.includes(x)))throw new Error('Choose unique known '+k+'.');
  return c;
}
export async function validateRecovery(input={}, {onProgress=()=>{}}={}) {
  await assertRecoveryBaseline();
  const config=validateRecoveryConfig(input),{suite,cases:all}=await loadRecoveryCases(),cases=all.filter(c=>config.splits.includes(c.split));
  if(cases.length*config.seeds.length*config.profiles.length*2*config.conditions.length*config.recordOrders.length>40000)throw new Error('Recovery validation exceeds 40,000 trials.');
  // Evaluation execution is refused unless candidate dependencies are frozen.
  const freeze=config.splits.includes('evaluation')?await assertRecoveryCandidate():null;
  const rows=[],samples=new Map(),traceChunks=[],traceBatch=[];
  const flush=()=>{if(traceBatch.length){traceChunks.push(gzipSync(traceBatch.join('')));traceBatch.length=0;}};
  for(const seed of config.seeds)for(const policyVersion of config.policyVersions){
    onProgress({seed,policyVersion});
    for(const profile of config.profiles)for(const c of cases)for(const condition of config.conditions)for(const recordOrder of config.recordOrders){
      const resolved=validateConfig({masterSeed:seed,policyVersion,profiles:[profile]});
      const t=simulateTrial({task:{type:c.family,prompt:c.prompt,query:c.query,target:null},condition,profile:resolveProfile(resolved,profile),config:resolved,
        agentKey:[c.split==='regression'?'constraint-validation':'recovery-validation',profile,c.id],taskKey:[c.id],records:recordOrder==='original'?c.records:[...c.records].reverse()});
      // Acceptable IDs are first consulted after terminal execution.
      const evidence={trace:t.trace,ledger:t.ledger},submission=t.trace.find(a=>a.type==='submit')?.decisionEvidence;
      const row={seed,policyVersion,profile,caseId:c.id,family:c.family,split:c.split,condition,recordOrder,
        expectedAction:c.acceptableIds.length?'select-acceptable':'abstain',outcome:classifySelection(t.selectedId,c.acceptableIds),selectedId:t.selectedId,
        termination:t.termination,initialQuery:c.query,finalQuery:t.finalQuery,modeledActiveMs:t.modeledActiveMs,actions:t.actions,manualRewrites:t.manualRewrites,
        correctionAttempts:t.trace.filter(a=>a.correctionAttempt).length,cardReads:t.trace.filter(a=>a.type==='read_card').length,detailReads:t.trace.filter(a=>a.type==='read_details').length,
        submissionEligible:submission?.eligible??null,submissionScore:submission?.score??null,submissionThreshold:submission?.threshold??null,
        submissionQualified:submission?.constraints?.qualified??null,submissionDetailsVerified:submission?.detailsVerified??null,submissionServiceSupported:submission?.recoverySupport?.sufficient??null,
        traceSha256:sha256(JSON.stringify(evidence))};
      rows.push(row);traceBatch.push(JSON.stringify({...row,...evidence})+'\n');if(traceBatch.length>=100)flush();
      const sampleKey=JSON.stringify([c.id,policyVersion,row.outcome]);if(!samples.has(sampleKey))samples.set(sampleKey,{...row,...evidence});
    }
  }
  flush();
  const key=t=>JSON.stringify([t.seed,t.profile,t.caseId,t.condition,t.recordOrder]),before=new Map(rows.filter(t=>t.policyVersion==='v5.1').map(t=>[key(t),t]));
  const pairs=rows.filter(t=>t.policyVersion==='v5.2').map(a=>{
    const b=before.get(key(a));if(!b)throw new Error('Missing recovery comparison.');
    return {seed:a.seed,profile:a.profile,caseId:a.caseId,family:a.family,split:a.split,condition:a.condition,recordOrder:a.recordOrder,
      beforeOutcome:b.outcome,afterOutcome:a.outcome,beforeSelectedId:b.selectedId,afterSelectedId:a.selectedId,
      recovered:!accepted(b.outcome)&&accepted(a.outcome),regressed:accepted(b.outcome)&&!accepted(a.outcome),
      deltaModeledActiveMs:a.modeledActiveMs-b.modeledActiveMs,deltaRewrites:a.manualRewrites-b.manualRewrites,deltaCardReads:a.cardReads-b.cardReads,deltaDetailReads:a.detailReads-b.detailReads};
  });
  return {format:'searchassist-recovery-validation',schemaVersion:1,validationVersion:'paired-v5.1-v5.2-recovery-v1',dataOrigin:'synthetic',calibrationStatus:'uncalibrated',humanRatings:null,runner:'model',
    fixtureCommit:FIXTURE_COMMIT,caseSuiteVersion:suite.version,caseSuiteSha256:RECOVERY_CASE_SHA256,caseProvenance:suite.provenance,
    candidateFreeze:freeze?'recovery-v5-2-freeze.json':null,
    evaluationDescription:'V5.1 / V5.2 use identical engines, A/B/C, profiles, numeric acceptance thresholds and action/time/rewrite budgets. Twelve development and eighteen evaluation cases were committed before implementation by the same author; this is not blind or independent human evidence. Evaluation executes only after a candidate-source freeze. Historical cases are reused regressions. New service-support and inspection rules are explicit lexical hypotheses. All failures, regressions and added costs remain in the report.',
    config,resolvedSimulation:validateConfig(),cases,rows,pairs,samples:[...samples.values()],traceArchive:Buffer.concat(traceChunks),
    sampleDefinition:'First example per case/policy/outcome. Every trial trace and charged ledger is retained in traces.jsonl.gz; samples are neither random nor exhaustive.',
    workSummary:config.policyVersions.map(policyVersion=>{const ts=rows.filter(t=>t.policyVersion===policyVersion);return {policyVersion,trials:ts.length,cardReads:ts.reduce((n,t)=>n+t.cardReads,0),detailReads:ts.reduce((n,t)=>n+t.detailReads,0),rewrites:ts.reduce((n,t)=>n+t.manualRewrites,0),correctionAttempts:ts.reduce((n,t)=>n+t.correctionAttempts,0),budgetStops:ts.filter(t=>['time-budget','action-budget'].includes(t.termination)).length};}),
    summaries:Object.fromEntries([['overall',[]],['split',['split']],['family',['family']],['profile',['profile']],['condition',['condition']],['seed',['seed']],['recordOrder',['recordOrder']]].map(([name,ds])=>[name,summarizeValidation(rows,['policyVersion',...ds])]))};
}
