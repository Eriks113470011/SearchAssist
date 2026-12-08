import {readFile,writeFile,mkdir,readdir,lstat} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {validationPayloads} from './validation-report.mjs';
import {sha256} from './validation.mjs';
import {MAX_OUTPUT_BYTES} from './artifacts.mjs';
const sourceRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export async function writeRecoveryValidation(result,{root,output}) {
  const {traceArchive,...report}=result,files=validationPayloads(report);files.set('traces.jsonl.gz',traceArchive);
  const paths=['package.json','docs/V5-3-IMPLEMENTATION.md','docs/V5-3-EVALUATION-PROTOCOL.md','tests/verify-recovery-v5-3.py','tests/replay-recovery-v5-3.mjs','tests/frozen_source.py'];
  for(const dir of ['simulator','dist'])for(const name of (await readdir(resolve(sourceRoot,dir))).sort())if(/\.(mjs|json|html|css)$/.test(name))paths.push(dir+'/'+name);
  for(const split of ['development','evaluation','regression'])paths.push(`configs/validation-recovery-v5-3-${split}.json`);
  const sourceFiles=await Promise.all(paths.map(async path=>({path,sha256:sha256(await readFile(resolve(sourceRoot,path)))})));
  let sourceCommit=null,workingTreeDirty=null;
  try{sourceCommit=execFileSync('git',['rev-parse','HEAD'],{cwd:sourceRoot,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();workingTreeDirty=!!execFileSync('git',['status','--porcelain'],{cwd:sourceRoot,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{}
  const manifest={format:'searchassist-recovery-validation-manifest',schemaVersion:1,dataOrigin:'synthetic',calibrationStatus:'uncalibrated',humanRatings:null,runner:'model',
    sourceCommit,workingTreeDirty,fixtureCommit:result.fixtureCommit,caseSuiteSha256:result.caseSuiteSha256,sourceFiles,
    configSha256:sha256(files.get('config.json')),runtime:{node:process.version,platform:process.platform},
    hashScope:'All listed payload files; manifest excludes itself. Hashes are not signatures.',maxOutputBytes:MAX_OUTPUT_BYTES,
    files:[...files].map(([path,content])=>({path,bytes:Buffer.byteLength(content),sha256:sha256(content)}))};
  files.set('manifest.json',JSON.stringify(manifest,null,2)+'\n');
  if([...files.values()].reduce((n,s)=>n+Buffer.byteLength(s),0)>MAX_OUTPUT_BYTES)throw new Error('Recovery output exceeds 64 MB; select fewer profiles or splits.');
  await mkdir(root,{recursive:true});if((await lstat(root)).isSymbolicLink())throw new Error('The simulation-runs root must not be a symlink.');await mkdir(output);
  for(const [path,content] of files)await writeFile(resolve(output,path),content,{flag:'wx'});
}
