import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {prepareOutput} from './artifacts.mjs';
import {auditResiduals} from './residual-audit.mjs';
import {writeResidualArtifacts} from './residual-report.mjs';
export async function runResidualCli(args) {
  if(args.length===1&&args[0]==='--help'){process.stdout.write('Usage: npm run audit:residuals -- --config configs/residual-audit-v5-1.json --output simulation-runs/residual-v5-1-001\nFrozen V5.1 model baseline and failure-conditioned diagnostic controls. No policy tuning or fresh browser execution.\n');return;}
  if(Number(process.versions.node.split('.')[0])<22)throw new Error('SearchAssist requires Node 22 or newer. Load the supported Node version before running this audit.');
  const values={};for(let i=0;i<args.length;i+=2){if(!['--config','--output'].includes(args[i])||values[args[i]]||!args[i+1]||args[i+1].startsWith('--'))throw new Error('Unknown, duplicate or incomplete audit argument.');values[args[i]]=args[i+1];}
  if(!values['--config']||!values['--output'])throw new Error('Choose --config and a fresh --output simulation-runs/<name>.');
  const destination=await prepareOutput(values['--output']),text=await readFile(values['--config'],'utf8');if(Buffer.byteLength(text)>65536)throw new Error('Config exceeds 64 KiB.');
  const result=await auditResiduals(JSON.parse(text),{onProgress:p=>process.stderr.write(`Residual audit: frozen V5.1, seed ${p.seed}\n`)});await writeResidualArtifacts(result,destination);
  process.stdout.write(JSON.stringify({output:destination.output,dataOrigin:'synthetic',humanRatings:null,summary:result.summary,browserReferenceMatched:result.browserReference.matched},null,2)+'\n');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)runResidualCli(process.argv.slice(2)).catch(error=>{process.stderr.write('Residual audit: '+error.message+'\n');process.exitCode=1;});
