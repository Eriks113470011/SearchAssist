import {validateConfig as baselineConfig,resolveProfile,PROFILES} from '../config.mjs';
import {validateBrowserConfig as baselineBrowserConfig} from '../browser-config.mjs';
export {resolveProfile,PROFILES};
// Validate all shared fields with the frozen validator. Only the local policy
// tag is extended; limits/profiles/timing/engine are inherited without edits.
export function validateConfig(input={}){
 const version=input.policyVersion??'v5.4';if(!['v5.3','v5.4'].includes(version))throw Error('Choose V5.3 or V5.4.');
 return {...baselineConfig({...input,policyVersion:'v5.3'}),policyVersion:version};
}
export function validateBrowserConfig(input={}){
 const version=input.policyVersion??'v5.4';if(!['v5.3','v5.4'].includes(version))throw Error('Choose V5.3 or V5.4.');
 return {...baselineBrowserConfig({...input,policyVersion:'v5.3'}),policyVersion:version};
}
