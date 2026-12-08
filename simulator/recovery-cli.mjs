import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {prepareOutput} from './artifacts.mjs';
import {validateRecovery} from './recovery-validation.mjs';
import {writeRecoveryValidation} from './recovery-validation-report.mjs';
export async function runRecoveryCli(args) {
  if(Number(process.versions.node.split('.')[0])<22)throw new Error('Node.js 22 or newer is required. Load nvm and select Node 22 first.');
  if(args.length===1&&args[0]==='--help'){process.stdout.write('Usage: npm run validate:recovery -- --config configs/validation-recovery-v5-2-development.json --output simulation-runs/recovery-v5-2-dev-001\nMODEL ONLY. V5.1/V5.2, fixed profiles/engine/budgets. Evaluation requires frozen candidate sources.\n');return;}
  const values={};for(let i=0;i<args.length;i+=2){if(!['--config','--output'].includes(args[i])||values[args[i]]||!args[i+1]||args[i+1].startsWith('--'))throw new Error('Unknown, duplicate or incomplete recovery argument.');values[args[i]]=args[i+1];}
  if(!values['--config']||!values['--output'])throw new Error('Choose --config and a fresh --output simulation-runs/<name>.');
  const destination=await prepareOutput(values['--output']),bytes=await readFile(values['--config']);if(bytes.length>65536)throw new Error('Configuration exceeds 64 KB.');
  const result=await validateRecovery(JSON.parse(bytes),{onProgress:p=>process.stderr.write(`Recovery validation: seed ${p.seed}, ${p.policyVersion}\n`)});
  await writeRecoveryValidation(result,destination);
  process.stdout.write(JSON.stringify({dataOrigin:'synthetic',calibrationStatus:'uncalibrated',runner:'model',output:destination.output,cases:result.cases.length,trials:result.rows.length,pairs:result.pairs.length,
    recovered:result.pairs.filter(p=>p.recovered).length,regressed:result.pairs.filter(p=>p.regressed).length,summaries:result.summaries.overall,humanRatings:null},null,2)+'\n');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)runRecoveryCli(process.argv.slice(2)).catch(e=>{process.stderr.write('Recovery validation: '+e.message+'\n');process.exitCode=1;});
