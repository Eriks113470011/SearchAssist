def without_v53_registration(path,source):
    if path=='simulator/config.mjs':return source.replace("['v2','v3','v4','v5','v5.1','v5.2','v5.3']","['v2','v3','v4','v5','v5.1','v5.2']")
    if path=='simulator/policy.mjs':return source.replace("import {createPolicyV53} from './policy-v5-3.mjs';\n",'').replace(",'v5.3':'bounded-search-policies-v5.3'",'').replace(",'v5.3':createPolicyV53",'')
    if path=='simulator/frozen-registry.mjs':return source.replace("import {withoutV53Registration} from './frozen-v5-3.mjs';\n",'').replace('  source=withoutV53Registration(path,source);\n','')
    return source

def without_v52_registration(path,source):
    source=without_v53_registration(path,source)
    if path=='simulator/config.mjs':return source.replace("['v2','v3','v4','v5','v5.1','v5.2']","['v2','v3','v4','v5','v5.1']")
    if path=='simulator/policy.mjs':return source.replace("import {createPolicyV52} from './policy-v5-2.mjs';\n",'').replace(",'v5.2':'bounded-search-policies-v5.2'",'').replace(",'v5.2':createPolicyV52",'')
    return source

def without_v51_registration(path,source):
    source=without_v52_registration(path,source)
    if path=='simulator/config.mjs':return source.replace("['v2','v3','v4','v5','v5.1']","['v2','v3','v4','v5']")
    if path=='simulator/policy.mjs':return source.replace("import {createPolicyV51} from './policy-v5-1.mjs';\n",'').replace(",'v5.1':'bounded-search-policies-v5.1'",'').replace(",'v5.1':createPolicyV51",'')
    return source
