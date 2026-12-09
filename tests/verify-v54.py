from frozen_source import without_v53_registration
"""Independent complete coverage, trace, gate, budget, pairing and artifact verification.
Performance failures are retained and reported; structural validity is not policy success.
"""
import csv,gzip,hashlib,itertools,json,math,re,subprocess,sys
from pathlib import Path
from frozen_source import without_v52_registration
root=Path(sys.argv[1]);digest=lambda b:hashlib.sha256(b).hexdigest()
m=json.loads((root/'manifest.json').read_text());r=json.loads((root/'validation.json').read_text());config=r['config']
assert m['format']=='searchassist-v5.4-manifest' and r['format']=='searchassist-recovery-validation'
assert set(p.name for p in root.iterdir())=={'manifest.json'}|{f['path'] for f in m['files']}
for f in m['files']:
 p=Path(f['path']);assert not p.is_absolute() and '..' not in p.parts
 b=(root/p).read_bytes();assert len(b)==f['bytes'] and digest(b)==f['sha256']
for f in m['sourceFiles']:assert digest(Path(f['path']).read_bytes())==f['sha256'],f['path']
from v54_evidence import verify_support
candidate=json.loads(Path('simulator/v5-4/freeze.json').read_text())
assert candidate['preparationCommit']==r['fixtureCommit']==m['preparationCommit']=='eb9bd4f4ea44462a3839d7fd42ff4c846c61bd8e'
for f in candidate['sourceFiles']:assert digest(Path(f['path']).read_bytes())==f['sha256'],f['path']
preparation=json.loads(Path('simulator/v5-4/preparation.json').read_text())
for f in preparation['files']:assert digest(Path(f['path']).read_bytes())==f['sha256']
fresh_bytes=Path('simulator/v5-4/cases.json').read_bytes();fresh=json.loads(fresh_bytes)
assert digest(fresh_bytes)==r['caseSuiteSha256']
assert config==json.loads((root/'config.json').read_text()) and digest((root/'config.json').read_bytes())==m['configSha256']
assert config['policyVersions']==['v5.3','v5.4'] and config['format']=='searchassist-v5.4-validation-config'
assert set(config)=={'format','schemaVersion','seeds','profiles','policyVersions','conditions','recordOrders','splits'}
assert len(config['splits'])==1
split=config['splits'][0];assert split in ['development','evaluation','regression','original-residuals']
plan=json.loads(Path('simulator/v5-4/plan.json').read_text());assert r['resolvedSimulation']['limits']==plan['limits']
assert r['runner']==m['runner']=='model' and r['humanRatings'] is None and r['dataOrigin']=='synthetic' and r['calibrationStatus']=='uncalibrated'
for k in ['seeds','profiles','conditions','recordOrders']:
 assert config[k] and len(set(config[k]))==len(config[k]) and set(config[k])<=set(plan['legacySeeds'] if split=='original-residuals' and k=='seeds' else plan[k])
 if split in ['evaluation','original-residuals']:assert config[k]==(plan['legacySeeds'] if split=='original-residuals' and k=='seeds' else plan[k])
if split=='evaluation':
 assert r['candidateFreeze']=='simulator/v5-4/freeze.json' and m['trackedWorkingTreeDirty'] is False and m['sourceCommit']
 subprocess.run(['git','merge-base','--is-ancestor',r['fixtureCommit'],m['sourceCommit']],check=True)
 committed=subprocess.check_output(['git','show',m['sourceCommit']+':simulator/v5-4/freeze.json']);assert committed==Path('simulator/v5-4/freeze.json').read_bytes()
 for f in candidate['sourceFiles']:assert digest(subprocess.check_output(['git','show',m['sourceCommit']+':'+f['path']]))==f['sha256'],f['path']
old=[]
for name in ['recovery-v5-3-cases.json','recovery-v5-2-cases.json','validation-cases.json','constraint-cases.json']:old.extend(json.loads(Path('simulator/'+name).read_text())['cases'])
expected_cases=[c for c in fresh['cases'] if c['split']==split]+[dict(c,split='regression') for c in old if split=='regression']
if split=='original-residuals':
 reference_bytes=Path('tests/fixtures/recovery-v5-2-audit-reference.json').read_bytes();assert digest(reference_bytes)=='88bb71afe1aebd9858576f6251abb7998a67b337f4dc8578778a9266942471ac'
 reference=json.loads(reference_bytes);wanted={f['caseId'] for f in reference['failures']}
 expected_cases=[dict(c,split=split) for c in old if c['id'] in wanted]
