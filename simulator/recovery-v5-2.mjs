import {contentWords} from './text.mjs';
import {recoveryQueries} from './recovery.mjs';

// Only public prompt text is copied. A basic vocabulary does not hide words
// already printed in the task; no records, aliases or evaluator answers are used.
export const copiedPromptQueries=(goal,startingQuery)=>recoveryQueries(goal,startingQuery,'broad');
const stem=w=>w.replace(/(ing|ers|ies|ed|es|s)$/,'');
const boilerplate='This is a synthetic entry in the SearchAssist study directory. It does not open an external service.';
export function recoverySupport(constraints,evidence,attendedText,title='') {
  const terms=[...new Set(constraints.serviceTerms.map(stem))];
  const visible=new Set(contentWords((title+' '+attendedText).replaceAll(boilerplate,'').replaceAll('DIRECTORY ENTRY','')).map(stem));
  const matched=terms.filter(t=>visible.has(t));
  // Keep the existing numeric topical/score thresholds. This separate evidence
  // gate prevents one shared service word from justifying a multi-term goal.
  // Existing title identity cues remain subject to every V5.1 constraint gate.
  const identity=!!evidence.queryCue,minimum=Math.min(2,terms.length);
  return {version:'public-service-support-v5.2',terms,matched,minimum,identity,
    sufficient:identity||matched.length>=minimum,
    complete:identity||matched.length===terms.length,
    coverage:terms.length?matched.length/terms.length:1};
}
