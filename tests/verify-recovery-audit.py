from frozen_source import without_v53_registration
"""Complete frozen-source, coverage, intervention, outcome, cost and artifact checks.
Controls are failure-conditioned diagnostics, not net/global policy performance.
"""
import csv,gzip,hashlib,itertools,json,math,subprocess,sys
from pathlib import Path
root=Path(sys.argv[1]);digest=lambda b:hashlib.sha256(b).hexdigest()
m=json.loads((root/'manifest.json').read_text());r=json.loads((root/'audit.json').read_text())
assert m['format']=='searchassist-recovery-audit-manifest' and r['format']=='searchassist-v5.2-recovery-audit'
assert m['runner']==r['runner']=='model' and m['policyVersion']=='v5.2' and r['humanRatings'] is None and r['dataOrigin']=='synthetic' and r['calibrationStatus']=='uncalibrated'
assert set(p.name for p in root.iterdir())=={'manifest.json'}|{f['path'] for f in m['files']}
for f in m['files']:
 p=Path(f['path']);assert not p.is_absolute() and '..' not in p.parts;b=(root/p).read_bytes();assert len(b)==f['bytes'] and digest(b)==f['sha256']
for f in m['sourceFiles']:assert digest(Path(f['path']).read_bytes())==f['sha256'],f['path']
freeze=json.loads(Path('simulator/recovery-v5-2-freeze.json').read_text())
for f in freeze['sourceFiles']:assert digest(without_v53_registration(f['path'],Path(f['path']).read_text()).encode())==f['sha256'],f['path']
b=Path('tests/fixtures/recovery-v5-2-audit-reference.json').read_bytes();assert digest(b)==m['referenceSha256']=='88bb71afe1aebd9858576f6251abb7998a67b337f4dc8578778a9266942471ac';ref=json.loads(b);assert r['reference']==ref
assert r['config']==json.loads((root/'config.json').read_text())==dict(format='searchassist-recovery-audit-config',schemaVersion=1)
assert digest((root/'config.json').read_bytes())==m['configSha256']
assert r['baselineConfig']==ref['config']==json.loads(Path('configs/validation-recovery-v5-2-evaluation.json').read_text())
suite=json.loads(Path('simulator/recovery-v5-2-cases.json').read_text());assert digest(Path('simulator/recovery-v5-2-cases.json').read_bytes())==ref['casesSha256']==freeze['freshCasesSha256']
assert r['cases']==[c for c in suite['cases'] if c['split']=='evaluation'];cases={c['id']:c for c in r['cases']}
config=r['baselineConfig'];fields=['seed','policyVersion','profile','caseId','condition','recordOrder'];key=lambda t:tuple(t[k] for k in fields)
rows=r['baselineRows'];idx={key(t):t for t in rows};assert len(idx)==len(rows)==6480
assert set(idx)==set(itertools.product(config['seeds'],config['policyVersions'],config['profiles'],cases,config['conditions'],config['recordOrders']))
accepted=lambda o:o in ['correct-selection','correct-abstention']
classify=lambda sel,ids:('correct-selection' if sel in ids else 'wrong-selection') if sel is not None else ('answerable-skip' if ids else 'correct-abstention')
for t in rows:assert t['outcome']==classify(t['selectedId'],cases[t['caseId']]['acceptableIds'])
residual=[t for t in rows if t['policyVersion']=='v5.2' and not accepted(t['outcome'])];assert residual==ref['failures']
idkey=lambda t:json.dumps([t[k] for k in ['seed','profile','caseId','condition','recordOrder']],separators=(',',':'))
failures={f['id']:f for f in r['failures']};assert len(failures)==len(r['failures'])==32 and set(failures)=={idkey(t) for t in residual}
summary=r['summary'];assert (summary['baselineTrials'],summary['v52Trials'],summary['residualTrials'],summary['controlTrials'])==(6480,3240,32,96)
assert summary['baseline']==ref['summaries']
for g in summary['baseline']:
 rs=[t for t in rows if t['policyVersion']==g['policyVersion']];assert g['tasks']==len(rs)
 for o in ['correct-selection','wrong-selection','answerable-skip','correct-abstention']:assert g[o]==sum(t['outcome']==o for t in rs)
 assert math.isclose(g['meanModeledActiveMs'],sum(t['modeledActiveMs'] for t in rs)/len(rs),rel_tol=1e-12)