assert r['cases']==expected_cases
assert json.loads((root/'cases.json').read_text())['cases']==r['cases']
cases={c['id']:c for c in r['cases']};fields=['seed','policyVersion','profile','caseId','condition','recordOrder'];key=lambda t:tuple(t[k] for k in fields)
idx={key(t):t for t in r['rows']};assert len(idx)==len(r['rows'])
if split=='original-residuals':
 cells=[{k:f[k] for k in ['seed','profile','caseId','condition','recordOrder']} for f in reference['failures']]
else:cells=[dict(seed=seed,profile=profile,caseId=case,condition=condition,recordOrder=order) for seed,profile,case,condition,order in itertools.product(config['seeds'],config['profiles'],cases,config['conditions'],config['recordOrders'])]
assert r['coverageCells']==cells
assert set(idx)=={(c['seed'],v,c['profile'],c['caseId'],c['condition'],c['recordOrder']) for c in cells for v in config['policyVersions']}
accepted=lambda o:o in ['correct-selection','correct-abstention']
for t in r['rows']:
 c=cases[t['caseId']];ids=c['acceptableIds'];sel=t['selectedId']
 expected=('correct-selection' if sel in ids else 'wrong-selection') if sel is not None else ('answerable-skip' if ids else 'correct-abstention')
 assert t['outcome']==expected and t['split']==c['split'] and t['family']==c['family'] and t['initialQuery']==c['query']
 assert t['expectedAction']==('select-acceptable' if ids else 'abstain')
 assert 0<=t['modeledActiveMs']<=r['resolvedSimulation']['limits']['maxModeledActiveMs'] and t['actions']<=r['resolvedSimulation']['limits']['maxActionsPerTrial']
 assert t['manualRewrites']<=r['resolvedSimulation']['limits']['maxRewrites']
 if sel is not None:
  assert t['termination']=='submitted' and t['submissionEligible'] and t['submissionQualified'] and t['submissionDetailsVerified'] and t['submissionScore']>=t['submissionThreshold']
  assert t['submissionServiceSupported']
traces={};outcomes=['correct-selection','wrong-selection','answerable-skip','correct-abstention']
stem=lambda w:re.sub(r'(ing|ers|ies|ed|es|s)$','',w)
stop=set('a an the for of to and or in on at with your you this that is it find used get from by as into can be its'.split())
words=lambda s:re.findall(r'[a-z0-9]+',s.lower())
boilerplate='This is a synthetic entry in the SearchAssist study directory. It does not open an external service.'
with gzip.open(root/'traces.jsonl.gz','rt') as stream:
 for line in stream:
  t=json.loads(line);k=key(t);assert k in idx and k not in traces
  assert all(t[f]==v for f,v in idx[k].items());traces[k]=t['traceSha256']
  assert re.fullmatch(r'[a-f0-9]{64}',t['traceSha256'])  # Exact JS-number canonical hashes checked by the independent Node replay.
  assert sum(a['durationMs'] for a in t['trace'])==sum(a['durationMs'] for a in t['ledger'])==t['modeledActiveMs']
  assert t['actions']==sum(a['type'] not in ['acquire_task','budget_stop'] for a in t['trace'])
  for field,kind in [('manualRewrites','rewrite'),('cardReads','read_card'),('detailReads','read_details')]:assert t[field]==sum(a['type']==kind for a in t['trace'])
  assert t['correctionAttempts']==sum(bool(a.get('correctionAttempt')) for a in t['trace'])
  for a in t['ledger']:assert sum(a[k] for k in ['readingMs','decisionMs','typingMs','pointClickMs','systemWaitMs'])==a['durationMs']
  attended={};previous_rewrite=None
  for a in t['trace']:
   if a['type']=='rewrite' and t['policyVersion'] in ['v5.3','v5.4']:
    if a['correctionAttempt']:
     assert previous_rewrite and not previous_rewrite['correctionAttempt'] and previous_rewrite['query']!=previous_rewrite['intendedQuery']
     assert a['intendedQuery']==previous_rewrite['intendedQuery'] and a['correctsQuery']==a['queryBefore']==previous_rewrite['query']
    previous_rewrite=a
   if a.get('attendedText') and a.get('handle'):
    record=attended.setdefault(a['handle'],{});record[a['type']]=a['attendedText']
   for field in ['decisionEvidence','evidenceAfter']:
    e=a.get(field)
    if not e:continue
    assert math.isclose(e['score'],e['overlap']+e['rankBoost']+e['noise'],abs_tol=1e-12)
    if e['eligible']:assert e['matchedTopicTerms'] and e['goalOverlap']>=e['minimumOverlap']==.25
   if a['type']=='submit':
    e=a['decisionEvidence'];assert e['constraints']['qualified'] and e['detailsVerified'] and e['eligible'] and e['score']>=e['threshold']
    details=attended[a['handle']]['read_details'];assert any(x['type']=='read_details' and x['handle']==a['handle'] and x['durationMs']>0 and x['modeledAtMs']<a['modeledAtMs'] for x in t['trace'])
    verify_support(e,details,t['policyVersion'])
