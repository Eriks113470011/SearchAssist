import {readFile} from 'node:fs/promises';
import {prepareOutput} from '../artifacts.mjs';
import {compare} from './validation.mjs';
import {investigate} from './investigate.mjs';
import {writeReport} from './report.mjs';
const args=process.argv.slice(2),v={};
try{
 if(Number(process.versions.node.split('.')[0])<22)throw Error('Use Node 22 or newer.');
 for(let i=0;i<args.length;i+=2){if(!['--config','--output','--kind'].includes(args[i])||!args[i+1]||v[args[i]])throw Error('Use --config, --output and optional --kind directory.');v[args[i]]=args[i+1];}
 if(!v['--config']||!v['--output']||v['--kind']&&!['directory'].includes(v['--kind']))throw Error('Choose a config and new output directory.');
 const destination=await prepareOutput(v['--output']),bytes=await readFile(v['--config']);if(bytes.length>65536)throw Error('Config too large.');
 const input=JSON.parse(bytes),options={onProgress:p=>process.stderr.write(JSON.stringify(p)+'\n')};
 const r=v['--kind']==='directory'?await investigate(input,options):await compare(input,options);
 await writeReport(r,destination);
 process.stdout.write(JSON.stringify({output:destination.output,dataOrigin:'synthetic',calibrationStatus:'uncalibrated',trials:r.rows?.length??r.observations.length,pairs:r.pairs.length,recovered:r.pairs.filter(p=>p.recovered).length,regressed:r.pairs.filter(p=>p.regressed).length,summaries:r.summaries?.overall??r.runs.map(r=>({seed:r.seed,policyVersion:r.policyVersion,summary:r.summary}))},null,2)+'\n');
}catch(e){process.stderr.write('V5.4: '+e.message+'\n');process.exitCode=1;}