defs={
 'require-complete-only':({}, {}, dict(requireComplete=True,replaceUninformativeTitle=False)),
 'inspect-two-more-only':('scan',{},dict(requireComplete=False,replaceUninformativeTitle=False)),
 'complete-and-inspect-two-more':('scan',{},dict(requireComplete=True,replaceUninformativeTitle=False)),
 'time-plus-5000-only':({},'time',dict(requireComplete=False,replaceUninformativeTitle=False)),
 'replace-uninformative-title-only':({}, {},dict(requireComplete=False,replaceUninformativeTitle=True)),
 'replacement-and-time-plus-5000':({},'time',dict(requireComplete=False,replaceUninformativeTitle=True))}
# Pull profile/default definitions only, not any policy or intervention code.
base_config=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {validateConfig,PROFILES} from './simulator/config.mjs';console.log(JSON.stringify({config:validateConfig(),profiles:PROFILES}));"],text=True))
expected_traces=set();controls=[]
for t in residual:
 f=failures[idkey(t)];assert f['id']==idkey(t) and f['baselineParity']
 for k,v in t.items():assert f[k]==v
 d=f['diagnostic'];profile=base_config['profiles'][f['profile']];assert d['configuredScanLimit']==profile['scanLimit'] and d['extraInspectionAllowance']==3 and d['initialInspectionBound']==profile['scanLimit']+3
 assert d['targetReturned']==any(x['rank'] is not None for q in d['queries'] for x in q['acceptableRanks'])
 assert d['targetInspected']==any(x['acceptable'] for x in d['inspections'])
 expected_names=list(defs)[:3] if f['outcome']=='wrong-selection' else list(defs)[3:]
 assert [c['name'] for c in f['controls']]==expected_names
 if f['outcome']=='wrong-selection':
  assert f['caseId']=='eval-botanical' and f['recordOrder']=='original' and f['group']=='partial-evidence-before-rank-six'
  assert f['profile'] in ['first-result-chooser','limited-vocabulary'] and not d['targetInspected']
  assert d['queries'][0]['acceptableRanks'][0]['rank']==6 and d['initialInspectionBound']<6
  e=d['submission'];assert e['constraints']['qualified'] and e['detailsVerified'] and e['recoverySupport']['sufficient'] and not e['recoverySupport']['complete']
  assert d['missingServiceTerms']==[x for x in e['recoverySupport']['terms'] if x not in e['recoverySupport']['matched']]==['specimen']
 else:
  assert f['caseId']=='eval-many-distractors' and f['profile']=='careful-scanner' and f['condition']=='C' and f['group']=='repeated-result-rewrite-before-time-stop'
  assert f['termination']=='time-budget' and d['targetInspected'] and d['queries'][1]['sameResultOrderAsPrevious']
  p=d['budgetProposal'];assert p['action']['type']=='submit' and p['decisionEvidence']['detailsVerified'] and p['decisionEvidence']['recoverySupport']['complete']
  assert p['projectedActiveMs']==p['elapsedMs']+p['cost']['durationMs'] and p['shortfallMs']==p['projectedActiveMs']-120000>0
 expected_traces.add((f['id'],'baseline'))
 for c in f['controls']:
  po,lo,intervention=defs[c['name']];po={'scanLimit':profile['scanLimit']+2} if po=='scan' else po;lo={'maxModeledActiveMs':125000} if lo=='time' else lo
  assert c['profileOverride']==po and c['limitsOverride']==lo and c['intervention']==intervention
  assert c['outcome']==classify(c['selectedId'],cases[f['caseId']]['acceptableIds'])
  for delta,field in [('deltaModeledActiveMs','modeledActiveMs'),('deltaCardReads','cardReads'),('deltaRewrites','manualRewrites')]:assert c[delta]==c[field]-f[field]
  expected_traces.add((f['id'],c['name']));controls.append(c)
