import {withoutV53Registration} from './frozen-v5-3.mjs';
// Baseline hash checks remove only additive V5.2 registry entries. Actual
// artifact source hashes always cover the unmodified bytes, including V5.2.
export function withoutV52Registration(path,source) {
  source=withoutV53Registration(path,source);
  if(path==='simulator/config.mjs')return source.replace("['v2','v3','v4','v5','v5.1','v5.2']","['v2','v3','v4','v5','v5.1']");
  if(path==='simulator/policy.mjs')return source.replace("import {createPolicyV52} from './policy-v5-2.mjs';\n",'').replace(",'v5.2':'bounded-search-policies-v5.2'",'').replace(",'v5.2':createPolicyV52",'');
  return source;
}
