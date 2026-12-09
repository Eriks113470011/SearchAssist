import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,symlink,rm,cp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildResearchReports} from '../scripts/build-research-reports.mjs';
import {startLocalServer} from '../local/server.mjs';

test('research report catalog publishes only direct regular report files and serves working hub links',async()=>{
  const temp=await mkdtemp(join(tmpdir(),'searchassist-hub-'));
  let server;
  try {
    const source=join(temp,'runs'),output=join(temp,'build');
    await mkdir(source);await mkdir(output);
    await cp(new URL('../frontend/research/',import.meta.url),join(output,'research'),{recursive:true});
    for(const name of ['valid-run','linked-file','nested','bad name'])await mkdir(join(source,name));
    await writeFile(join(source,'valid-run','report.html'),'<!doctype html><h1>Verified locally</h1>');
    await writeFile(join(source,'valid-run','manifest.json'),'PRIVATE ARTIFACT');
    await writeFile(join(source,'valid-run','.env.local'),'PRIVATE KEY');
    await writeFile(join(temp,'secret.html'),'PRIVATE FILE');
    await symlink(join(temp,'secret.html'),join(source,'linked-file','report.html'));
    await symlink(join(source,'valid-run'),join(source,'linked-directory'));
    await mkdir(join(source,'nested','child'));
    await writeFile(join(source,'nested','child','report.html'),'nested');
    await writeFile(join(source,'bad name','report.html'),'invalid name');
    assert.equal(await buildResearchReports({source,output}),1);
    const catalog=await readFile(join(output,'reports','index.html'),'utf8');
    assert.match(catalog,/valid-run\/report.html/);assert.doesNotMatch(catalog,/linked-directory|linked-file|PRIVATE/);
    server=await startLocalServer({root:output,port:0,provider:{search(){throw new Error('must not search');}}});
    for(const path of ['/research/','/research/research.css','/reports/','/reports/valid-run/report.html'])assert.equal((await fetch(server.origin+path)).status,200,path);
    for(const path of ['/reports/valid-run/manifest.json','/reports/valid-run/.env.local','/reports/linked-file/report.html','/reports/linked-directory/report.html'])assert.equal((await fetch(server.origin+path)).status,404,path);
    await rm(source,{recursive:true});
    assert.equal(await buildResearchReports({source,output}),0);
    assert.match(await readFile(join(output,'reports','index.html'),'utf8'),/No reports found/);
  }finally{await server?.close();await rm(temp,{recursive:true,force:true});}
});
