"""Independently verify fixture coverage, outcomes, recording reconciliation, freeze and artifacts."""
import csv,gzip,hashlib,itertools,json,math,sys
from pathlib import Path
root=Path(sys.argv[1]);unit='--unit-fixture' in sys.argv[2:]
m=json.loads((root/'manifest.json').read_text())
assert m['format']=='searchassist-browser-challenge-manifest' and m['status']=='complete'
assert m['humanRatings'] is None and m['dataOrigin']=='synthetic'
listed={f['path'] for f in m['files']}
assert {str(p.relative_to(root)) for p in root.rglob('*') if p.is_file()}==listed|{'manifest.json'}
for f in m['files']:
 p=Path(f['path']);assert not p.is_absolute() and '..' not in p.parts
 b=(root/p).read_bytes();assert len(b)==f['bytes'] and hashlib.sha256(b).hexdigest()==f['sha256']
for f in m['sourceFiles']:assert hashlib.sha256(Path(f['path']).read_bytes()).hexdigest()==f['sha256'],f['path']
for name in ['constraint-v5-1-freeze.json','browser-challenge-freeze.json']:
 freeze=json.loads(Path('simulator',name).read_text())
 for f in freeze['sourceFiles']:assert hashlib.sha256(Path(f['path']).read_bytes()).hexdigest()==f['sha256'],f['path']
r=json.loads((root/'validation.json').read_text());c=r['config'];cases={x['id']:x for x in r['cases']}
assert r['format']=='searchassist-browser-challenge-validation' and r['runner']=='matched-model-browser'
assert c==json.loads((root/'config.json').read_text()) and c['policyVersions']==['v4','v5.1']
assert hashlib.sha256((root/'config.json').read_bytes()).hexdigest()==m['configSha256']
fields=['runner','seed','policyVersion','profile','caseId','condition','recordOrder']
key=lambda t:tuple(t[k] for k in fields)
rows={key(t):t for t in r['rows']};assert len(rows)==len(r['rows'])
assert set(rows)==set(itertools.product(['model','browser'],c['seeds'],c['policyVersions'],c['profiles'],cases,c['conditions'],c['recordOrders']))
expected_cases=json.loads(Path('simulator/validation-cases.json').read_text())['cases']+json.loads(Path('simulator/constraint-cases.json').read_text())['cases']
expected_cases={x['id']:x for x in expected_cases}
assert set(cases)=={case_id for case_id in c['caseIds'] if expected_cases[case_id].get('split','regression') in c['splits']}
for case in cases.values():
 original=expected_cases[case['id']]
 for field in ['prompt','query','records','acceptableIds']:assert case[field]==original[field]
 assert case['split'] in c['splits']
def classify(selected,ids):
 return ('correct-selection' if selected in ids else 'wrong-selection') if selected is not None else ('answerable-skip' if ids else 'correct-abstention')
for t in rows.values():
 case=cases[t['caseId']];assert t['outcome']==classify(t['selectedId'],case['acceptableIds'])
 assert t['selectedId'] is None or t['selectedId'] in {x['id'] for x in case['records']}
 assert 0<=t['modeledActiveMs']<=120000 and 0<=t['actions']<=24
 if t['runner']=='browser':
  assert t['recordingVerified'] is True
  for f in ['observedBrowserActiveMs','observedBrowserWallMs']:assert isinstance(t[f],(float,int)) and math.isfinite(t[f]) and t[f]>=0
 else:assert t['observedBrowserActiveMs'] is None and t['observedBrowserWallMs'] is None
 if t['policyVersion']=='v5.1' and t['selectedId'] is not None:assert t['submissionQualified'] is True and t['submissionDetailsVerified'] is True
