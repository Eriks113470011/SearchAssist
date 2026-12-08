// Diagnostic execution only. The production V5.2 policy and registry stay frozen.
// Interventions receive public observations, the policy's own proposed actions,
// attended evidence and the same keyed draws. No records or answer keys enter them.
import {createPolicyV52} from './policy-v5-2.mjs';
import {copiedPromptQueries} from './recovery-v5-2.mjs';
import {scoreEvidence} from './relevance.mjs';
import {contentWords} from './text.mjs';

export function createDiagnosticPolicy(goal,startingQuery,profile,draw,{requireComplete=false,replaceUninformativeTitle=false}={}) {
  const policy=createPolicyV52(goal,startingQuery,profile,draw),events=[],issued=new Set([startingQuery.toLowerCase()]);
  const topics=new Set(scoreEvidence(goal,'').topicTerms),topicSet=q=>contentWords(q).filter(t=>topics.has(t)).sort().join('|');
  let stopAfterVeto=false,physicalRewrites=0;
  return {events,inspect:handle=>policy.inspect(handle),receive:result=>policy.receive(result),
    decide(observation,limits){
      issued.add(observation.query.toLowerCase());
      if(stopAfterVeto)return {type:'skip',reason:'Diagnostic abstention after a vetoed incomplete-evidence submission; this is not successful retrieval.'};
      const proposed=policy.decide(observation,limits),evidence=policy.inspect(proposed.handle);
      if(requireComplete&&proposed.type==='submit'&&!evidence.recoverySupport.complete){
        events.push({kind:'incomplete-submission-veto',epoch:observation.epoch,handle:proposed.handle,proposedAction:structuredClone(proposed),evidence:structuredClone(evidence)});
        stopAfterVeto=true;
        return {type:'close_details',reason:'Diagnostic guard closes the dialog before abstaining because service evidence is incomplete.'};
      }
      if(proposed.type==='rewrite'){
        physicalRewrites++;
        const intended=proposed.intendedQuery;
        if(replaceUninformativeTitle&&proposed.reason==='Refine using an attended eligible title.'&&topicSet(intended)===topicSet(observation.query)){
          const replacement=copiedPromptQueries(goal,startingQuery).find(q=>!issued.has(q.toLowerCase())&&topicSet(q)!==topicSet(observation.query));
          if(replacement){
            let typed=replacement;const slip=replacement.length>3&&draw('typing-slip',physicalRewrites)<profile.typingErrorRate;
            if(slip){const i=Math.min(replacement.length-2,Math.floor(draw('slip-position',physicalRewrites)*(replacement.length-1)));typed=replacement.slice(0,i)+replacement[i+1]+replacement[i]+replacement.slice(i+2);}
            events.push({kind:'public-prompt-replacement',epoch:observation.epoch,observedQuery:observation.query,proposedAction:structuredClone(proposed),replacement,typed,typingSlip:slip});
            issued.add(typed.toLowerCase());
            // The original policy has already advanced its intention state. This
            // action replacement leaves that state intact; this side effect is
            // explicit and does not implement a proposed successor policy.
            return {...proposed,query:typed,intendedQuery:replacement,typingSlip:slip,diagnosticReplacement:true,
              reason:'Diagnostic replacement of an uninformative attended-title rewrite with a visible prompt term.'};
          }
        }
        issued.add(proposed.query.toLowerCase());
      }
      return proposed;
    }
  };
}
