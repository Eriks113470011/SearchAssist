// Versioned diagnostic harness. Baseline trace/cost parity with the frozen runner
// is asserted for every audited residual before any intervention is interpreted.
import {createDiagnosticPolicy} from './recovery-audit-driver.mjs';
import {createModelAdapter} from './model-adapter.mjs';
import {randomUnit} from './random.mjs';
import {actionCost} from './timing.mjs';

export function diagnosticTrial({task,condition,profile,config,agentKey,taskKey,records,intervention={}}){
  const draw=(...keys)=>randomUnit(config.masterSeed,agentKey,taskKey,...keys);
  const adapter=createModelAdapter({condition,initialQuery:task.query,records});
  const policy=createDiagnosticPolicy(task.prompt,task.query,profile,draw,intervention),trace=[],ledger=[],occurrences={};
  let active=0,selectedId=null,termination='action-budget',budgetProposal=null;
  const acquire={type:'acquire_task',reason:'Read the public task prompt and the prefilled query; no typing is charged.'};
  const initial=actionCost(acquire,{readingText:task.prompt+' '+task.query,keyCount:0,clicks:0,waits:0},config.timing,profile.timeScale,draw,0);
  if(initial.durationMs<=config.limits.maxModeledActiveMs){ledger.push(initial);trace.push({...acquire,modeledAtMs:0,durationMs:initial.durationMs});active+=initial.durationMs;}
  else termination='time-budget';
  if(termination!=='time-budget')for(let i=0;i<config.limits.maxActionsPerTrial;i++){
    const observation=adapter.observe(),action=policy.decide(structuredClone(observation),config.limits),preview=adapter.preview(action);
    const cost=actionCost(action,preview,config.timing,profile.timeScale,draw,occurrences[action.type]??0);
    if(active+cost.durationMs>config.limits.maxModeledActiveMs){
      termination='time-budget';
      budgetProposal={action:structuredClone(action),decisionEvidence:policy.inspect(action.handle),cost,elapsedMs:active,projectedActiveMs:active+cost.durationMs,shortfallMs:active+cost.durationMs-config.limits.maxModeledActiveMs};
      trace.push({type:'budget_stop',reason:'The next action would exceed the modeled-time limit.',attemptedAction:action.type,modeledAtMs:active,durationMs:0});break;
    }
    const decisionEvidence=policy.inspect(action.handle),result=adapter.execute(action);policy.receive(structuredClone(result));
    trace.push({...action,decisionEvidence,...(result.card?{evidenceAfter:policy.inspect(result.card.handle)}:{}),queryBefore:observation.query,queryAfter:adapter.observe().query,modeledAtMs:active,durationMs:cost.durationMs,
      ...(result.card?{attendedText:result.card.text}:{}),...(result.suggestion?{attendedSuggestion:result.suggestion.query}:{})});
    ledger.push(cost);active+=cost.durationMs;occurrences[action.type]=(occurrences[action.type]??0)+1;
    if(action.type==='submit'){selectedId=adapter.selectionId(action.handle);termination='submitted';break;}
    if(action.type==='skip'){termination='agent-skip';break;}
  }
  return {selectedId,termination,finalQuery:adapter.observe().query,modeledActiveMs:active,
    actions:trace.filter(a=>!['acquire_task','budget_stop'].includes(a.type)).length,manualRewrites:trace.filter(a=>a.type==='rewrite').length,
    cardReads:trace.filter(a=>a.type==='read_card').length,detailReads:trace.filter(a=>a.type==='read_details').length,
    trace,ledger,interventions:policy.events,budgetProposal};
}
