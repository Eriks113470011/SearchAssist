import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {prepareOutput} from './artifacts.mjs';
import {auditRecovery} from './recovery-audit.mjs';
import {writeRecoveryAudit} from './recovery-audit-report.mjs';
export async function runRecoveryAuditCli(args){
  if(Number(process.versions.node.split('.')[0])<22)throw new Error('Node.js 22 or newer is required.');
  if(args.length===1&&args[0]==='--help'){process.stdout.write('Usage: npm run audit:recovery -- --config configs/recovery-audit-v5-2.json --output simulation-runs/recovery-audit-v52-001\nFrozen V5.2 baseline, 32 residual cells, 96 failure-conditioned MODEL diagnostic controls. No V5.3 is implemented.\n');return;}
  const values={};for(let i=0;i<args.length;i+=2){if(!['--config','--output'].includes(args[i])||values[args[i]]||!args[i+1]||args[i+1].startsWith('--'))throw new Error('Unknown, duplicate or incomplete audit argument.');values[args[i]]=args[i+1];}
  if(!values['--config']||!values['--output'])throw new Error('Choose --config and a fresh --output simulation-runs/<name>.');
  const destination=await prepareOutput(values['--output']),bytes=await readFile(values['--config']);if(bytes.length>65536)throw new Error('Configuration exceeds 64 KB.');
  const result=await auditRecovery(JSON.parse(bytes),{onProgress:p=>{if(p.phase==='baseline')process.stderr.write(`Audit baseline: seed ${p.seed}, ${p.policyVersion}\n`);}});
  await writeRecoveryAudit(result,destination);process.stdout.write(JSON.stringify({dataOrigin:'synthetic',calibrationStatus:'uncalibrated',runner:'model',output:destination.output,...result.summary,humanRatings:null},null,2)+'\n');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)runRecoveryAuditCli(process.argv.slice(2)).catch(e=>{process.stderr.write('Recovery audit: '+e.message+'\n');process.exitCode=1;});
