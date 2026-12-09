// Data-only contracts: no policy or runner import, no evaluation execution.
import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
const read=p=>readFile(new URL('../'+p,import.meta.url));const hash=b=>createHash('sha256').update(b).digest('hex');
test('V5.4 preparation has disjoint authored splits, balanced controls and pinned unmodified payloads',async()=>{
 const m=JSON.parse(await read('simulator/v5-4/preparation.json'));for(const f of m.files)assert.equal(hash(await read(f.path)),f.sha256);
 assert.equal(hash(await read('simulator/recovery-v5-3-freeze.json')),m.baselineFreezeSha256);
 const suite=JSON.parse(await read('simulator/v5-4/cases.json')),cs=suite.cases;assert.equal(cs.length,48);assert.equal(new Set(cs.map(c=>c.id)).size,48);
 assert.equal(cs.filter(c=>c.split==='development').length,24);assert.equal(cs.filter(c=>c.split==='evaluation').length,24);
 assert.equal(new Set(cs.map(c=>c.prompt)).size,48);
 for(const family of new Set(cs.map(c=>c.family)))for(const split of ['development','evaluation'])assert.equal(cs.filter(c=>c.family===family&&c.split===split).length,4);
 const previous=[];for(const p of ['simulator/validation-cases.json','simulator/constraint-cases.json','simulator/recovery-v5-2-cases.json','simulator/recovery-v5-3-cases.json'])previous.push(...JSON.parse(await read(p)).cases.map(c=>c.prompt.toLowerCase()));
 for(const c of cs){assert.ok(!previous.includes(c.prompt.toLowerCase()));assert.ok(c.records.length);assert.equal(new Set(c.records.map(r=>r.id)).size,c.records.length);assert.ok(c.acceptableIds.every(id=>c.records.some(r=>r.id===id)));for(const r of c.records){assert.match(r.id,/^entry-[a-f0-9]{8}$/);assert.deepEqual(r.tags,[]);assert.deepEqual(r.aliases,[]);}if(c.family==='clear-and-multiple-valid')assert.equal(c.acceptableIds.length,2);}
 const p=JSON.parse(await read('simulator/v5-4/plan.json'));assert.equal(p.trialsPerFreshSplitPerPolicy,24*5*6*3*2);assert.equal(p.regressionTrialsPerPolicy,110*5*6*3*2);assert.equal(p.originalFailureCells,32);
});
