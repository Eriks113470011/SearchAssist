import {readSearchDocument,normalizeResults,searchURL,validateSearch} from './results.mjs';

export class SearchError extends Error {
  constructor(code,message,status=502,providerStatus=null) {super(message); this.code=code; this.status=status;this.providerStatus=providerStatus;}
}
export function createBrowserSearch({launchBrowser,minimumInterval=1500,timeout=25000,headless=process.env.SEARCHASSIST_HEADLESS!=='0'}={}) {
  let browserPromise, busy=false, lastStarted=0, stopped=false;
  const launch = launchBrowser ?? (async () => {
    const {chromium}=await import('playwright');
    return chromium.launch({headless,chromiumSandbox:true,timeout:15000,
      ...(process.env.SEARCHASSIST_CHROMIUM_PATH ? {executablePath:process.env.SEARCHASSIST_CHROMIUM_PATH} : {})});
  });
  async function getBrowser() {
    if (!browserPromise) browserPromise=launch().then(browser=>{browser.on('disconnected',()=>{browserPromise=null;});return browser;}).catch(()=>{browserPromise=null;throw new SearchError('browser_unavailable','Chromium could not start. Check the local browser installation and try again.',503);});
    return browserPromise;
  }
  return {
    async search(input,{signal}={}) {
      const {query,freshness}=validateSearch(input);
      if (stopped) throw new SearchError('unavailable','The local search server is stopping.',503);
      if (busy || Date.now()-lastStarted<minimumInterval) throw new SearchError('busy','Please wait a moment before searching again.',429);
      busy=true;lastStarted=Date.now();let context;
      const abort=()=>{void context?.close().catch(()=>{});};
      try {
        const browser=await getBrowser();
        if(signal?.aborted)throw new SearchError('cancelled','Search cancelled.',499);
        context=await browser.newContext({acceptDownloads:false});
        signal?.addEventListener('abort',abort,{once:true});
        if(signal?.aborted)throw new SearchError('cancelled','Search cancelled.',499);
        const page=await context.newPage();
        page.setDefaultTimeout(timeout);
        const sourceUrl=searchURL(query,freshness);
        const response=await page.goto(sourceUrl,{waitUntil:'domcontentloaded',timeout});
        const snapshot=await page.evaluate(readSearchDocument);
        const providerStatus=response?.status()??null;
        if(snapshot.challenge)throw new SearchError('verification_required','DuckDuckGo returned a verification page. SearchAssist stopped; no results were retrieved. You can search directly in your browser.',502,providerStatus);
        if(providerStatus===403)throw new SearchError('access_denied','DuckDuckGo returned HTTP 403 (Forbidden). It refused this request; that response alone does not establish why. You can search directly in your browser.',502,403);
        if(providerStatus===429)throw new SearchError('rate_limited','DuckDuckGo returned HTTP 429 (Too Many Requests). No automatic retry was made. Wait before trying again or search directly in your browser.',429,429);
        if(!response?.ok())throw new SearchError('provider_error','The search engine could not return results. Please try again later.');
        const normalized=normalizeResults(snapshot,query);
        if(!normalized.results.length&&!snapshot.noResults)throw new SearchError('layout_changed','The search page did not contain recognizable results. Open the search engine directly or try again later.');
        return {status:normalized.results.length?'success':'no-results',provider:'DuckDuckGo',mode:'live-browser',query,
          displayedQuery:snapshot.displayedQuery,sourceUrl,fetchedAt:new Date().toISOString(),...normalized};
      } catch(error) {
        if(signal?.aborted)throw new SearchError('cancelled','Search cancelled.',499);
        if(error instanceof SearchError)throw error;
        throw new SearchError(error.name==='TimeoutError'?'timeout':'browser_error',error.name==='TimeoutError'?'The search engine took too long to respond. Please try again later.':'The browser search could not finish. Please try again later.',error.name==='TimeoutError'?504:502);
      } finally {signal?.removeEventListener('abort',abort);await context?.close().catch(()=>{});busy=false;}
    },
    async close() {stopped=true;await (await browserPromise?.catch(()=>null))?.close();}
  };
}
