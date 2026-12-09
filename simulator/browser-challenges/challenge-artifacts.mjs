import {withoutV52Registration} from '../frozen-registry.mjs';
import {readFile,writeFile,mkdir,lstat,readdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {gzipSync} from 'node:zlib';
import {sha256,summarizeValidation} from '../validation.mjs';
import {csv} from '../../dist/study.mjs';
const sourceRoot=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const table=(title,heads,rows)=>`<div class="scroll"><table><caption>${esc(title)}</caption><thead><tr>${heads.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
export async function assertFrozenChallengeSource() {
  for(const name of ['constraint-v5-1-freeze.json','browser-challenge-freeze.json']){
    const freeze=JSON.parse(await readFile(new URL(name==='constraint-v5-1-freeze.json'?'../'+name:name,import.meta.url),'utf8'));
    for(const f of freeze.sourceFiles)if(sha256(name==='constraint-v5-1-freeze.json'?withoutV52Registration(f.path,await readFile(resolve(sourceRoot,f.path),'utf8')):await readFile(resolve(sourceRoot,f.path)))!==f.sha256)throw new Error('Frozen source changed: '+f.path);
  }
}
export function policyComparisons(rows) {
  const key=t=>JSON.stringify([t.runner,t.seed,t.profile,t.caseId,t.condition,t.recordOrder]);
  const before=new Map(rows.filter(t=>t.policyVersion==='v4').map(t=>[key(t),t]));
  return rows.filter(t=>t.policyVersion==='v5.1').map(t=>{
    const b=before.get(key(t));if(!b)throw new Error('Missing V4 policy pair.');
    return {runner:t.runner,seed:t.seed,profile:t.profile,caseId:t.caseId,condition:t.condition,recordOrder:t.recordOrder,
      beforeOutcome:b.outcome,afterOutcome:t.outcome,deltaModeledActiveMs:t.modeledActiveMs-b.modeledActiveMs};
  });
}
export function challengePayloads(result) {
  const {evidence,screenshots,...summary}=result,files=new Map(),pairs=policyComparisons(result.rows);
  const exportCsv=rows=>rows.length?csv(rows,Object.keys(rows[0])):'';
  summary.policyPairs=pairs;summary.diagnosticSamples=[];
  const seen=new Set();for(const p of result.runnerPairs)if(!p.traceMatch){
    const key=JSON.stringify([p.caseId,p.policyVersion]);if(seen.has(key))continue;seen.add(key);
    const full=evidence.find(e=>e.trialId===p.trialId);summary.diagnosticSamples.push({...p,modelTrace:full.model.trace,browserTrace:full.browser.trace});
  }
  files.set('config.json',JSON.stringify(result.config,null,2)+'\n');files.set('validation.json',JSON.stringify(summary)+'\n');
  files.set('outcomes.csv',exportCsv(result.rows));files.set('policy-comparisons.csv',exportCsv(pairs));
  files.set('runner-comparisons.csv',exportCsv(result.runnerPairs.map(({firstDifference,...p})=>({...p,firstDifferenceKind:firstDifference?.kind??null,firstDifferenceIndex:firstDifference?.index??null}))));
  files.set('traces.jsonl.gz',gzipSync(evidence.map(e=>JSON.stringify(e)).join('\n')+'\n'));
  for(const [path,bytes] of screenshots) {
    if(!/^screenshots\/T\d{5}\.png$/.test(path)||!Buffer.isBuffer(bytes)||!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw new Error('Invalid diagnostic screenshot.');
    files.set(path,bytes);
  }
  const heads=['Runner','Policy','Trials','Correct selection','Wrong selection','Answerable skip','Correct abstention','Mean modeled ms'];
  const groupRows=rows=>rows.map(t=>[t.runner,t.policyVersion,t.tasks,t['correct-selection'],t['wrong-selection'],t['answerable-skip'],t['correct-abstention'],t.meanModeledActiveMs.toFixed(1)]);
  const outcomes=table('Outcomes under fixed model assumptions',heads,groupRows(result.summaries));
  const families=summarizeValidation(result.rows,['runner','policyVersion','family']);
  const familyTable=table('Challenge families',['Family',...heads],families.map(t=>[t.family,...groupRows([t])[0]]));
  const timing=result.summaries.filter(t=>t.runner==='browser').map(t=>{const rs=result.rows.filter(r=>r.runner==='browser'&&r.policyVersion===t.policyVersion);return [t.policyVersion,rs.length,(rs.reduce((n,r)=>n+r.observedBrowserActiveMs,0)/rs.length).toFixed(1),(rs.reduce((n,r)=>n+r.observedBrowserWallMs,0)/rs.length).toFixed(1)];});
  const policyRows=[];for(const runner of ['model','browser'])for(const before of ['correct-selection','wrong-selection','answerable-skip','correct-abstention'])for(const after of ['correct-selection','wrong-selection','answerable-skip','correct-abstention']){
    const n=pairs.filter(p=>p.runner===runner&&p.beforeOutcome===before&&p.afterOutcome===after).length;if(n)policyRows.push([runner,before,after,n]);
  }
  const diagnostic=summary.diagnosticSamples.map(p=>`<details><summary>${esc(p.trialId+' · '+p.caseId+' · '+p.policyVersion+' · '+p.firstDifference.kind)}</summary><p>${esc(JSON.stringify({seed:p.seed,profile:p.profile,condition:p.condition,recordOrder:p.recordOrder,screenshotStage:p.screenshotStage}))}</p>${p.screenshot?`<a href="${esc(p.screenshot)}"><img alt="Diagnostic browser state" loading="lazy" src="${esc(p.screenshot)}"></a>`:''}<h3>First observed difference</h3><pre>${esc(JSON.stringify(p.firstDifference,null,2))}</pre><h3>Model actions and attended text</h3><pre>${esc(JSON.stringify(p.modelTrace,null,2))}</pre><h3>Browser actions and attended text</h3><pre>${esc(JSON.stringify(p.browserTrace,null,2))}</pre></details>`).join('');
  const failureDetails=result.failedEvidence?`<details open><summary>Partial browser execution</summary><p>Completed actions and charges are separate from the pending action. A failed execute may have unknown side effects; it is not classified as a completed trial.</p>${result.failedEvidence.screenshot?`<img alt="Browser state at failure" src="${esc(result.failedEvidence.screenshot)}">`:''}<pre>${esc(JSON.stringify(result.failedEvidence,null,2))}</pre></details>`:'';
  const outcomeDifferences=result.runnerPairs.filter(p=>!p.outcomeMatch).length,selectionDifferences=result.runnerPairs.filter(p=>!p.selectionMatch).length;
  const executionCounts=`<p>Planned-step differences: ${result.runnerPairs.filter(p=>!p.plannedStepsMatch).length} · Executed-action trace differences: ${result.runnerPairs.filter(p=>!p.executedTraceMatch).length} · Charged-ledger differences: ${result.runnerPairs.filter(p=>!p.ledgerMatch).length}. Each comparison includes actual returned attended text and post-action evidence, even when the previews and terminal outcomes agree.</p>`;
  files.set('report.html',`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'self'"><title>SearchAssist browser challenge validation</title><style>body{font:17px/1.5 system-ui;color:#193e38;background:#f5f7f2;margin:2rem auto;padding:1rem;max-width:1200px}h1,h2{line-height:1.2}table{border-collapse:collapse;background:white;width:100%;margin:1rem 0}th,td{border:1px solid #ccd7cd;text-align:left;padding:.6rem}th{background:#e6eee7}caption{text-align:left;font-weight:bold}.scroll{overflow:auto}pre{white-space:pre-wrap;overflow-wrap:anywhere}details{background:white;border:1px solid #ccd7cd;padding:1rem;margin:1rem 0}summary{cursor:pointer;font-weight:bold}img{max-width:100%}.notice{padding:1rem;background:#fff0c9}</style><body><p class="notice">SIMULATED / UNCALIBRATED · ${result.status==='failed'?'INCOMPLETE — FAILED RUN':'Completed matched runner checks'} · No human ratings or human task times.</p><h1>Frozen V4 / V5.1 in the real frontend</h1><p>${esc(result.scope)}</p><p>${result.cases.length} reused cases · ${result.config.seeds.length} seeds · ${result.config.profiles.length} profiles · ${result.config.conditions.map(esc).join('/')} · ${result.config.recordOrders.map(esc).join('/')} · ${result.runnerPairs.length} completed browser trials, each paired with a model trial. Only these configured cells are covered.</p>${result.reason?`<p class="notice">${esc(result.reason)} — failed cell: ${esc(JSON.stringify(result.failedTrial))}</p>`:''}<h2>Model / browser comparison</h2><p><b>${outcomeDifferences} outcome differences · ${selectionDifferences} selected-record differences · ${result.runnerPairs.filter(p=>!p.traceMatch).length} trace differences.</b> A trace difference is an observation, attended-text, decision, evidence or cost difference; it does not by itself imply a different outcome or identify a causal explanation. Inspect the first difference and both traces. Equivalent inputs must retain equivalent decisions; interface observations are not forced to equal model observations.</p>${outcomes}<h2>V4 → V5.1 transitions</h2>${table('Matched policy transitions',['Runner','V4 outcome','V5.1 outcome','Trials'],policyRows)}<h2>Recorded automation time</h2><p>Measured by the app recorder, reconciled against actual controls. Export/pause of the unused following task is outside this completed trial. Modeled costs above are hypothetical reading/decision/control costs. Neither measure is human time. Tracing and screenshots can add recorded overhead.</p>${table('Browser recorder timings',['Policy','Trials','Mean active ms','Mean wall ms'],timing)}${familyTable}<h2>Diagnostic samples</h2><p>${esc(result.screenshotDefinition)}</p>${diagnostic||'<p>No model/browser trace differences.</p>'}<p><a href="outcomes.csv">Every outcome</a> · <a href="runner-comparisons.csv">Every runner pair</a> · <a href="policy-comparisons.csv">Every policy pair</a> · <a href="traces.jsonl.gz">Full observations, actions, ledgers and raw recordings (gzipped JSONL)</a> · <a href="validation.json">Machine-readable report</a> · <a href="manifest.json">Source and payload hashes</a></p></body></html>`);
  files.set('report.html',files.get('report.html').replace('<h2>Model / browser comparison</h2>',failureDetails+'<h2>Model / browser comparison</h2>'+executionCounts));
  return files;
}
async function sourceFiles() {
  const paths=['package.json','.github/workflows/test.yml'];
  async function walk(dir){for(const entry of await readdir(resolve(sourceRoot,dir),{withFileTypes:true})){
    if(entry.name==='__pycache__')continue;const path=dir+'/'+entry.name;
    if(entry.isDirectory())await walk(path);else if(/\.(mjs|json|py|html|css)$/.test(path))paths.push(path);
  }}
  for(const dir of ['dist','simulator','tests','configs'])await walk(dir);
  return Promise.all(paths.sort().map(async path=>({path,sha256:sha256(await readFile(resolve(sourceRoot,path)))})));
}
export async function writeChallengeArtifacts(result,{root,output}) {
  const files=challengePayloads(result);let sourceCommit=null,workingTreeDirty=null;
  try{sourceCommit=execFileSync('git',['rev-parse','HEAD'],{cwd:sourceRoot,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();workingTreeDirty=!!execFileSync('git',['status','--porcelain'],{cwd:sourceRoot,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{}
  files.set('manifest.json',JSON.stringify({format:'searchassist-browser-challenge-manifest',schemaVersion:1,dataOrigin:'synthetic',calibrationStatus:'uncalibrated',humanRatings:null,status:result.status??'complete',
    sourceCommit,workingTreeDirty,sourceFiles:await sourceFiles(),browserVersion:result.browserVersion,runtime:{node:process.version,platform:process.platform},configSha256:sha256(files.get('config.json')),
    hashScope:'Every listed payload including compressed traces and PNG screenshots; manifest excludes itself. Hashes are not signatures.',
    files:[...files].map(([path,data])=>({path,bytes:Buffer.byteLength(data),sha256:sha256(data)}))},null,2)+'\n');
  if([...files.values()].reduce((n,s)=>n+Buffer.byteLength(s),0)>64*1024*1024)throw new Error('Artifact bundle exceeds 64 MiB; use a smaller batch.');
  await mkdir(root,{recursive:true});if((await lstat(root)).isSymbolicLink())throw new Error('Output root must not be a symlink.');await mkdir(output);
  for(const [path,data] of files){await mkdir(dirname(resolve(output,path)),{recursive:true});await writeFile(resolve(output,path),data,{flag:'wx'});}
}
