import {suggestLiveCorrection} from './corrections.mjs';
import {normalizeResults,validateSearch} from './results.mjs';
import {SearchError} from './search-error.mjs';

export function publicSearchURL(query,freshness='any') {
  const url=new URL('https://www.google.com/search');url.searchParams.set('q',query);
  const period={day:'d',week:'w',month:'m',year:'y'}[freshness];
  if(period)url.searchParams.set('tbs',`qdr:${period}`);
  return url.href;
}

// The credential is used only in a header to this fixed provider endpoint.
// No automatic retries: each new search may consume account quota.
export function createSearchApi({apiKey=process.env.SEARCHAPI_API_KEY,fetchImpl=fetch,timeout=45000}={}) {
  let busy=false,stopped=false;
  const controllers=new Set();
  return {
    async search(input,{signal}={}) {
      const {query,freshness}=validateSearch(input);
      if(stopped)throw new SearchError('unavailable','The local search server is stopping.',503);
      if(!apiKey?.trim())throw new SearchError('not_configured','Web search is not configured on this machine. Follow the SearchApi setup instructions in the README.',503);
      if(busy)throw new SearchError('busy','Please wait for the current search to finish.',429);
      busy=true;
      const controller=new AbortController();controllers.add(controller);
      const requestSignal=AbortSignal.any([controller.signal,AbortSignal.timeout(timeout),...(signal?[signal]:[])]);
      try {
        const url=new URL('https://www.searchapi.io/api/v1/search');
        url.searchParams.set('engine','google');url.searchParams.set('q',query);url.searchParams.set('nfpr','1');
        if(freshness!=='any')url.searchParams.set('time_period',`last_${freshness}`);
        const response=await fetchImpl(url,{headers:{Authorization:`Bearer ${apiKey.trim()}`,Accept:'application/json'},signal:requestSignal,redirect:'error'});
        if(!response.ok) {
          const status=response.status;
          if([401,403].includes(status))throw new SearchError('credentials','SearchApi rejected the server credential. Check the key and account access.',503,status);
          if(status===429)throw new SearchError('rate_limited','SearchApi quota or request limit reached. Check the account before trying again.',429,status);
          throw new SearchError('provider_error','The search provider could not finish. Please try again later.',502,status);
        }
        let body;try{body=await response.json();}catch{throw new SearchError('invalid_response','The search provider returned an unreadable response.');}
        // Never return raw upstream errors, metadata, request URLs, or tokens.
        if(!body||body.error||!Array.isArray(body.organic_results)&&!(body.search_metadata?.status==='Success'&&body.search_information?.total_results===0))throw new SearchError('invalid_response','The search provider did not return a valid results response.');
        const organic=(body.organic_results??[]).slice(0,20);
        const rows=organic.filter(row=>row&&typeof row.link==='string'&&/^https?:\/\//i.test(row.link)).map(row=>({title:typeof row.title==='string'?row.title:'',url:row.link,snippet:typeof row.snippet==='string'?row.snippet:''}));
        const normalized=normalizeResults({rows},query);
        normalized.suggestion ??= suggestLiveCorrection(query,normalized.results);
        if(organic.length&&!normalized.results.length)throw new SearchError('invalid_response','The search provider returned no usable result links.');
        return {status:normalized.results.length?'success':'no-results',provider:'Google via SearchApi',mode:'live-api',query,displayedQuery:query,sourceUrl:publicSearchURL(query,freshness),fetchedAt:new Date().toISOString(),...normalized};
      }catch(error){
        if(error instanceof SearchError)throw error;
        if(requestSignal.aborted)throw new SearchError(signal?.aborted?'cancelled':'timeout',signal?.aborted?'Search cancelled.':'Search timed out. Try again when the provider is available.',signal?.aborted?499:504);
        throw new SearchError('provider_unavailable','Could not reach SearchApi. Check the internet connection and try again.',502);
      }finally{controllers.delete(controller);busy=false;}
    },
    async close(){stopped=true;for(const controller of controllers)controller.abort();}
  };
}
