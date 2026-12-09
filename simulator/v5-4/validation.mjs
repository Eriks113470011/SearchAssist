import {readFile,readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {simulateTrial} from './runner.mjs';
import {validateConfig,resolveProfile,PROFILES} from './config.mjs';
import {loadV53Cases,assertV53Freeze} from '../recovery-v5-3-validation.mjs';
import {classifySelection,summarizeValidation,sha256} from '../validation.mjs';
export const PREPARATION_COMMIT='eb9bd4f4ea44462a3839d7fd42ff4c846c61bd8e';
const read=p=>readFile(new URL('../../'+p,import.meta.url));
const cwd=fileURLToPath(new URL('../..',import.meta.url));
const git=(...args)=>execFileSync('git',args,{cwd,stdio:['ignore','pipe','ignore']});
export async function sourcePaths(){
 const baseline=JSON.parse(await read('simulator/recovery-v5-3-freeze.json'));
 const paths=new Set(baseline.sourceFiles.map(x=>x.path));paths.add('simulator/recovery-v5-3-freeze.json');
 for(const file of await readdir(new URL('./',import.meta.url)))if(/\.(mjs|json)$/.test(file)&&file!=='freeze.json')paths.add('simulator/v5-4/'+file);
 for(const path of ['docs/V5-4-PROTOCOL.md','docs/V5-4-IMPLEMENTATION.md','tests/verify-v54.py','tests/replay-v54.mjs','tests/verify-investigation-v54.py','tests/replay-v54-directory.mjs','tests/v54_evidence.py','tests/fixtures/recovery-v5-2-audit-reference.json'])paths.add(path);
 return [...paths].sort();
}
export async function assertPreparation(){
 const m=JSON.parse(await read('simulator/v5-4/preparation.json'));
 for(const f of m.files)if(sha256(await read(f.path))!==f.sha256)throw Error('V5.4 preparation changed: '+f.path);
 if(sha256(await read('simulator/recovery-v5-3-freeze.json'))!==m.baselineFreezeSha256)throw Error('V5.3 freeze changed.');
 await assertV53Freeze();return m;
}
export async function assertCandidate({committed=false}={}){
 await assertPreparation();const freeze=JSON.parse(await read('simulator/v5-4/freeze.json'));
 if(freeze.format!=='searchassist-v5.4-candidate-freeze'||freeze.preparationCommit!==PREPARATION_COMMIT)throw Error('Invalid V5.4 candidate freeze.');
 if(JSON.stringify(freeze.sourceFiles.map(f=>f.path))!==JSON.stringify(await sourcePaths()))throw Error('Incomplete V5.4 candidate freeze.');
 for(const f of freeze.sourceFiles)if(sha256(await read(f.path))!==f.sha256)throw Error('V5.4 candidate source changed: '+f.path);
 if(committed){
  const head=git('rev-parse','HEAD').toString().trim();git('merge-base','--is-ancestor',PREPARATION_COMMIT,head);
  if(!git('show',head+':simulator/v5-4/freeze.json').equals(await read('simulator/v5-4/freeze.json')))throw Error('Commit the V5.4 candidate freeze before evaluation.');
  for(const f of freeze.sourceFiles)if(sha256(git('show',head+':'+f.path))!==f.sha256)throw Error('Commit candidate sources before evaluation: '+f.path);
  if(git('status','--porcelain','--untracked-files=no').toString().trim())throw Error('Evaluation requires clean tracked sources. Unrelated untracked files are permitted.');
 }
 return freeze;
}
export async function loadCases(){
 await assertPreparation();const suite=JSON.parse(await read('simulator/v5-4/cases.json')),old=await loadV53Cases();
 return {suite,cases:[...suite.cases,...old.cases.map(c=>({...c,split:'regression'}))]};
}
export function validateComparison(input={}){
 const legacy=input?.splits?.[0]==='original-residuals';
 const defaults={format:'searchassist-v5.4-validation-config',schemaVersion:1,seeds:legacy?[301,302,303,304,305]:[501,502,503,504,505],profiles:Object.keys(PROFILES),policyVersions:['v5.3','v5.4'],conditions:['A','B','C'],recordOrders:['original','reversed'],splits:['development']};
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!Object.hasOwn(defaults,k)))throw Error('Unknown V5.4 comparison fields.');
 const c={...defaults,...structuredClone(input)};
 if(c.format!==defaults.format||c.schemaVersion!==1||JSON.stringify(c.policyVersions)!=='["v5.3","v5.4"]')throw Error('Compare V5.3 / V5.4 in that order.');
 for(const [key,allowed] of [['seeds',defaults.seeds],['profiles',defaults.profiles],['conditions',defaults.conditions],['recordOrders',defaults.recordOrders],['splits',['development','evaluation','regression','original-residuals']]])if(!Array.isArray(c[key])||!c[key].length||new Set(c[key]).size!==c[key].length||c[key].some(v=>!allowed.includes(v)))throw Error('Choose unique planned '+key+'.');
 if(c.splits.length!==1)throw Error('Run each split separately.');
 if(['evaluation','original-residuals'].includes(c.splits[0]))for(const k of ['seeds','profiles','conditions','recordOrders'])if(JSON.stringify(c[k])!==JSON.stringify(defaults[k]))throw Error('Use the complete planned matrix.');
 return c;
}
const accepted=o=>['correct-selection','correct-abstention'].includes(o);
const key=t=>JSON.stringify([t.seed,t.profile,t.caseId,t.condition,t.recordOrder]);
export async function compare(input={}, {onProgress=()=>{}}={}){
 const config=validateComparison(input),{suite,cases:all}=await loadCases(),split=config.splits[0];
 const frozen=split==='evaluation'?await assertCandidate({committed:true}):null;
 let cases=all.filter(c=>c.split===split),cells=[];
 if(split==='original-residuals'){
  const reference=JSON.parse(await read('tests/fixtures/recovery-v5-2-audit-reference.json'));
  cases=all.filter(c=>c.split==='regression'&&reference.failures.some(f=>f.caseId===c.id)).map(c=>({...c,split}));
  cells=reference.failures.map(f=>({seed:f.seed,profile:f.profile,caseId:f.caseId,condition:f.condition,recordOrder:f.recordOrder}));
 }else for(const seed of config.seeds)for(const profile of config.profiles)for(const c of cases)for(const condition of config.conditions)for(const recordOrder of config.recordOrders)cells.push({seed,profile,caseId:c.id,condition,recordOrder});
 if(cells.length*2>40000)throw Error('Comparison exceeds 40,000 trials.');
 const index=new Map(cases.map(c=>[c.id,c])),rows=[],samples=new Map(),chunks=[],batch=[];
 const flush=()=>{if(batch.length){chunks.push(gzipSync(batch.join('')));batch.length=0;}};
 for(const policyVersion of config.policyVersions){let previousSeed=null;
  for(const cell of cells){const {seed,profile,condition,recordOrder}=cell,c=index.get(cell.caseId);
   if(seed!==previousSeed){onProgress({seed,policyVersion});previousSeed=seed;}
   const resolved=validateConfig({masterSeed:seed,policyVersion,profiles:[profile]});
   const namespace=split==='original-residuals'?'recovery-validation':split==='regression'?'constraint-validation':'recovery-v5.4-validation';
   const t=simulateTrial({task:{type:c.family,prompt:c.prompt,query:c.query,target:null},condition,profile:resolveProfile(resolved,profile),config:resolved,agentKey:[namespace,profile,c.id],taskKey:[c.id],records:recordOrder==='original'?c.records:[...c.records].reverse()});
   const e={trace:t.trace,ledger:t.ledger},s=t.trace.find(a=>a.type==='submit')?.decisionEvidence;
   const row={...cell,policyVersion,family:c.family,split:c.split,expectedAction:c.acceptableIds.length?'select-acceptable':'abstain',outcome:classifySelection(t.selectedId,c.acceptableIds),selectedId:t.selectedId,termination:t.termination,initialQuery:c.query,finalQuery:t.finalQuery,modeledActiveMs:t.modeledActiveMs,actions:t.actions,manualRewrites:t.manualRewrites,
    correctionAttempts:t.trace.filter(a=>a.correctionAttempt).length,cardReads:t.trace.filter(a=>a.type==='read_card').length,detailReads:t.trace.filter(a=>a.type==='read_details').length,
    submissionEligible:s?.eligible??null,submissionScore:s?.score??null,submissionThreshold:s?.threshold??null,submissionQualified:s?.constraints?.qualified??null,submissionDetailsVerified:s?.detailsVerified??null,submissionServiceSupported:s?.recoverySupport?.sufficient??null,traceSha256:sha256(JSON.stringify(e))};
   rows.push(row);batch.push(JSON.stringify({...row,...e})+'\n');if(batch.length>=100)flush();
   const sk=JSON.stringify([c.id,policyVersion,row.outcome]);if(!samples.has(sk))samples.set(sk,{...row,...e});
  }
 }
 flush();const before=new Map(rows.filter(t=>t.policyVersion==='v5.3').map(t=>[key(t),t]));
 const pairs=rows.filter(t=>t.policyVersion==='v5.4').map(a=>{const b=before.get(key(a));if(!b)throw Error('Missing pair.');return {seed:a.seed,profile:a.profile,caseId:a.caseId,family:a.family,split:a.split,condition:a.condition,recordOrder:a.recordOrder,beforeOutcome:b.outcome,afterOutcome:a.outcome,beforeSelectedId:b.selectedId,afterSelectedId:a.selectedId,recovered:!accepted(b.outcome)&&accepted(a.outcome),regressed:accepted(b.outcome)&&!accepted(a.outcome),deltaModeledActiveMs:a.modeledActiveMs-b.modeledActiveMs,deltaRewrites:a.manualRewrites-b.manualRewrites,deltaCardReads:a.cardReads-b.cardReads,deltaDetailReads:a.detailReads-b.detailReads};});
 return {format:'searchassist-recovery-validation',schemaVersion:1,validationVersion:'paired-v5.3-v5.4-paraphrase-v1',dataOrigin:'synthetic',calibrationStatus:'uncalibrated',humanRatings:null,runner:'model',fixtureCommit:PREPARATION_COMMIT,caseSuiteVersion:suite.version,caseSuiteSha256:sha256(await read('simulator/v5-4/cases.json')),caseProvenance:suite.provenance,candidateFreeze:frozen?'simulator/v5-4/freeze.json':null,
  evaluationDescription:'Final backend policy milestone before frontend work. Bounded positive-description paraphrase rules, with original constraints, profiles, numeric thresholds, A/B/C, timing and budgets unchanged. Fresh authored cases were committed before implementation; not blind or human evidence. Historical cases and original residual cells are reused regressions. All failures, paid actions, costs and paired transitions are retained.',
  config,resolvedSimulation:validateConfig({policyVersion:'v5.3'}),cases,coverageCells:cells,rows,pairs,samples:[...samples.values()],traceArchive:Buffer.concat(chunks),sampleDefinition:'First example per case/policy/outcome. Complete paid traces and ledgers are in traces.jsonl.gz.',
  workSummary:config.policyVersions.map(policyVersion=>{const ts=rows.filter(t=>t.policyVersion===policyVersion);return {policyVersion,trials:ts.length,cardReads:ts.reduce((n,t)=>n+t.cardReads,0),detailReads:ts.reduce((n,t)=>n+t.detailReads,0),rewrites:ts.reduce((n,t)=>n+t.manualRewrites,0),correctionAttempts:ts.reduce((n,t)=>n+t.correctionAttempts,0),budgetStops:ts.filter(t=>['time-budget','action-budget'].includes(t.termination)).length};}),
  summaries:Object.fromEntries([['overall',[]],['split',['split']],['family',['family']],['profile',['profile']],['condition',['condition']],['seed',['seed']],['recordOrder',['recordOrder']]].map(([name,ds])=>[name,summarizeValidation(rows,['policyVersion',...ds])]))};
}
