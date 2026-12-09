import {search, normalize, explain} from '../dist/engine.mjs';
import {checkConstraints} from '../simulator/constraints-v5-1.mjs';
import {scoreRecoveryEvidence} from '../simulator/recovery.mjs';
import {paraphraseSupport} from '../simulator/v5-4/evidence.mjs';

export const SEARCH_ORIGIN = 'https://html.duckduckgo.com';
export function searchURL(query, freshness = 'any') {
  const url = new URL('/html/', SEARCH_ORIGIN);
  url.searchParams.set('q',query);
  const periods = {day:'d',week:'w',month:'m',year:'y'};
  if (periods[freshness]) url.searchParams.set('df',periods[freshness]);
  return url.href;
}
export function validateSearch(input) {
  if (!input || typeof input.query !== 'string') throw new Error('Enter a search query.');
  const query = input.query.trim();
  if (!query || query.length > 600 || /[\x00-\x1f\x7f]/.test(query)) throw new Error('Use a query between 1 and 600 characters without control characters.');
  const freshness = input.freshness ?? 'any';
  if (!['any','day','week','month','year'].includes(freshness)) throw new Error('Choose a valid time filter.');
  return {query,freshness};
}
export function destination(value) {
  try {
    let url = new URL(value,SEARCH_ORIGIN);
    if (['duckduckgo.com','html.duckduckgo.com'].includes(url.hostname) && url.pathname === '/l/') {
      const target = url.searchParams.get('uddg');
      if (!target) return null;
      url = new URL(target);
    }
    if (!['http:','https:'].includes(url.protocol) || url.username || url.password) return null;
    if (['duckduckgo.com','html.duckduckgo.com'].includes(url.hostname) && /^\/(?:l\/|y\.js|html\/?$)/.test(url.pathname)) return null;
    return url.href;
  } catch {return null;}
}

// Serialized by Playwright into the rendered page. No network calls, clicks,
// CAPTCHA interaction, private browser state, or third-party page visits.
export function readSearchDocument() {
  const rows = [...document.querySelectorAll('.result__body')].filter(node => !node.closest('.result--ad')).slice(0,30).map(node => {
    const link = node.querySelector('a.result__a');
    return {title:link?.textContent?.trim() ?? '',url:link?.getAttribute('href') ?? '',snippet:node.querySelector('.result__snippet')?.textContent?.trim() ?? ''};
  });
  const text = document.body?.innerText ?? '';
  const challenge = !!document.querySelector('#challenge-form,.anomaly-modal,form[action*="anomaly"],iframe[src*="captcha"]') || (!rows.length && /unusual traffic|verify (?:that )?you are human|bots use DuckDuckGo too/i.test(text));
  const suggestionLink = document.querySelector('.spell__suggestion a,.did-you-mean a,.result--spell a');
  return {
    rows,challenge,
    noResults:!!document.querySelector('.no-results,.no-results__message,.result--no-result'),
    displayedQuery:document.querySelector('input[name="q"]')?.value ?? null,
    suggestion:suggestionLink?.getAttribute('href') ?? null
  };
}

export function normalizeResults(snapshot,query) {
  const seen = new Set(), results = [];
  for (const row of snapshot.rows ?? []) {
    const url = destination(row.url);
    if (!url || !row.title?.trim() || seen.has(url)) continue;
    seen.add(url);
    const title = String(row.title).slice(0,600), snippet = String(row.snippet ?? '').slice(0,2400);
    const record = {id:`web-${results.length+1}`,title,description:snippet,category:'Web',tags:[],aliases:[]};
    const match = normalize(query) ? search([record],query,{mode:'assist'})[0] : null;
    const check = checkConstraints(query,`${title}. ${snippet}`,{title});
    const support = paraphraseSupport(check,scoreRecoveryEvidence(query,`${title}. ${snippet}`,{title,startingQuery:query}),`${title}. ${snippet}`,title);
    results.push({id:record.id,title,url,snippet,domain:new URL(url).hostname,
      reason:match ? explain(match) : 'Returned by the search engine; the local text rules found no close word match.',
      evidence:match?.evidence ?? [],kind:match?.kind ?? 'provider',coverage:match?.coverage ?? 0,
      requirements:check.requirements,contradiction:check.contradiction ?? null,
      positivePhrases:support.paraphraseEvidence.map(item=>({term:item.term,phrase:item.phrase,clause:item.clause,source:'search-result-snippet'}))});
    if (results.length === 20) break;
  }
  // Only suggestions tied to this engine's search URL are accepted.
  let suggestion = null;
  try {
    const url = new URL(snapshot.suggestion,SEARCH_ORIGIN);
    if (['duckduckgo.com','html.duckduckgo.com'].includes(url.hostname)) suggestion = url.searchParams.get('q');
  } catch {}
  if (!suggestion && results[0]?.kind === 'spelling' && results[0].coverage === 1) {
    const changes = results[0].evidence.filter(item => item.kind === 'spelling');
    suggestion = normalize(query).split(' ').map(term => changes.find(item => item.query === term)?.term ?? term).join(' ');
  }
  if (!suggestion || suggestion.length > 600 || normalize(suggestion) === normalize(query)) suggestion = null;
  return {results,suggestion};
}
