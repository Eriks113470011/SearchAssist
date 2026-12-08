import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {gzipSync,gunzipSync} from 'node:zlib';
import {auditResiduals,validateResidualConfig,assertResidualFreeze} from '../simulator/residual-audit.mjs';
import {writeResidualArtifacts,residualPayloads} from '../simulator/residual-report.mjs';
import {sha256} from '../simulator/validation.mjs';
const full=auditResiduals();
test('residual audit rejects tuning knobs and preserves all frozen dependencies',async()=>{
  for(const c of [{limits:{maxRewrites:8}},{policyVersion:'v5.2'},{profileOverrides:{}},{seeds:[201,201]},{profiles:['unknown']}])assert.throws(()=>validateResidualConfig(c));
  assert.equal(validateResidualConfig().profiles.length,6);await assertResidualFreeze();
});
test('full residual audit reproduces every baseline failure and separates diagnostic controls from policy claims',async()=>{
  const r=await full,reference=JSON.parse(await readFile(new URL('../docs/RESIDUAL-AUDIT-V5-1.json',import.meta.url),'utf8'));
  assert.deepEqual(r.summary,reference.summary);assert.equal(r.rows.length,7380);assert.equal(r.failures.length,86);
  const mit=r.failures.filter(f=>f.mechanism==='vocabulary-excludes-retrieving-prompt-terms');assert.equal(mit.length,60);
  for(const f of mit){assert.equal(f.condition,'A');assert.deepEqual(f.diagnostic.recoveryQueue,['focused']);assert.equal(f.diagnostic.targetEverReturned,false);assert.equal(f.controls.find(c=>c.name==='broad-vocabulary').outcome,'correct-selection');}
  const slips=r.failures.filter(f=>f.mechanism==='typed-recovery-not-retried');assert.equal(slips.length,6);
  for(const f of slips){assert.ok(f.diagnostic.rewritePlans.some(p=>p.typingSlip&&!p.intendedWasIssued));assert.equal(f.controls.find(c=>c.name==='no-typing-errors').outcome,'correct-selection');}
  const weak=r.failures.filter(f=>f.mechanism==='weak-topic-first-result');assert.equal(weak.length,20);
  for(const f of weak){assert.equal(f.profile,'first-result-chooser');assert.equal(f.diagnostic.targetInspected,false);assert.equal(f.diagnostic.submissionEvidence.detailsVerified,true);assert.equal(f.controls.find(c=>c.name==='no-recognition-noise').outcome,'wrong-selection');assert.equal(f.controls.find(c=>c.name==='inspect-two').outcome,'correct-selection');}
  await assertResidualFreeze();
});
test('archived browser reference matches the model replay without claiming new browser execution',async()=>{
  const r=await full,ref=r.browserReference;assert.equal(ref.matched,true);assert.equal(ref.modelReplayId,'D-201-first-result-chooser-14-5');
  assert.equal(ref.reference.source.workflowRunId,48056856947);assert.equal(ref.reference.trial.skipped,true);assert.equal(ref.reference.trial.resultOpens,0);
  const f=r.failures.find(f=>f.id===ref.modelReplayId);assert.deepEqual(f.diagnostic.rewritePlans.map(p=>p.typed),['calnedar','changing','veent','changing event']);
  assert.match(ref.limitation,/not a fresh browser/);
});
test('audit artifacts verify independently and reject duplicated traces or altered query-replay claims with refreshed hashes',async()=>{
  const r=await full,root=await mkdtemp(join(tmpdir(),'searchassist-residual-'));
  try{
    const output=join(root,'run');await writeResidualArtifacts(r,{root,output});
    const check=()=>spawnSync('python3',['tests/verify-residual-audit.py',output],{encoding:'utf8'});
    let result=check();assert.equal(result.status,0,result.stdout+result.stderr);
    const rewrite=async(path,data)=>{await writeFile(join(output,path),data);const m=JSON.parse(await readFile(join(output,'manifest.json'),'utf8')),f=m.files.find(f=>f.path===path);f.bytes=Buffer.byteLength(data);f.sha256=sha256(data);await writeFile(join(output,'manifest.json'),JSON.stringify(m));};
    const original=await readFile(join(output,'traces.jsonl.gz')),lines=gunzipSync(original).toString().trim().split('\n').map(s=>JSON.parse(s));
    lines[1]={...structuredClone(lines[0]),id:lines[1].id};await rewrite('traces.jsonl.gz',gzipSync(lines.map(x=>JSON.stringify(x)).join('\n')+'\n'));
    result=check();assert.notEqual(result.status,0,'Duplicating another cell under a valid trace ID must fail.');await rewrite('traces.jsonl.gz',original);
    const audit=JSON.parse(await readFile(join(output,'audit.json'),'utf8'));audit.failures[0].diagnostic.promptProbes[0].resultCount++;
    await rewrite('audit.json',JSON.stringify(audit));result=check();assert.notEqual(result.status,0,'Incorrect replay evidence must fail even when hashes are refreshed.');
    const files=residualPayloads({...r,scope:'<script>alert(1)</script>'});assert.ok(files.get('report.html').includes('&lt;script&gt;'));assert.ok(!files.get('report.html').includes('<script>'));
  }finally{await rm(root,{recursive:true,force:true});}
});
