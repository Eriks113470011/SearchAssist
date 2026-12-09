// Strip exactly the additive V5.3 registration, never baseline behavior edits.
export function withoutV53Registration(path,source) {
 if(path==='simulator/config.mjs')return source.replace("['v2','v3','v4','v5','v5.1','v5.2','v5.3']","['v2','v3','v4','v5','v5.1','v5.2']");
 if(path==='simulator/policy.mjs')return source.replace("import {createPolicyV53} from './policy-v5-3.mjs';\n",'').replace(",'v5.3':'bounded-search-policies-v5.3'",'').replace(",'v5.3':createPolicyV53",'');
 if(path==='simulator/frozen-registry.mjs')return source.replace("import {withoutV53Registration} from './frozen-v5-3.mjs';\n",'').replace('  source=withoutV53Registration(path,source);\n','');
 return source;
}
