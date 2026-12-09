import {readFile,readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {simulateTrial} from './runner.mjs';
import {validateConfig,resolveProfile,PROFILES} from './config.mjs';
import {loadRecoveryCases,assertRecoveryBaseline,assertRecoveryCandidate,accepted} from './recovery-validation.mjs';
import {classifySelection,summarizeValidation,sha256} from './validation.mjs';
export const PREPARATION_COMMIT='6c92ab21c00c0b2cc18f9dc890119dcd1d96791d';
export const FRESH_SHA256='e95631a5bef8aaf561f789e6b4d268e4762d04126571421c01b1de9c0800fc9c';
const read=path=>readFile(new URL('../'+path,import.meta.url));
export async function candidatePaths(){
 const paths=['package.json','docs/V5-3-IMPLEMENTATION.md','tests/verify-recovery-v5-3.py','tests/replay-recovery-v5-3.mjs','tests/frozen_source.py'];
 for(const dir of ['simulator','dist'])for(const file of await readdir(new URL('../'+dir+'/',import.meta.url)))if(/\.(mjs|json|html|css)$/.test(file)&&file!=='recovery-v5-3-freeze.json')paths.push(dir+'/'+file);
 for(const split of ['development','evaluation','regression'])paths.push(`configs/validation-recovery-v5-3-${split}.json`);
 for(const kind of ['model','browser'])paths.push(`configs/investigation-recovery-v5-3-${kind}.json`);
 return paths.sort();
}
export async function assertV53Freeze({requireCommitted=false}={}){
 await assertRecoveryBaseline();await assertRecoveryCandidate();
 const f=JSON.parse(await read('simulator/recovery-v5-3-freeze.json'));
 if(f.format!=='searchassist-v5.3-candidate-freeze'||f.preparationCommit!==PREPARATION_COMMIT||f.freshCasesSha256!==FRESH_SHA256)throw Error('Invalid V5.3 freeze.');
 const paths=await candidatePaths();
 if(JSON.stringify(f.sourceFiles.map(x=>x.path))!==JSON.stringify(paths))throw Error('Incomplete V5.3 freeze.');
 for(const s of f.sourceFiles)if(sha256(await read(s.path))!==s.sha256)throw Error('Frozen V5.3 dependency changed: '+s.path);
 if(requireCommitted){
  const cwd=fileURLToPath(new URL('..',import.meta.url));
  const committed=execFileSync('git',['show','HEAD:simulator/recovery-v5-3-freeze.json'],{cwd});
  if(!committed.equals(await read('simulator/recovery-v5-3-freeze.json'))||execFileSync('git',['status','--porcelain','--untracked-files=no'],{cwd,encoding:'utf8'}).trim())throw Error('Evaluation requires a committed freeze and clean tracked sources.');
  execFileSync('git',['merge-base','--is-ancestor',PREPARATION_COMMIT,'HEAD'],{cwd});
 }
 return f;
}
export async function loadV53Cases(){
 const bytes=await read('simulator/recovery-v5-3-cases.json');if(sha256(bytes)!==FRESH_SHA256)throw Error('Fresh V5.3 fixture file changed.');
 const manifest=JSON.parse(await read('simulator/recovery-v5-3-preparation.json'));
 for(const f of manifest.files)if(sha256(await read(f.path))!==f.sha256)throw Error('V5.3 preparation payload changed: '+f.path);
 const suite=JSON.parse(bytes),old=await loadRecoveryCases();
 return {suite,cases:[...suite.cases,...old.cases.map(c=>({...c,split:'regression'}))]};
}
export function validateV53Config(input={}){
 const defaults={format:'searchassist-v5.3-validation-config',schemaVersion:1,seeds:[401,402,403,404,405],profiles:Object.keys(PROFILES),policyVersions:['v5.2','v5.3'],conditions:['A','B','C'],recordOrders:['original','reversed'],splits:['development']};
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!Object.hasOwn(defaults,k)))throw Error('Unknown V5.3 fields; engine, profiles, thresholds and budgets are fixed.');
 const c={...defaults,...structuredClone(input)};
 if(c.format!==defaults.format||c.schemaVersion!==1||JSON.stringify(c.policyVersions)!=='["v5.2","v5.3"]')throw Error('Choose V5.2 / V5.3 in that order.');
 for(const [key,allowed] of [['seeds',defaults.seeds],['profiles',defaults.profiles],['conditions',defaults.conditions],['recordOrders',defaults.recordOrders],['splits',['development','evaluation','regression']]])if(!Array.isArray(c[key])||!c[key].length||new Set(c[key]).size!==c[key].length||c[key].some(v=>!allowed.includes(v)))throw Error('Choose unique planned '+key+'.');
 if(c.splits.length!==1)throw Error('Run each split separately.');
 if(c.splits[0]==='evaluation')for(const key of ['seeds','profiles','conditions','recordOrders'])if(JSON.stringify(c[key])!==JSON.stringify(defaults[key]))throw Error('Evaluation requires the complete committed matrix.');
 return c;
}
export async function validateV53(input={}, {onProgress=()=>{}}={}){
 const config=validateV53Config(input),{suite,cases:all}=await loadV53Cases();
 await assertRecoveryBaseline();await assertRecoveryCandidate();
 const freeze=config.splits.includes('evaluation')?await assertV53Freeze({requireCommitted:true}):null;
 const cases=all.filter(c=>config.splits.includes(c.split)),rows=[],samples=new Map(),chunks=[],batch=[];
 const flush=()=>{if(batch.length){chunks.push(gzipSync(batch.join('')));batch.length=0;}};
 for(const seed of config.seeds)for(const policyVersion of config.policyVersions){
  onProgress({seed,policyVersion});
  for(const profile of config.profiles)for(const c of cases)for(const condition of config.conditions)for(const recordOrder of config.recordOrders){
   const resolved=validateConfig({masterSeed:seed,policyVersion,profiles:[profile]});
   const agentKey=[c.split==='regression'?'constraint-validation':'recovery-v5.3-validation',profile,c.id];
   const t=simulateTrial({task:{type:c.family,prompt:c.prompt,query:c.query,target:null},condition,profile:resolveProfile(resolved,profile),config:resolved,agentKey,taskKey:[c.id],records:recordOrder==='original'?c.records:[...c.records].reverse()});
   const evidence={trace:t.trace,ledger:t.ledger},s=t.trace.find(a=>a.type==='submit')?.decisionEvidence;
   const row={seed,policyVersion,profile,caseId:c.id,family:c.family,split:c.split,condition,recordOrder,expectedAction:c.acceptableIds.length?'select-acceptable':'abstain',outcome:classifySelection(t.selectedId,c.acceptableIds),selectedId:t.selectedId,termination:t.termination,initialQuery:c.query,finalQuery:t.finalQuery,modeledActiveMs:t.modeledActiveMs,actions:t.actions,manualRewrites:t.manualRewrites,
    correctionAttempts:t.trace.filter(a=>a.correctionAttempt).length,cardReads:t.trace.filter(a=>a.type==='read_card').length,detailReads:t.trace.filter(a=>a.type==='read_details').length,
    submissionEligible:s?.eligible??null,submissionScore:s?.score??null,submissionThreshold:s?.threshold??null,submissionQualified:s?.constraints?.qualified??null,submissionDetailsVerified:s?.detailsVerified??null,submissionServiceSupported:s?.recoverySupport?.sufficient??null,traceSha256:sha256(JSON.stringify(evidence))};
   rows.push(row);batch.push(JSON.stringify({...row,...evidence})+'\n');if(batch.length>=100)flush();
   const k=JSON.stringify([c.id,policyVersion,row.outcome]);if(!samples.has(k))samples.set(k,{...row,...evidence});
  }
 }
 flush();
 const key=t=>JSON.stringify([t.seed,t.profile,t.caseId,t.condition,t.recordOrder]),before=new Map(rows.filter(t=>t.policyVersion==='v5.2').map(t=>[key(t),t]));
 const pairs=rows.filter(t=>t.policyVersion==='v5.3').map(a=>{const b=before.get(key(a));if(!b)throw Error('Missing V5.3 pair.');return {seed:a.seed,profile:a.profile,caseId:a.caseId,family:a.family,split:a.split,condition:a.condition,recordOrder:a.recordOrder,beforeOutcome:b.outcome,afterOutcome:a.outcome,beforeSelectedId:b.selectedId,afterSelectedId:a.selectedId,recovered:!accepted(b.outcome)&&accepted(a.outcome),regressed:accepted(b.outcome)&&!accepted(a.outcome),deltaModeledActiveMs:a.modeledActiveMs-b.modeledActiveMs,deltaRewrites:a.manualRewrites-b.manualRewrites,deltaCardReads:a.cardReads-b.cardReads,deltaDetailReads:a.detailReads-b.detailReads};});
 return {format:'searchassist-recovery-validation',schemaVersion:1,validationVersion:'paired-v5.2-v5.3-recovery-v1',dataOrigin:'synthetic',calibrationStatus:'uncalibrated',humanRatings:null,runner:'model',fixtureCommit:PREPARATION_COMMIT,caseSuiteVersion:suite.version,caseSuiteSha256:FRESH_SHA256,caseProvenance:suite.provenance,candidateFreeze:freeze?'recovery-v5-3-freeze.json':null,
  evaluationDescription:'Prospective authored V5.3 cases: 12 development / 24 evaluation fixtures, 33 distinct intents including three paired workloads. Evaluation requires a committed dependency freeze. Profiles are uncalibrated, cases are visible to the author, and literal support is a bounded hypothesis. These results establish no human effectiveness or task time. Historical cases are reused regressions; wrong-to-skip is not retrieval. All costs and failures are retained.',config,resolvedSimulation:validateConfig(),cases,rows,pairs,samples:[...samples.values()],traceArchive:Buffer.concat(chunks),sampleDefinition:'First case/policy/outcome examples; all complete traces and paid ledgers are in traces.jsonl.gz.',
  workSummary:config.policyVersions.map(policyVersion=>{const ts=rows.filter(t=>t.policyVersion===policyVersion);return {policyVersion,trials:ts.length,cardReads:ts.reduce((n,t)=>n+t.cardReads,0),detailReads:ts.reduce((n,t)=>n+t.detailReads,0),rewrites:ts.reduce((n,t)=>n+t.manualRewrites,0),correctionAttempts:ts.reduce((n,t)=>n+t.correctionAttempts,0),budgetStops:ts.filter(t=>['time-budget','action-budget'].includes(t.termination)).length};}),
  summaries:Object.fromEntries([['overall',[]],['split',['split']],['family',['family']],['profile',['profile']],['condition',['condition']],['seed',['seed']],['recordOrder',['recordOrder']]].map(([name,ds])=>[name,summarizeValidation(rows,['policyVersion',...ds])]))};
}
