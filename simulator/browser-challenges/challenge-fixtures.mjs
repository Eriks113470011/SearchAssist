import {readFile} from 'node:fs/promises';

// Test-only, per-context module responses. The ordinary server and dist files are untouched.
// Construct a public allowlist rather than deleting known evaluator fields.
export function publicChallenge(c,recordOrder='original') {
  if(!['original','reversed'].includes(recordOrder))throw new Error('Unknown record order.');
  const text=(s,max)=>{if(typeof s!=='string'||s.length>max)throw new Error('Invalid public fixture text.');return s;};
  const records=c.records.map(r=>({id:text(r.id,128),title:text(r.title,256),category:text(r.category,128),description:text(r.description,4000),
    tags:r.tags.map(s=>text(s,256)),aliases:r.aliases.map(a=>({term:text(a.term,256),type:text(a.type,32)}))}));
  if(!records.length||records.length>100||new Set(records.map(r=>r.id)).size!==records.length)throw new Error('Invalid public fixture records.');
  const prompt=text(c.prompt,1000);if(/[<>]/.test(prompt))throw new Error('Public prompts must be plain text.');
  return {prompt,query:text(c.query,256),records:recordOrder==='original'?records:records.reverse()};
}
const literal=value=>JSON.stringify(value).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
export async function fixtureModules(fixture) {
  const source=await readFile(new URL('../../dist/study.mjs',import.meta.url),'utf8');
  const start=source.indexOf('export const taskSets='),end=source.indexOf('export const orders=');
  if(start<0||end<start)throw new Error('The shipped task declaration changed; review fixture wiring.');
  const task={type:'challenge',prompt:fixture.prompt,query:fixture.query,target:null};
  const tasks=Array.from({length:3},()=>Array.from({length:4},()=>task));
  return new Map([
    ['/data.mjs',`export const records=${literal(fixture.records)};\nexport const categories=${literal(['All categories',...new Set(fixture.records.map(r=>r.category))])};\n`],
    ['/study.mjs',source.slice(0,start)+`export const taskSets=${literal(tasks)};\n`+source.slice(end)]
  ]);
}
export async function installChallengeRoutes(context,origin,fixture) {
  const modules=await fixtureModules(fixture),blocked=[];
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin){blocked.push(url.origin);return route.abort();}
    const body=modules.get(url.pathname);
    return body===undefined?route.continue():route.fulfill({status:200,contentType:'text/javascript',headers:{'Cache-Control':'no-store'},body});
  });
  return {blocked,modules};
}
