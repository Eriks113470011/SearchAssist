import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {createPolicy} from './policy.mjs';
import {randomUnit} from './random.mjs';
import {actionCost} from './timing.mjs';

// Shared instrumentation only: policy, evidence, draw keys, costs and budgets remain frozen.
// No evaluator answers are accepted here. selectionId is consulted after terminal execution.
export async function driveChallenge({adapter,prompt,query,profile,config,agentKey,taskKey,signal,beforeAction=async()=>{}}) {
  const draw=(...keys)=>randomUnit(config.masterSeed,agentKey,taskKey,...keys);
  const policy=createPolicy(prompt,query,profile,draw,config.policyVersion),trace=[],ledger=[],steps=[],occurrences={};
  let active=0,termination='action-budget',selectedId=null,finalQuery=query,terminalHandle;
  const acquire={type:'acquire_task',reason:'Read the public task prompt and the prefilled query; no typing is charged.'};
  const first=actionCost(acquire,{readingText:prompt+' '+query,keyCount:0,clicks:0,waits:0},config.timing,profile.timeScale,draw,0);
  if(first.durationMs<=config.limits.maxModeledActiveMs){ledger.push(first);trace.push({...acquire,modeledAtMs:0,durationMs:first.durationMs});active=first.durationMs;}
  else termination='time-budget';
  if(termination!=='time-budget')for(let i=0;i<config.limits.maxActionsPerTrial;i++) {
    signal?.throwIfAborted();
    const observation=await adapter.observe(),action=policy.decide(structuredClone(observation),config.limits),preview=await adapter.preview(action);
    const cost=actionCost(action,preview,config.timing,profile.timeScale,draw,occurrences[action.type]??0);
    const step={observation,action,preview,cost,decisionEvidence:policy.inspect(action.handle)};
    steps.push(structuredClone(step));await beforeAction(step,i);
    if(active+cost.durationMs>config.limits.maxModeledActiveMs){termination='time-budget';trace.push({type:'budget_stop',reason:'The next action would exceed the modeled-time limit.',attemptedAction:action.type,modeledAtMs:active,durationMs:0});break;}
    const result=await adapter.execute(action);policy.receive(structuredClone(result));
    // The real app starts the following task on submission; never read that task as this query.
    finalQuery=['submit','skip'].includes(action.type)?observation.query:(await adapter.observe()).query;
    trace.push({...action,decisionEvidence:step.decisionEvidence,...(result.card?{evidenceAfter:policy.inspect(result.card.handle)}:{}),
      queryBefore:observation.query,queryAfter:finalQuery,modeledAtMs:active,durationMs:cost.durationMs,
      ...(result.card?{attendedText:result.card.text}:{}),...(result.suggestion?{attendedSuggestion:result.suggestion.query}:{})});
    ledger.push(cost);active+=cost.durationMs;occurrences[action.type]=(occurrences[action.type]??0)+1;
    if(action.type==='submit'){termination='submitted';terminalHandle=action.handle;break;}
    if(action.type==='skip'){termination='agent-skip';break;}
  }
  if(termination==='submitted')selectedId=adapter.selectionId(terminalHandle);
  return {selectedId,termination,finalQuery,modeledActiveMs:active,actions:trace.filter(t=>!['acquire_task','budget_stop'].includes(t.type)).length,
    manualRewrites:trace.filter(t=>t.type==='rewrite').length,resultOpens:trace.filter(t=>t.type==='open_details').length,trace,ledger,steps};
}
export function verifyModelDriver(instrumented,frozen) {
  for(const key of ['selectedId','termination','finalQuery','modeledActiveMs','actions','manualRewrites','resultOpens','trace','ledger'])assert.deepEqual(instrumented[key],frozen[key],`Instrumented driver differs from frozen model: ${key}`);
}
export function compareStep(model,browser,index) {
  if(!model||!browser)return {index,kind:'action-count',model:model??null,browser:browser??null};
  for(const [key,kind] of [['observation','observation'],['action','decision'],['preview','attended-evidence'],['decisionEvidence','policy-evidence'],['cost','modeled-cost']])
    if(!isDeepStrictEqual(model[key],browser[key]))return {index,kind,model:model[key],browser:browser[key]};
  return null;
}
export function compareRunners(model,browser) {
  let firstDifference=null;
  for(let i=0;i<Math.max(model.steps.length,browser.steps.length)&&!firstDifference;i++)firstDifference=compareStep(model.steps[i],browser.steps[i],i);
  const outcomeMatch=model.outcome===browser.outcome,selectionMatch=model.selectedId===browser.selectedId,terminationMatch=model.termination===browser.termination;
  if(!firstDifference&&(!outcomeMatch||!selectionMatch||!terminationMatch))firstDifference={kind:'terminal',index:null,model:{outcome:model.outcome,selectedId:model.selectedId,termination:model.termination},browser:{outcome:browser.outcome,selectedId:browser.selectedId,termination:browser.termination}};
  return {outcomeMatch,selectionMatch,terminationMatch,traceMatch:!firstDifference,modeledCostMatch:model.modeledActiveMs===browser.modeledActiveMs,
    deltaModeledActiveMs:browser.modeledActiveMs-model.modeledActiveMs,firstDifference};
}
