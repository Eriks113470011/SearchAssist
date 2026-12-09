import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {validateV53,assertV53Freeze} from '../simulator/recovery-v5-3-validation.mjs';
import {writeRecoveryValidation} from '../simulator/recovery-v5-3-report.mjs';
import {sha256} from '../simulator/validation.mjs';
const cwd=new URL('..',import.meta.url);
test('archive source proof retains metadata and rejects uncommitted inputs, unsafe paths, shortened manifests and missing commits',()=>{
 const r=spawnSync('python3',['tests/archive_provenance_test.py'],{cwd,encoding:'utf8'});assert.equal(r.status,0,r.stderr+r.stdout);
});
test('archive verifier accepts existing development payloads without rewriting bytes and still rejects forged outcomes',async()=>{
 await assertV53Freeze();
 const r=await validateV53({seeds:[401],profiles:['first-result-chooser'],conditions:['A'],recordOrders:['original']});
 const root=await mkdtemp(join(tmpdir(),'v53-archive-')),output=join(root,'result');
 const verify=()=>spawnSync('python3',['tests/verify-recovery-v5-3-archive.py',output],{cwd,encoding:'utf8'});
 try{
  await writeRecoveryValidation(r,{root,output});
  const manifestBytes=await readFile(join(output,'manifest.json')),m=JSON.parse(manifestBytes),before=new Map();
  for(const f of m.files)before.set(f.path,sha256(await readFile(join(output,f.path))));
  const v=verify();assert.equal(v.status,0,v.stderr+v.stdout);assert.match(v.stdout,/Regressions by case:/);
  // Exercise the stronger source proof with a real original-writer manifest
  // without executing any policy on the fresh evaluation fixtures.
  const proof=spawnSync('python3',['-c',`import sys,json
from pathlib import Path
sys.path.insert(0,'tests')
from archive_provenance import verify_committed_sources
m=json.loads((Path(sys.argv[1])/'manifest.json').read_text());p=Path('simulator/recovery-v5-3-freeze.json');c=json.loads(p.read_text())
required=({f['path'] for f in c['sourceFiles']}-{f'configs/investigation-recovery-v5-3-{kind}.json' for kind in ['model','browser']})|{str(p),'docs/V5-3-EVALUATION-PROTOCOL.md'}
print(verify_committed_sources(Path.cwd(),m,c,c['preparationCommit'],str(p),'bbc2bfd1a8bd96d85fd31aa2dedb5e00575a12a59eb77f311b674ccb8a2d00af',required))`,output],{cwd,encoding:'utf8'});
  assert.equal(proof.status,0,proof.stderr+proof.stdout);
  assert.deepEqual(await readFile(join(output,'manifest.json')),manifestBytes);
  for(const [path,hash] of before)assert.equal(sha256(await readFile(join(output,path))),hash);
  const payload=JSON.parse(await readFile(join(output,'validation.json'),'utf8'));payload.rows[0].outcome='fabricated';
  const bytes=JSON.stringify(payload);await writeFile(join(output,'validation.json'),bytes);const entry=m.files.find(f=>f.path==='validation.json');entry.bytes=Buffer.byteLength(bytes);entry.sha256=sha256(bytes);await writeFile(join(output,'manifest.json'),JSON.stringify(m));
  assert.notEqual(verify().status,0);
 }finally{await rm(root,{recursive:true,force:true});}
});
