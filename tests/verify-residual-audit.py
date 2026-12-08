from frozen_source import without_v52_registration
"""Verify frozen inputs, complete baseline/failure/control coverage and post-terminal evidence."""
import csv,gzip,hashlib,itertools,json,math,subprocess,sys,collections
from pathlib import Path
root=Path(sys.argv[1]);digest=lambda b:hashlib.sha256(b).hexdigest()
m=json.loads((root/'manifest.json').read_text());assert m['format']=='searchassist-residual-audit-manifest'
assert m['humanRatings'] is None and m['policyVersion']=='v5.1' and m['dataOrigin']=='synthetic'
assert {p.name for p in root.iterdir()}=={'manifest.json'}|{f['path'] for f in m['files']}
for f in m['files']:
 p=Path(f['path']);assert not p.is_absolute() and '..' not in p.parts
 b=(root/p).read_bytes();assert len(b)==f['bytes'] and digest(b)==f['sha256']
for f in m['sourceFiles']:assert digest(Path(f['path']).read_bytes())==f['sha256'],f['path']
freeze=json.loads(Path('simulator/constraint-v5-1-freeze.json').read_text())
for f in freeze['sourceFiles']:assert digest(without_v52_registration(f['path'],Path(f['path']).read_text()).encode())==f['sha256'],f['path']
r=json.loads((root/'audit.json').read_text());c=r['config'];assert c==json.loads((root/'config.json').read_text())
assert digest((root/'config.json').read_bytes())==m['configSha256'] and r['policyVersion']=='v5.1' and r['humanRatings'] is None
inputs=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {records} from './dist/data.mjs';import {taskSets,orders} from './dist/study.mjs';import {benchmarkCases} from './simulator/benchmark-cases.mjs';console.log(JSON.stringify({records,taskSets,orders,cases:benchmarkCases()}));"],text=True))
cases={x['id']:x for x in inputs['cases']};orders=inputs['orders'];rows={x['id']:x for x in r['rows']};assert len(rows)==len(r['rows'])
expected={f'D-{s}-{p}-{slot}-{t}' for s,p,slot,t in itertools.product(c['seeds'],c['profiles'],range(18),range(1,13))}|{f'S-{s}-{p}-{case}-{condition}' for s,p,case,condition in itertools.product(c['seeds'],c['profiles'],cases,'ABC')}
assert set(rows)==expected,'Baseline matrix coverage differs'
accepted=lambda o:o in ['correct-selection','correct-abstention']
def task_info(row):
 if row['suite']=='directory':
  slot=row['assignmentSlot'];assert row['order']==orders[slot%6] and row['setRotation']==slot//6
  i=row['taskIndex']-1;st=(i//4+row['setRotation'])%3;task=inputs['taskSets'][st][i%4]
  assert row['caseId']==f'set-{st+1}-task-{i%4+1}' and row['condition']==row['order'][i//4]
  return task,[task['target']],inputs['records']
 case=cases[row['caseId']];assert row['condition'] in 'ABC'
 return case,case['acceptableIds'],case['records']
def outcome(selected,ids):return ('correct-selection' if selected in ids else 'wrong-selection') if selected is not None else ('answerable-skip' if ids else 'correct-abstention')
for row in rows.values():
 _,ids,records=task_info(row);assert row['seed'] in c['seeds'] and row['profile'] in c['profiles']
 assert row['outcome']==outcome(row['selectedId'],ids)
 assert row['selectedId'] is None or row['selectedId'] in {x['id'] for x in records}
 assert 0<=row['modeledActiveMs']<=120000 and 0<=row['actions']<=24
failures={f['id']:f for f in r['failures']};assert len(failures)==len(r['failures'])
assert set(failures)=={key for key,row in rows.items() if not accepted(row['outcome'])},'Missing or duplicate residuals'
traces=[json.loads(line) for line in gzip.decompress((root/'traces.jsonl.gz').read_bytes()).decode().splitlines()]
evidence={t['id']:t for t in traces};assert len(evidence)==len(traces) and set(evidence)==set(failures),'Trace coverage differs'
requests=[]
def enqueue(f,q):requests.append({'suite':f['suite'],'caseId':f['caseId'],'condition':f['condition'],'query':q['query'],'reported':q,'ids':f['acceptableIds']})
for key,f in failures.items():
 row=rows[key];task,ids,_=task_info(row);assert f['acceptableIds']==ids and f['prompt']==task['prompt'] and f['initialQuery']==task['query']
 for field,value in row.items():assert f[field]==value,field
 t=evidence[key]
 for field in ['suite','seed','profile','caseId','condition','assignmentSlot','order','setRotation','taskIndex']:assert t[field]==row[field]
 control_names={'no-typing-errors','no-recognition-noise','broad-vocabulary' if f['suite']=='directory' else 'inspect-two'}
 controls={x['name']:x for x in f['controls']};ets={x['name']:x for x in t['controls']}
 assert len(controls)==len(f['controls'])==3 and set(controls)==control_names
 assert len(ets)==len(t['controls'])==3 and set(ets)==control_names
 for name,meta,raw in [('baseline',f,t['baseline'])]+[(name,controls[name],ets[name]) for name in control_names]:
  data={'trace':raw['trace'],'ledger':raw['ledger']}
  assert digest(json.dumps(data,separators=(',',':'),ensure_ascii=False).encode())==meta['traceSha256']
  assert sum(x['durationMs'] for x in raw['ledger'])==meta['modeledActiveMs']
  charged=[x for x in raw['trace'] if x['type']!='budget_stop'];assert len(charged)==len(raw['ledger'])
  for a,b in zip(charged,raw['ledger']):assert a['type']==b['type'] and a['durationMs']==b['durationMs']
  assert meta['actions']==sum(a['type'] not in ['acquire_task','budget_stop'] for a in raw['trace'])
  assert meta['outcome']==outcome(meta['selectedId'],ids) and meta['modeledActiveMs']<=120000 and meta['actions']<=24
  assert (meta['selectedId'] is not None)==(meta['termination']=='submitted')
  if meta['selectedId'] is not None:
   submit=next(a for a in raw['trace'] if a['type']=='submit');e=submit['decisionEvidence']
   assert e['detailsVerified'] and e['constraints']['qualified']
   assert any(a['type']=='read_details' and a.get('attendedText') and a['durationMs']>0 for a in raw['trace'])
  if name!='baseline':assert meta['override']=={'no-typing-errors':{'typingErrorRate':0},'no-recognition-noise':{'recognitionNoise':0},'broad-vocabulary':{'vocabulary':'broad'},'inspect-two':{'scanLimit':2}}[name]
 diagnostic=f['diagnostic'];issued=list(dict.fromkeys([f['initialQuery']]+[q for a in t['baseline']['trace'] for q in [a.get('queryBefore'),a.get('queryAfter')] if isinstance(q,str)]+[f['finalQuery']]))
 assert [q['query'] for q in diagnostic['queries']]==issued
 assert diagnostic['targetEverReturned']==any(x['rank'] is not None for q in diagnostic['queries'] for x in q['acceptableRanks'])
 assert diagnostic['targetInspected']==any(x['acceptable'] for x in diagnostic['inspections'])
 for q in diagnostic['queries']+diagnostic['promptProbes']:enqueue(f,q)
 plans=diagnostic['rewritePlans'];actual=[a for a in t['baseline']['trace'] if a['type']=='rewrite'];assert len(plans)==len(actual)
 for plan,action in zip(plans,actual):
  assert plan['typed']==action['query'] and plan['typingSlip']==action['typingSlip'] and plan['intended'] in diagnostic['recoveryQueue']
  assert plan['intendedWasIssued']==(plan['intended'] in issued);enqueue(f,plan['intendedReplay'])
  if not plan['typingSlip']:assert plan['intended']==plan['typed']
  else:
   a=plan['intended'];assert plan['typed'] in {a[:i]+a[i+1]+a[i]+a[i+2:] for i in range(len(a)-1)}
 if f['mechanism']=='vocabulary-excludes-retrieving-prompt-terms':
  assert not diagnostic['targetEverReturned'] and accepted(controls['broad-vocabulary']['outcome'])
  assert any(not q['inRecoveryQueue'] and any(t['rank'] is not None for t in q['acceptableRanks']) for q in diagnostic['promptProbes'])
 elif f['mechanism']=='typed-recovery-not-retried':
  assert not diagnostic['targetEverReturned'] and accepted(controls['no-typing-errors']['outcome'])
  assert any(p['typingSlip'] and not p['intendedWasIssued'] and any(t['rank'] is not None for t in p['intendedReplay']['acceptableRanks']) for p in plans)
 elif f['mechanism']=='weak-topic-first-result':
  e=diagnostic['submissionEvidence'];assert diagnostic['targetEverReturned'] and not diagnostic['targetInspected'] and e['constraints']['qualified'] and e['detailsVerified']
  assert len(e['matchedTopicTerms'])==1 and accepted(controls['inspect-two']['outcome'])
# Recompute every claimed ranking through the unchanged engine, without executing a policy.
script="import {readFileSync} from 'node:fs';import {search} from './dist/engine.mjs';import {records} from './dist/data.mjs';import {benchmarkCases} from './simulator/benchmark-cases.mjs';const cs=benchmarkCases();const qs=JSON.parse(readFileSync(0,'utf8'));console.log(JSON.stringify(qs.map(q=>search(q.suite==='directory'?records:cs.find(c=>c.id===q.caseId).records,q.query,{mode:{A:'exact',B:'fuzzy',C:'assist'}[q.condition],related:true}).map((m,i)=>({id:m.record.id,title:m.record.title,rank:i+1,kind:m.kind})))));"
replayed=json.loads(subprocess.check_output(['node','--input-type=module','-e',script],input=json.dumps(requests),text=True))
for request,results in zip(requests,replayed):
 q=request['reported'];assert q['results']==results and q['resultCount']==len(results)
 assert q['acceptableRanks']==[{'id':id,'rank':next((x['rank'] for x in results if x['id']==id),None)} for id in request['ids']]
summary=r['summary'];assert summary['mechanisms']==dict(collections.Counter(f['mechanism'] for f in failures.values()))
for suite in summary['suites']:
 rs=[x for x in rows.values() if x['suite']==suite['suite']];assert suite['trials']==len(rs) and suite['accepted']==sum(accepted(x['outcome']) for x in rs) and suite['failures']==len(rs)-suite['accepted']
for s in summary['controls']:
 cs=[next(c for c in f['controls'] if c['name']==s['name']) for f in failures.values() if f['suite']==s['suite']]
 assert s['baselineFailures']==len(cs) and s['acceptedAfterControl']==sum(accepted(x['outcome']) for x in cs)
 assert s['wrongAfterControl']==sum(x['outcome']=='wrong-selection' for x in cs) and s['skippedAfterControl']==sum(x['outcome']=='answerable-skip' for x in cs)
ref=r['browserReference'];assert ref['reference']==json.loads(Path('tests/fixtures/residual-browser-v5-1.json').read_text())
if ref['inConfiguredMatrix']:
 assert ref['matched'];f=failures[ref['modelReplayId']];t=ref['reference']['trial'];assert f['selectedId']==t['selectedId'] and f['initialQuery']==t['initialQuery'] and f['finalQuery']==t['finalQuery'] and f['condition']==t['condition']
 actual=[a['queryAfter'] for a in evidence[f['id']]['baseline']['trace'] if 'queryBefore' in a and a['queryBefore']!=a['queryAfter']]
 assert actual==[e['query'] for e in ref['reference']['events'] if e['type'] in ['query','suggestion_applied','suggestion_undone']]
 assert len(actual)==t['queryReformulations']
for name,count in [('baseline.csv',len(rows)),('failures.csv',len(failures)),('controls.csv',len(failures)*3)]:
 with (root/name).open() as file:assert len(list(csv.DictReader(file)))==count
print(f'Verified frozen V5.1 residual audit: {len(rows)} baseline trials, {len(failures)} residual traces, {len(failures)*3} diagnostic controls and archived browser reference.')
