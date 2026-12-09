import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {prepareOutput} from '../simulator/artifacts.mjs';
import {validateBrowserChallenges} from '../simulator/browser-challenges/challenge-browser.mjs';
import {assertFrozenChallengeSource,writeChallengeArtifacts} from '../simulator/browser-challenges/challenge-artifacts.mjs';
const profile=process.argv[2];assert.ok(['careful-scanner','first-result-chooser'].includes(profile));
const config=JSON.parse(await readFile(new URL('../configs/validation-challenges-browser.json',import.meta.url),'utf8'));config.profiles=[profile];
const destination=await prepareOutput(`simulation-runs/ci-challenges-${profile}`);
await assertFrozenChallengeSource();
try {
  const result=await validateBrowserChallenges(config,{onProgress:p=>{if(p.completed%44===0)console.log(`${profile}: ${p.completed} browser trials`);}});
  assert.equal(result.cases.length,44);assert.equal(result.runnerPairs.length,528);assert.equal(result.rows.length,1056);
  assert.equal(result.rows.filter(t=>t.runner==='browser'&&t.recordingVerified===true).length,528);
  for(const row of result.rows.filter(t=>t.policyVersion==='v5.1'&&t.selectedId!==null)){assert.equal(row.submissionQualified,true);assert.equal(row.submissionDetailsVerified,true);}
  await writeChallengeArtifacts(result,destination);
  console.log(JSON.stringify({output:destination.output,summaries:result.summaries,outcomeDifferences:result.runnerPairs.filter(p=>!p.outcomeMatch).length,traceDifferences:result.runnerPairs.filter(p=>!p.traceMatch).length}));
} catch(error) {if(error.challengeFailure)await writeChallengeArtifacts(error.challengeFailure,destination);throw new Error(error.message);}
