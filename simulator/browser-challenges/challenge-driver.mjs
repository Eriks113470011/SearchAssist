import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {createPolicy} from '../policy.mjs';
import {randomUnit} from '../random.mjs';
import {actionCost} from '../timing.mjs';

// Shared instrumentation only: policy, evidence, draw keys, costs and budgets remain frozen.
// No evaluator answers are accepted here. selectionId is consulted after terminal execution.
export async function driveChallenge({adapter,prompt,query,profile,config,agentKey,taskKey,signal,beforeAction=async()=>{},afterAction=async()=>{}}) {
  const draw=(...keys)=>randomUnit(config.masterSeed,agentKey,taskKey,...keys);
  const policy=createPolicy(prompt,query,profile,draw,config.policyVersion),trace=[],ledger=[],steps=[],occurrences={};
  let active=0,termination='action-budget',selectedId=null,finalQuery=query,terminalHandle,pendingAction=null;
  const snapshot=()=>({selectedId,termination,finalQuery,modeledActiveMs:active,actions:trace.filter(t=>!['acquire_task','budget_stop'].includes(t.type)).length,
    manualRewrites:trace.filter(t=>t.type==='rewrite').length,resultOpens:trace.filter(t=>t.type==='open_details').length,trace,ledger,steps});
  try {
  const acquire={type:'acquire_task',reason:'Read the public task prompt and the prefilled query; no typing is charged.'};
  const first=actionCost(acquire,{readingText:prompt+' '+query,keyCount:0,clicks:0,waits:0},config.timing,profile.timeScale,draw,0);
  if(first.durationMs<=config.limits.maxModeledActiveMs){ledger.push(first);trace.push({...acquire,modeledAtMs:0,durationMs:first.durationMs});active=first.durationMs;}
  else termination='time-budget';
  if(termination!=='time-budget')for(let i=0;i<config.limits.maxActionsPerTrial;i++) {
    pendingAction={index:i,stage:'observe'};
    signal?.throwIfAborted();
    const observation=await adapter.observe();pendingAction.observation=structuredClone(observation);pendingAction.stage='decide';
    const action=policy.decide(structuredClone(observation),config.limits);pendingAction.action=structuredClone(action);pendingAction.stage='preview';
    const preview=await adapter.preview(action);pendingAction.preview=structuredClone(preview);
    const cost=actionCost(action,preview,config.timing,profile.timeScale,draw,occurrences[action.type]??0);
    const step={observation,action,preview,cost,decisionEvidence:policy.inspect(action.handle)};
    pendingAction.cost=structuredClone(cost);pendingAction.stage='before-action';
    steps.push(structuredClone(step));await beforeAction(step,i);
    if(active+cost.durationMs>config.limits.maxModeledActiveMs){termination='time-budget';trace.push({type:'budget_stop',reason:'The next action would exceed the modeled-time limit.',attemptedAction:action.type,modeledAtMs:active,durationMs:0});pendingAction=null;break;}
    pendingAction.stage='execute';const result=await adapter.execute(action);
    pendingAction.result=structuredClone(result);pendingAction.stage='receive';policy.receive(structuredClone(result));
    pendingAction.stage='observe-after';
    // The real app starts the following task on submission; never read that task as this query.
    finalQuery=['submit','skip'].includes(action.type)?observation.query:(await adapter.observe()).query;
    trace.push({...action,decisionEvidence:step.decisionEvidence,...(result.card?{evidenceAfter:policy.inspect(result.card.handle)}:{}),
      queryBefore:observation.query,queryAfter:finalQuery,modeledAtMs:active,durationMs:cost.durationMs,
      ...(result.card?{attendedText:result.card.text}:{}),...(result.suggestion?{attendedSuggestion:result.suggestion.query}:{})});
    ledger.push(cost);active+=cost.durationMs;occurrences[action.type]=(occurrences[action.type]??0)+1;
    if(action.type==='submit'){termination='submitted';terminalHandle=action.handle;}
    if(action.type==='skip')termination='agent-skip';
    pendingAction=null;await afterAction({trace,ledger},i);
    if(['submit','skip'].includes(action.type))break;
  }
  if(termination==='submitted')selectedId=adapter.selectionId(terminalHandle);
  return snapshot();
  } catch(error) {
    const failure=error instanceof Error?error:new Error(String(error));
    // Committed trace/costs stay separate from an in-flight action whose side effects may
    // be unknown. Preserve any returned result without pretending the action completed.
    failure.challengePartialTrial=structuredClone({...snapshot(),status:'failed',termination:'execution-error',pendingAction});
    throw failure;
  }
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
export function compareExecutedStep(model,browser,index) {
  const entry=index+1;
  for(const [key,kind] of [['trace','executed-trace'],['ledger','charged-ledger']])
    if(!isDeepStrictEqual(model[key][entry],browser[key][entry]))return {index:index<0?null:index,kind,entryIndex:entry,model:model[key][entry]??null,browser:browser[key][entry]??null};
  return null;
}
export function compareRunners(model,browser) {
  let firstDifference=compareExecutedStep(model,browser,-1);
  const count=Math.max(model.steps.length,browser.steps.length,model.trace.length-1,browser.trace.length-1,model.ledger.length-1,browser.ledger.length-1);
  for(let i=0;i<count&&!firstDifference;i++){
    if(i<Math.max(model.steps.length,browser.steps.length))firstDifference=compareStep(model.steps[i],browser.steps[i],i);
    firstDifference??=compareExecutedStep(model,browser,i);
  }
  const outcomeMatch=model.outcome===browser.outcome,selectionMatch=model.selectedId===browser.selectedId,terminationMatch=model.termination===browser.termination;
  if(!firstDifference&&(!outcomeMatch||!selectionMatch||!terminationMatch))firstDifference={kind:'terminal',index:null,model:{outcome:model.outcome,selectedId:model.selectedId,termination:model.termination},browser:{outcome:browser.outcome,selectedId:browser.selectedId,termination:browser.termination}};
  return {outcomeMatch,selectionMatch,terminationMatch,traceMatch:!firstDifference,
    plannedStepsMatch:isDeepStrictEqual(model.steps,browser.steps),executedTraceMatch:isDeepStrictEqual(model.trace,browser.trace),ledgerMatch:isDeepStrictEqual(model.ledger,browser.ledger),
    modeledCostMatch:model.modeledActiveMs===browser.modeledActiveMs,
    deltaModeledActiveMs:browser.modeledActiveMs-model.modeledActiveMs,firstDifference};
}
