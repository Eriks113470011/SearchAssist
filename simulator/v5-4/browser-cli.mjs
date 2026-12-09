import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {investigate} from './investigate.mjs';import {simulateBrowser} from './browser-runner.mjs';
import {prepareOutput} from '../artifacts.mjs';import {writeReport} from './report.mjs';
const config=process.argv[2]??'simulator/v5-4/directory-browser.json',output=process.argv[3]??'simulation-runs/v54-browser-001';
const input=JSON.parse(await readFile(config)),destination=await prepareOutput(output);let count=0;
const r=await investigate(input,{onProgress:console.log,browserRunner:async c=>{
 const run=await simulateBrowser(c);for(const s of run.sessions)for(const t of s.trials){assert.ok(t.recordingVerified);const a=t.trace.find(a=>a.type==='submit');if(!a)continue;count++;assert.ok(a.decisionEvidence.constraints.qualified&&a.decisionEvidence.detailsVerified&&a.decisionEvidence.recoverySupport.sufficient);assert.ok(t.trace.some(x=>x.type==='read_details'&&x.handle===a.handle&&x.durationMs>0));}return run;
}});assert.ok(count);await writeReport(r,destination);console.log('Verified',count,'paid qualified browser submissions.');
