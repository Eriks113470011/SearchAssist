import {createBrowserSearch} from '../local/browser-search.mjs';
const provider=createBrowserSearch();
try {
  const result=await provider.search({query:process.argv.slice(2).join(' ')||'James Webb telescope'});
  console.log(JSON.stringify({status:result.status,provider:result.provider,mode:result.mode,fetchedAt:result.fetchedAt,query:result.query,results:result.results.map(({title,url})=>({title,url}))},null,2));
}catch(error){console.error(JSON.stringify({status:'failed',code:error.code??'error',message:error.message}));process.exitCode=1;}
finally{await provider.close();}