actual_traces=set();baseline_traces={}
with gzip.open(root/'traces.jsonl.gz','rt') as stream:
 for line in stream:
  t=json.loads(line);k=(t['id'],t['control']);assert k in expected_traces and k not in actual_traces;actual_traces.add(k)
  f=failures[t['id']];row=f if t['control']=='baseline' else next(c for c in f['controls'] if c['name']==t['control'])
  cfg=t['config'];expected_cfg=dict(base_config['config'],masterSeed=f['seed'],policyVersion='v5.2',profiles=[f['profile']])
  expected_cfg['limits']=dict(expected_cfg['limits']);expected_cfg['profileOverrides']={}
  if t['control']!='baseline':
   expected_cfg['limits'].update(row['limitsOverride'])
   if row['profileOverride']:expected_cfg['profileOverrides']={f['profile']:row['profileOverride']}
   assert t['interventions']==row['interventions'] and t['budgetProposal']==row['budgetProposal']
  else:
   assert t['interventions']==[];baseline_traces[t['id']]=t['trace']
  assert cfg==expected_cfg
  assert sum(a['durationMs'] for a in t['trace'])==sum(a['durationMs'] for a in t['ledger'])==row['modeledActiveMs']<=cfg['limits']['maxModeledActiveMs']
  assert row['actions']==sum(a['type'] not in ['acquire_task','budget_stop'] for a in t['trace'])<=cfg['limits']['maxActionsPerTrial']
  for field,kind in [('manualRewrites','rewrite'),('cardReads','read_card'),('detailReads','read_details')]:assert row[field]==sum(a['type']==kind for a in t['trace'])
  assert row['manualRewrites']<=cfg['limits']['maxRewrites']
  for a in t['ledger']:assert sum(a[x] for x in ['readingMs','decisionMs','typingMs','pointClickMs','systemWaitMs'])==a['durationMs']
  for a in t['trace']:
   if a['type']=='submit':
    e=a['decisionEvidence'];assert e['eligible'] and e['score']>=e['threshold'] and e['detailsVerified'] and e['constraints']['qualified'] and e['recoverySupport']['sufficient']
    if t['control']=='complete-and-inspect-two-more':assert e['recoverySupport']['complete']
    assert any(x['type']=='read_details' and x['handle']==a['handle'] and x['durationMs']>0 and x['modeledAtMs']<a['modeledAtMs'] for x in t['trace'])
assert actual_traces==expected_traces and len(actual_traces)==128
for g in summary['groups']:assert g['trials']==sum(f['group']==g['group'] for f in failures.values())
assert sum(g['trials'] for g in summary['groups'])==32
assert {g['name'] for g in summary['controls']}==set(defs)
for g in summary['controls']:
 cs=[c for c in controls if c['name']==g['name']];assert g['trials']==len(cs)
 for out,o in [('correctSelection','correct-selection'),('wrongSelection','wrong-selection'),('answerableSkip','answerable-skip'),('correctAbstention','correct-abstention')]:assert g[out]==sum(c['outcome']==o for c in cs)
 for out,field in [('meanModeledActiveMs','modeledActiveMs'),('meanDeltaModeledActiveMs','deltaModeledActiveMs')]:assert math.isclose(g[out],sum(c[field] for c in cs)/len(cs),rel_tol=1e-12)
with (root/'baseline.csv').open() as stream:export=list(csv.DictReader(stream))
assert len(export)==6480
for exported,t in zip(export,rows):
 for k,v in t.items():assert exported[k]==('' if v is None else str(v).lower() if isinstance(v,bool) else str(v))
for filename,count in [('failures.csv',32),('controls.csv',96)]:
 with (root/filename).open() as stream:export=list(csv.DictReader(stream))
 assert len(export)==count
 for e in export:
  f=failures[e['id']];assert int(e['seed'])==f['seed'] and e['profile']==f['profile'] and e['caseId']==f['caseId'] and e['condition']==f['condition'] and e['recordOrder']==f['recordOrder']
  if filename=='controls.csv':
   c=next(c for c in f['controls'] if c['name']==e['control']);assert e['baselineOutcome']==f['outcome'] and e['controlOutcome']==c['outcome']
   for field in ['profileOverride','limitsOverride','intervention']:assert json.loads(e[field])==c[field]
   for field in ['deltaModeledActiveMs','deltaCardReads','deltaRewrites']:assert e[field]==str(c[field])
   target=c
  else:
   assert e['outcome']==f['outcome'] and e['group']==f['group']
   target=f
  for field in ['selectedId','termination','modeledActiveMs','cardReads','manualRewrites','traceSha256']:
   v=target[field];assert e[field]==('' if v is None else str(v))
html=(root/'report.html').read_text();assert 'not a new policy benchmark' in html and 'failure' in html and 'not additive gains' in html
subprocess.run(['node','tests/replay-recovery-audit.mjs',str(root)],check=True)
print('Verified frozen V5.2 audit: 6,480 baseline cells, 32 residuals, 96 diagnostic controls; exact source freezes, full trace coverage, public interventions and modeled costs.')
