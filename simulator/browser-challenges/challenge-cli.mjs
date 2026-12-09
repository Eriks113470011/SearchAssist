import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {prepareOutput} from '../artifacts.mjs';
import {assertFrozenChallengeSource,writeChallengeArtifacts} from './challenge-artifacts.mjs';
import {validateBrowserChallenges} from './challenge-browser.mjs';
export async function runChallengeCli(args) {
  if(args.length===1&&args[0]==='--help'){process.stdout.write('Usage: node simulator/browser-challenges/challenge-cli.mjs --config configs/validation-challenges-browser.json --output simulation-runs/browser-challenges-001\nFrozen V4/V5.1, isolated public fixtures, matched model/browser trials. Requires Playwright Chromium.\n');return;}
  const values={};for(let i=0;i<args.length;i+=2){if(!['--config','--output'].includes(args[i])||values[args[i]]||!args[i+1]||args[i+1].startsWith('--'))throw new Error('Unknown, duplicate or incomplete argument.');values[args[i]]=args[i+1];}
  if(!values['--config']||!values['--output'])throw new Error('Choose --config and a fresh --output simulation-runs/<name>.');
  const destination=await prepareOutput(values['--output']),text=await readFile(values['--config'],'utf8');if(Buffer.byteLength(text)>65536)throw new Error('Configuration exceeds 64 KiB.');
  await assertFrozenChallengeSource();
  try {
    const result=await validateBrowserChallenges(JSON.parse(text),{onProgress:p=>{if(p.completed%10===0)process.stderr.write(`Browser challenges: ${p.completed} completed; ${p.caseId} / ${p.policyVersion}\n`);}});
    await writeChallengeArtifacts(result,destination);
    process.stdout.write(JSON.stringify({output:destination.output,dataOrigin:'synthetic',humanRatings:null,browserTrials:result.runnerPairs.length,
      outcomeDifferences:result.runnerPairs.filter(p=>!p.outcomeMatch).length,selectionDifferences:result.runnerPairs.filter(p=>!p.selectionMatch).length,traceDifferences:result.runnerPairs.filter(p=>!p.traceMatch).length,summaries:result.summaries},null,2)+'\n');
  } catch(error) {
    if(error.challengeFailure)await writeChallengeArtifacts(error.challengeFailure,destination);
    throw error;
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)runChallengeCli(process.argv.slice(2)).catch(e=>{process.stderr.write('Browser challenges: '+e.message+'\n');process.exitCode=1;});
