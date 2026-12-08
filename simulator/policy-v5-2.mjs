import {checkConstraints} from './constraints-v5-1.mjs';
import {scoreRecoveryEvidence} from './recovery.mjs';
import {copiedPromptQueries,recoverySupport} from './recovery-v5-2.mjs';
export const MAX_EXTRA_INSPECTIONS=3;
// This module receives public observations only. Do not import engine, data, study, runner or evaluator.
export function createPolicyV52(goal,startingQuery,profile,draw) {
  const memory=new Map(),tried=new Set([startingQuery.toLowerCase()]);let epoch=-1,inspected=0,rewrites=0,usedSuggestion=false;
  let suggestionRead=false,undone=false,pendingCorrection=null;
  const rewritesToTry=copiedPromptQueries(goal,startingQuery);
  function update(observation) {
    if(observation.epoch!==epoch){epoch=observation.epoch;memory.clear();inspected=0;suggestionRead=false;}
  }
  function observeCard(card) {
    let old=memory.get(card.handle);
    if(!old){old={handle:card.handle,position:card.position,text:card.text,explanationRead:false,detailsRead:false};memory.set(card.handle,old);inspected++;}
    if(card.kind==='explanation'){old.explanationRead=true;old.text+=' '+card.text;}
    if(card.kind==='details'){old.detailsRead=true;old.text+=' '+card.text;}
    const noise=(draw('recognition',epoch,card.position,card.kind)*2-1)*profile.recognitionNoise;
    if(card.title)old.title=card.title;
    if(card.kind==='card')old.cardText=card.text;
    if(card.kind==='explanation')old.explanationText=card.text;
    if(card.kind==='details')old.detailText=card.text;
    const text=old.detailsRead?old.detailText:[old.cardText,old.explanationText].filter(Boolean).join(' ');
    const evidence=scoreRecoveryEvidence(goal,text,{title:old.title??'',startingQuery}),rankBoost=profile.rankBias/(card.position+1);
    const summaryCheck=checkConstraints(goal,old.cardText??'',{title:old.title??''});
    const detailCheck=old.detailsRead?checkConstraints(goal,old.detailText??'',{title:old.title??''}):null;
    old.constraints={...summaryCheck,detailCheck,qualified:summaryCheck.qualified&&(!detailCheck||detailCheck.qualified),reason:detailCheck&&!detailCheck.qualified?'detail-'+detailCheck.reason:summaryCheck.reason};
    old.support=recoverySupport(old.constraints,evidence,text,old.title??'');
    old.score=evidence.overlap+rankBoost+noise;old.evidence={...evidence,rankBoost,noise,score:old.score,threshold:profile.threshold,source:card.kind,constraints:old.constraints,detailsVerified:old.detailsRead,recoverySupport:old.support};
    if(!old.constraints.qualified)old.rejected=true;
  }
  const qualified=c=>!c.rejected&&c.constraints.qualified&&c.evidence.eligible&&c.support.sufficient;
  const rankedMemory=()=>[...memory.values()].sort((a,b)=>Number(qualified(b))-Number(qualified(a))||b.support.coverage-a.support.coverage||b.score-a.score||a.position-b.position);
  function rewrite(query,{correction=false,titleQuery=false,correctsQuery=null}={}) {
    tried.add(query.toLowerCase());rewrites++;let typed=query;
    const slip=query.length>3&&draw('typing-slip',rewrites)<profile.typingErrorRate;
    if(slip){const i=Math.min(query.length-2,Math.floor(draw('slip-position',rewrites)*(query.length-1)));typed=query.slice(0,i)+query[i+1]+query[i]+query.slice(i+2);}
    tried.add(typed.toLowerCase());
    // Detect a mismatch using the next public query observation, not a search
    // result or private correctness feedback. A retry may also mistype.
    pendingCorrection=correction?null:{intended:query,typed};
    return {type:'rewrite',query:typed,intendedQuery:query,typingSlip:slip,correctionAttempt:correction,correctsQuery,
      reason:correction?'Retype one observed query/intention mismatch within the unchanged rewrite budget.':titleQuery?'Refine using an attended eligible title.':'Copy a topical term or phrase already visible in the public prompt.'};
  }
  return {
    inspect(handle) {const c=handle?memory.get(handle):rankedMemory()[0];return c?structuredClone({handle:c.handle,position:c.position,...c.evidence}):null;},
    receive(result) {
      if(result.card)observeCard(result.card);
      if(result.suggestion){suggestionRead=true;tried.add(result.suggestion.query.toLowerCase());}
    },
    decide(observation,limits) {
      update(observation);
      if(!observation.openDetail&&pendingCorrection){
        const pending=pendingCorrection;pendingCorrection=null;
        if(observation.query===pending.typed&&pending.typed!==pending.intended&&rewrites<limits.maxRewrites)return rewrite(pending.intended,{correction:true,correctsQuery:pending.typed});
      }
      if(observation.openDetail){
        const candidate=memory.get(observation.openDetail);
        if(candidate&&!candidate.detailsRead)return {type:'read_details',handle:observation.openDetail,reason:'Verify attended evidence before submission, including required constraints.'};
        if(candidate&&qualified(candidate)&&candidate.score>=profile.threshold)return {type:'submit',handle:observation.openDetail,reason:'The charged details satisfy the existing constraint gates and the attended service-support gate.'};
        if(candidate)candidate.rejected=true;
        return {type:'close_details',reason:'Reject the candidate and inspect alternatives; evidence does not justify submission.'};
      }
      const ranked=rankedMemory(),best=ranked.find(c=>qualified(c)&&(c.score>=profile.threshold||!c.detailsRead));
      const inspectionBound=Math.min(observation.totalResults,profile.scanLimit+MAX_EXTRA_INSPECTIONS);
      const unread=observation.candidates.find(c=>!memory.has(c.handle));
      const compareMore=best&&!best.support.complete&&inspected<inspectionBound&&(unread||observation.moreAvailable);
      if(compareMore&&unread)return {type:'read_card',handle:unread.handle,reason:'Inspect a paid alternative because attended service evidence is incomplete.'};
      if(compareMore&&observation.moreAvailable)return {type:'show_more',reason:'Expose alternatives within the bounded contrastive inspection allowance.'};
      if(best && (inspected>=Math.min(profile.scanLimit,observation.totalResults)||profile.scanLimit===1)) {
        if(observation.explanationsAvailable&&!best.explanationRead&&draw('read-explanation',epoch,best.position)<profile.explanationAttention)return {type:'read_explanation',handle:best.handle,reason:'Attend to the visible matching explanation.'};
        if(best.evidence.eligible&&(best.score>=profile.threshold||!best.detailsRead)) {
          return {type:'open_details',handle:best.handle,read:false,reason:'Open a qualifying candidate for a charged detail check before submission.'};
        }
      }
      if(unread&&inspected<inspectionBound)return {type:'read_card',handle:unread.handle,reason:'Inspect a visible alternative; rejected or unverified candidates cannot be submitted.'};
      if(observation.moreAvailable&&inspected<inspectionBound)return {type:'show_more',reason:'Inspect additional public results.'};
      if(observation.suggestionAvailable&&!usedSuggestion&&draw('accept-suggestion',epoch)<profile.suggestionAcceptance) {
        if(!suggestionRead)return {type:'read_suggestion',reason:'Inspect the available correction before accepting it.'};
        usedSuggestion=true;return {type:'apply_suggestion',reason:'Try the inspected correction; no outcome feedback is available.'};
      }
      if(observation.undoAvailable&&usedSuggestion&&!undone&&(!best||!best.evidence.eligible||best.score<profile.threshold)){undone=true;return {type:'undo_suggestion',reason:'Insufficient evidence after a correction; restore the earlier query.'};}
      if(rewrites<limits.maxRewrites) {
        const titleQueries=profile.vocabulary==='broad'?ranked.filter(c=>!c.rejected&&c.evidence.eligible&&c.title).map(c=>c.title):[];
        const query=[...titleQueries,...rewritesToTry].find(q=>q.length<=256&&!tried.has(q.toLowerCase()));
        if(query)return rewrite(query,{titleQuery:titleQueries.includes(query)});
      }
      return {type:'skip',reason:'No inspected candidate has sufficient qualifying evidence and no configured recovery remains.'};
    }
  };
}
