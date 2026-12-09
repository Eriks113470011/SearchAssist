import {contentWords,words} from './text.mjs';
import {recoverySupport,copiedPromptQueries} from './recovery-v5-2.mjs';
export const normalizeQuery=text=>words(text).join(' ');
const stem=w=>w.replace(/(ing|ers|ies|ed|es|s)$/,'');
// Generic provision/request verbs describe the relation, rather than a service object.
const relations=new Set('serve serving provide providing offer offering obtain obtaining request requesting locate locating search searching'.split(' ').map(stem));
// Bounded lexical hypothesis, not semantic equivalence: tolerate one absent
// literal term only when three distinct service terms are positively attended.
// Two-word partial matches for a three-concept task must keep searching.
export function distinguishingSupport(constraints,evidence,text,title='') {
 const concepts={...constraints,serviceTerms:constraints.serviceTerms.filter(t=>!relations.has(stem(t)))};
 const base=recoverySupport(concepts,evidence,text,title),missing=base.terms.filter(t=>!base.matched.includes(t));
 const complete=missing.length===0,paraphraseAllowance=missing.length===1&&base.matched.length>=3;
 return {...base,version:'public-distinguishing-support-v5.3',missing,complete,paraphraseAllowance,
  sufficient:base.sufficient&&(base.identity||complete||paraphraseAllowance)};
}
// Only paid titles/text and public prompt terms enter this proposal ranking.
// A title can improve phrase rank without adding a goal word; diversity is a
// heuristic for trying it, not an oracle for its unseen search result set.
export function recoveryProposals(goal,startingQuery,currentQuery,candidates,tried) {
 const titles=candidates.map(c=>c.title).filter(Boolean),diverse=new Set(titles.map(normalizeQuery)).size>1;
 const seen=new Set(candidates.flatMap(c=>contentWords(c.cardText??'').map(stem)));
 const prompt=copiedPromptQueries(goal,startingQuery),missing=prompt.filter(q=>contentWords(q).some(w=>!seen.has(stem(w))));
 const titleQueries=diverse?titles.filter(t=>normalizeQuery(t)!==normalizeQuery(currentQuery)):[];
 const order=[...missing,...titleQueries,...prompt];
 return [...new Set(order)].filter(q=>q.length<=256&&!tried.has(normalizeQuery(q))).map(query=>({query,titleQuery:titleQueries.includes(query)}));
}
