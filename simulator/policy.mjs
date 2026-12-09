import {createPolicyV2} from './policy-v2.mjs';
import {createPolicyV3} from './policy-v3.mjs';
import {createPolicyV4} from './policy-v4.mjs';
import {createPolicyV5} from './policy-v5.mjs';
import {createPolicyV51} from './policy-v5-1.mjs';
import {createPolicyV52} from './policy-v5-2.mjs';
import {createPolicyV53} from './policy-v5-3.mjs';
export const MODEL_VERSIONS=Object.freeze({v2:'bounded-search-policies-v2',v3:'bounded-search-policies-v3',v4:'bounded-search-policies-v4',v5:'bounded-search-policies-v5','v5.1':'bounded-search-policies-v5.1','v5.2':'bounded-search-policies-v5.2','v5.3':'bounded-search-policies-v5.3'});
export function createPolicy(goal,startingQuery,profile,draw,version='v4'){
 if(!Object.hasOwn(MODEL_VERSIONS,version))throw new Error('Unsupported policy version.');
 return ({v2:createPolicyV2,v3:createPolicyV3,v4:createPolicyV4,v5:createPolicyV5,'v5.1':createPolicyV51,'v5.2':createPolicyV52,'v5.3':createPolicyV53}[version])(goal,startingQuery,profile,draw);
}
