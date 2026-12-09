import {createPolicyV53} from '../policy-v5-3.mjs';
import {createPolicyV54} from './policy.mjs';
export const MODEL_VERSIONS=Object.freeze({'v5.3':'bounded-search-policies-v5.3','v5.4':'bounded-search-policies-v5.4'});
export function createPolicy(goal,query,profile,draw,version){
 if(!Object.hasOwn(MODEL_VERSIONS,version))throw Error('Unknown V5.4 comparison policy.');
 return (version==='v5.3'?createPolicyV53:createPolicyV54)(goal,query,profile,draw);
}