assert set(traces)==set(idx)
for s in r['samples']:
 assert all(s[f]==v for f,v in idx[key(s)].items()) and s['traceSha256']==traces[key(s)]
 assert re.fullmatch(r'[a-f0-9]{64}',s['traceSha256'])
assert {(s['caseId'],s['policyVersion'],s['outcome']) for s in r['samples']}=={(s['caseId'],s['policyVersion'],s['outcome']) for s in r['rows']}
seen=set()
for p in r['pairs']:
 a=idx[(p['seed'],'v5.4',p['profile'],p['caseId'],p['condition'],p['recordOrder'])];b=idx[(p['seed'],'v5.3',p['profile'],p['caseId'],p['condition'],p['recordOrder'])]
 assert key(a) not in seen;seen.add(key(a))
 for field in ['family','split']:assert p[field]==a[field]==b[field]
 assert p['beforeOutcome']==b['outcome'] and p['afterOutcome']==a['outcome'] and p['beforeSelectedId']==b['selectedId'] and p['afterSelectedId']==a['selectedId']
 assert p['recovered']==(not accepted(b['outcome']) and accepted(a['outcome'])) and p['regressed']==(accepted(b['outcome']) and not accepted(a['outcome']))
 for delta,field in [('deltaModeledActiveMs','modeledActiveMs'),('deltaRewrites','manualRewrites'),('deltaCardReads','cardReads'),('deltaDetailReads','detailReads')]:assert p[delta]==a[field]-b[field]
assert seen=={key(t) for t in r['rows'] if t['policyVersion']=='v5.4'}
for groups in r['summaries'].values():
 assert sum(g['tasks'] for g in groups)==len(idx)
 for g in groups:
  dimensions=set(g)-set(['tasks','meanModeledActiveMs']+outcomes);rs=[t for t in r['rows'] if all(t[k]==g[k] for k in dimensions)]
  assert len(rs)==g['tasks']
  for o in outcomes:assert g[o]==sum(t['outcome']==o for t in rs)
  assert math.isclose(g['meanModeledActiveMs'],sum(t['modeledActiveMs'] for t in rs)/len(rs),rel_tol=1e-12)
for filename,expected in [('outcomes.csv',r['rows']),('comparisons.csv',r['pairs'])]+[(k+'.csv',v) for k,v in r['summaries'].items()]:
 with (root/filename).open() as stream:rows=list(csv.DictReader(stream))
 assert len(rows)==len(expected)
 for row,t in zip(rows,expected):
  for k,v in t.items():assert row[k]==('' if v is None else str(v).lower() if isinstance(v,bool) else str(v))
for g in r['workSummary']:
 ts=[t for t in r['rows'] if t['policyVersion']==g['policyVersion']];assert g['trials']==len(ts)
 for out,field in [('cardReads','cardReads'),('detailReads','detailReads'),('rewrites','manualRewrites'),('correctionAttempts','correctionAttempts')]:assert g[out]==sum(t[field] for t in ts)
 assert g['budgetStops']==sum(t['termination'] in ['time-budget','action-budget'] for t in ts)
assert 'V5.3 / V5.4 recovery validation' in (root/'report.html').read_text()
subprocess.run(['node','tests/replay-v54.mjs',str(root)],check=True)
print(f'Verified {len(idx)} recovery trials and {len(r["pairs"])} pairs; complete traces, coverage, public gates, costs, frozen sources and artifacts. Recoveries: {sum(p["recovered"] for p in r["pairs"])}; regressions: {sum(p["regressed"] for p in r["pairs"])}.')
