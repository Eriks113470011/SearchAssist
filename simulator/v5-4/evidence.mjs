import {contentWords,words} from '../text.mjs';
import {distinguishingSupport} from '../recovery-v5-3.mjs';
const stem=w=>w.replace(/(ing|ers|ies|ed|es|s)$/,'');
// Bounded property descriptions, not a general semantic model. No records,
// fixture labels, IDs, target ranks or search results enter these definitions.
export const PROPERTY_RULES=Object.freeze([
 {id:'water-exposure',terms:['waterproof'],patterns:[/stay legible and firmly attached after immersion in water/,/remain readable and attached after soaking in water/,/stay legible after immersion in water and remain firmly attached/]},
 {id:'entry-level',terms:['introductory','beginner'],patterns:[/designed for first time learners/,/teach the basics to complete beginners/]},
 {id:'carriable',terms:['portable'],patterns:[/can be carried by one person/,/fit in a carrying bag for use at different sites/]},
 {id:'money-return',terms:['refundable'],patterns:[/returned in full after/,/paid back to the payer when/]},
 {id:'repeat-use',terms:['reusable'],patterns:[/can be cleaned and used again/,/designed for repeated use after washing/]},
 {id:'low-noise',terms:['quiet'],patterns:[/minimal background noise/,/low noise space for concentration/]},
 {id:'thermal-barrier',terms:['insulated'],patterns:[/thermal barrier to keep contents at a stable temperature/,/thermal layer that slows heat transfer/]},
 {id:'variable-setting',terms:['adjustable'],patterns:[/height that can be changed by the user/,/allow the user to change the angle/]}
]);
const negative=/\b(?:not|no|never|cannot|can t|without|false|hypothetical|example only|illustration only)\b/;
export function paraphraseSupport(constraints,evidence,attendedText,title='') {
 const base=distinguishingSupport(constraints,evidence,attendedText,title);
 // Remove the paid title once. Descriptive proof must identify the requested
 // object in the same clause; a matching title cannot supply those anchors.
 const body=String(attendedText??'').replace(title,'');
 const clauses=body.split(/[.;!\n]|\bbut\b/i).map(s=>words(s).join(' ')).filter(Boolean);
 const properties=new Set(PROPERTY_RULES.flatMap(r=>r.terms.map(stem)));
 const anchors=base.terms.filter(t=>!properties.has(t));
 const proof=[];
 for(const term of base.missing){
  const rule=PROPERTY_RULES.find(r=>r.terms.some(t=>stem(t)===term));if(!rule)continue;
  for(const clause of clauses){
   if(negative.test(clause))continue;
   const visible=new Set(contentWords(clause).map(stem));
   if(anchors.length<2||!anchors.every(t=>visible.has(t)))continue;
   const match=rule.patterns.map(p=>clause.match(p)).find(Boolean);
   if(match){proof.push({term,rule:rule.id,clause,phrase:match[0],anchors:[...anchors],source:'paid-description'});break;}
  }
 }
 const supported=base.missing.filter(t=>proof.some(p=>p.term===t));
 const positiveParaphrase=base.missing.length>0&&base.matched.length>=base.minimum&&supported.length===base.missing.length;
 return {...base,version:'public-paraphrase-support-v5.4',positiveParaphrase,paraphraseEvidence:proof,
  sufficient:base.sufficient||positiveParaphrase,complete:base.complete||positiveParaphrase,
  coverage:positiveParaphrase?1:base.coverage};
}
