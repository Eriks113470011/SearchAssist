import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {validationPayloads} from '../validation-report.mjs';
import {investigationPayloads} from '../investigation-report.mjs';
import {sha256} from '../validation.mjs';
import {sourcePaths} from './validation.mjs';
const cwd=fileURLToPath(new URL('../..',import.meta.url));
export async function writeReport(result,{root,output}){
 const {traceArchive,...report}=result;
 const files=result.format==='searchassist-recovery-validation'?validationPayloads(report):investigationPayloads(report);
 if(traceArchive)files.set('traces.jsonl.gz',traceArchive);
 const paths=[...await sourcePaths(),'simulator/v5-4/freeze.json'];
 const sourceFiles=await Promise.all(paths.map(async path=>({path,sha256:sha256(await readFile(resolve(cwd,path)))})));
 let sourceCommit=null,trackedWorkingTreeDirty=null,untrackedFilesPresent=null;
 try{
  sourceCommit=execFileSync('git',['rev-parse','HEAD'],{cwd,encoding:'utf8'}).trim();
  trackedWorkingTreeDirty=!!execFileSync('git',['status','--porcelain','--untracked-files=no'],{cwd,encoding:'utf8'}).trim();
  untrackedFilesPresent=!!execFileSync('git',['ls-files','--others','--exclude-standard'],{cwd,encoding:'utf8'}).trim();
 }catch{}
 const manifest={format:'searchassist-v5.4-manifest',schemaVersion:1,dataOrigin:'synthetic',calibrationStatus:'uncalibrated',runner:result.runner??result.config.simulation.runner,humanRatings:null,sourceCommit,trackedWorkingTreeDirty,untrackedFilesPresent,
  preparationCommit:'eb9bd4f4ea44462a3839d7fd42ff4c846c61bd8e',sourceFiles,configSha256:sha256(files.get('config.json')),runtime:{node:process.version,platform:process.platform},hashScope:'All listed payloads and relevant sources. Hashes are not signatures.',maxOutputBytes:128*1024*1024,
  files:[...files].map(([path,content])=>({path,bytes:Buffer.byteLength(content),sha256:sha256(content)}))};
 files.set('manifest.json',JSON.stringify(manifest,null,2)+'\n');
 if([...files.values()].reduce((n,b)=>n+Buffer.byteLength(b),0)>manifest.maxOutputBytes)throw Error('V5.4 artifact exceeds 128 MB.');
 await mkdir(root,{recursive:true});if((await lstat(root)).isSymbolicLink())throw Error('Output root cannot be a symlink.');await mkdir(output);
 for(const [path,content] of files)await writeFile(resolve(output,path),content,{flag:'wx'});
}