traces=[json.loads(line) for line in gzip.decompress((root/'traces.jsonl.gz').read_bytes()).decode().splitlines()]
assert len(traces)*2==len(rows) and len({t['trialId'] for t in traces})==len(traces)
pairs={t['trialId']:t for t in r['runnerPairs']};assert len(pairs)==len(traces)
sampled=set()
for t in traces:
 p=pairs[t['trialId']];model=t['model'];browser=t['browser']
 for runner,e in [('model',model),('browser',browser)]:
  row=rows[tuple([runner]+[t[f] for f in fields[1:]])]
  for f in ['selectedId','outcome','termination','modeledActiveMs','actions','finalQuery']:assert row[f]==e[f]
  assert sum(x['durationMs'] for x in e['ledger'])==e['modeledActiveMs']
  actions=[a for a in e['trace'] if a['type'] not in ['acquire_task','budget_stop']];assert len(actions)==e['actions']
  assert e['termination'] in ['submitted','agent-skip','time-budget','action-budget']
  assert (e['selectedId'] is not None)==(e['termination']=='submitted')
  if t['policyVersion']=='v5.1' and e['selectedId'] is not None:
   submit=[x for x in actions if x['type']=='submit'];assert len(submit)==1
   assert submit[0]['decisionEvidence']['constraints']['qualified'] is True
   assert submit[0]['decisionEvidence']['detailsVerified'] is True
   assert any(x['type']=='read_details' and x.get('attendedText') and x['durationMs']>0 for x in actions)
 if not unit:
  recording=t['recording'];assert recording['dataOrigin']=='synthetic' and recording['runner']=='browser' and recording['humanRatings'] is None and recording['ratings']==[]
  assert len(recording['trials'])==1;raw=recording['trials'][0]
  assert raw['targetId'] is None and raw['selectedId']==browser['selectedId'] and raw['condition']==t['condition']
  assert raw['initialQuery']==cases[t['caseId']]['query'] and raw['finalQuery']==browser['finalQuery']
  assert raw['resultOpens']==sum(x['type']=='open_details' for x in browser['trace'])
  assert raw['activeElapsedMs']==browser['observedBrowserActiveMs'] and raw['wallElapsedMs']==browser['observedBrowserWallMs']
  events=[e for e in recording['events'] if e['taskIndex']==0]
  assert sum(e['type']=='task_completed' for e in events)==1
 first=None
 kinds=[('observation','observation'),('action','decision'),('preview','attended-evidence'),('decisionEvidence','policy-evidence'),('cost','modeled-cost')]
 for i in range(max(len(model['steps']),len(browser['steps']))):
  if i>=len(model['steps']) or i>=len(browser['steps']):first={'index':i,'kind':'action-count'};break
  for field,kind in kinds:
   if model['steps'][i].get(field)!=browser['steps'][i].get(field):first={'index':i,'kind':kind};break
  if first:break
 terminal=all(model[f]==browser[f] for f in ['outcome','selectedId','termination'])
 if first is None and not terminal:first={'index':None,'kind':'terminal'}
 assert p['outcomeMatch']==(model['outcome']==browser['outcome']) and p['selectionMatch']==(model['selectedId']==browser['selectedId'])
 assert p['terminationMatch']==(model['termination']==browser['termination']) and p['traceMatch']==(first is None)
 assert p['deltaModeledActiveMs']==browser['modeledActiveMs']-model['modeledActiveMs']
 assert p['modeledCostMatch']==(browser['modeledActiveMs']==model['modeledActiveMs'])
 if first:
  assert p['firstDifference']['kind']==first['kind'] and p['firstDifference']['index']==first['index']
  sample_key=(t['caseId'],t['policyVersion'])
  if sample_key not in sampled and not unit:
   assert p['screenshot'] in listed and p['screenshotStage'] in ['before-action','after-terminal']
   assert (root/p['screenshot']).read_bytes().startswith(b'\x89PNG\r\n\x1a\n')
  sampled.add(sample_key)
 else:assert p['firstDifference'] is None
assert len(r['policyPairs'])*2==len(rows)
for p in r['policyPairs']:
 base=(p['runner'],p['seed']);tail=(p['profile'],p['caseId'],p['condition'],p['recordOrder'])
 before=rows[base+('v4',)+tail];after=rows[base+('v5.1',)+tail]
 assert (p['beforeOutcome'],p['afterOutcome'])==(before['outcome'],after['outcome'])
 assert p['deltaModeledActiveMs']==after['modeledActiveMs']-before['modeledActiveMs']
for s in r['summaries']:
 rs=[t for t in rows.values() if t['runner']==s['runner'] and t['policyVersion']==s['policyVersion']]
 assert len(rs)==s['tasks']
 for outcome in ['correct-selection','wrong-selection','answerable-skip','correct-abstention']:assert sum(t['outcome']==outcome for t in rs)==s[outcome]
 assert math.isclose(s['meanModeledActiveMs'],sum(t['modeledActiveMs'] for t in rs)/len(rs))
for filename,n in [('outcomes.csv',len(rows)),('runner-comparisons.csv',len(pairs)),('policy-comparisons.csv',len(r['policyPairs']))]:
 with (root/filename).open() as f:assert len(list(csv.DictReader(f)))==n
print(f"Verified {len(traces)} browser trials, {len(rows)} total runner outcomes; {sum(not p['outcomeMatch'] for p in pairs.values())} outcome differences. No human claims.")
