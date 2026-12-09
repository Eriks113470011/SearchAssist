"""Independent reconstruction of the declared positive-description rule."""
import re,unicodedata
stem=lambda w:re.sub(r'(ing|ers|ies|ed|es|s)$','',w)
stop=set('a an the for of to and or in on at with your you this that is it find used get from by as into can be its'.split())
def words(s):return re.findall(r'[a-z0-9]+',''.join(c for c in unicodedata.normalize('NFKD',s).lower() if not unicodedata.combining(c)))
def content(s):return list(dict.fromkeys(w for w in words(s) if len(w)>2 and w not in stop))
rules=[
 ('water-exposure',['waterproof'],['stay legible and firmly attached after immersion in water','remain readable and attached after soaking in water','stay legible after immersion in water and remain firmly attached']),
 ('entry-level',['introductory','beginner'],['designed for first time learners','teach the basics to complete beginners']),
 ('carriable',['portable'],['can be carried by one person','fit in a carrying bag for use at different sites']),
 ('money-return',['refundable'],['returned in full after','paid back to the payer when']),
 ('repeat-use',['reusable'],['can be cleaned and used again','designed for repeated use after washing']),
 ('low-noise',['quiet'],['minimal background noise','low noise space for concentration']),
 ('thermal-barrier',['insulated'],['thermal barrier to keep contents at a stable temperature','thermal layer that slows heat transfer']),
 ('variable-setting',['adjustable'],['height that can be changed by the user','allow the user to change the angle'])]
negative=re.compile(r'\b(?:not|no|never|cannot|can t|without|false|hypothetical|example only|illustration only)\b')
def verify_support(e,details,version):
 support=e['recoverySupport'];relations={stem(w) for w in 'serve serving provide providing offer offering obtain obtaining request requesting locate locating search searching'.split()}
 terms=list(dict.fromkeys(stem(w) for w in e['constraints']['serviceTerms'] if stem(w) not in relations))
 title=e['attendedTitle'];boiler='This is a synthetic entry in the SearchAssist study directory. It does not open an external service.'
 visible={stem(w) for w in content((title+' '+details).replace(boiler,'').replace('DIRECTORY ENTRY',''))}
 matched=[w for w in terms if w in visible];missing=[w for w in terms if w not in matched];identity=bool(e['queryCue']);minimum=min(2,len(terms));complete=not missing;allowance=len(missing)==1 and len(matched)>=3
 inherited=(identity or len(matched)>=minimum) and (identity or complete or allowance)
 assert support['terms']==terms and support['matched']==matched and support['missing']==missing and support['minimum']==minimum and support['identity']==identity
 assert support['paraphraseAllowance']==allowance
 if version=='v5.3':assert support['complete']==complete and support['sufficient']==inherited;return
 assert support['version']=='public-paraphrase-support-v5.4'
 properties={stem(t) for _,ts,_ in rules for t in ts};anchors=[t for t in terms if t not in properties]
 clauses=[' '.join(words(s)) for s in re.split(r'[.;!\n]|\bbut\b',details.replace(title,'',1),flags=re.I)];proof=[]
 for term in missing:
  rule=next((r for r in rules if any(stem(t)==term for t in r[1])),None)
  if rule is None:continue
  for clause in clauses:
   if negative.search(clause):continue
   visible={stem(w) for w in content(clause)}
   if len(anchors)<2 or not all(t in visible for t in anchors):continue
   phrase=next((p for p in rule[2] if re.search(p,clause)),None)
   if phrase is not None:proof.append(dict(term=term,rule=rule[0],clause=clause,phrase=phrase,anchors=anchors,source='paid-description'));break
 supported=[t for t in missing if any(p['term']==t for p in proof)]
 positive=bool(missing) and len(matched)>=minimum and len(supported)==len(missing)
 assert support['paraphraseEvidence']==proof and support['positiveParaphrase']==positive
 assert support['sufficient']==(inherited or positive) and support['complete']==(complete or positive)
 assert support['coverage']==(1 if positive else len(matched)/len(terms) if terms else 1)
