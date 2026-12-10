import {distance,normalize} from '../dist/engine.mjs';

// Optional live-search spelling hints, not changes to the frozen retrieval engine.
// Use only returned text; never fetch a dictionary or submit another query.
export function suggestLiveCorrection(query,results=[]) {
  if(!Array.isArray(results)||typeof query!=='string'||query.length>600||!/^[A-Za-z\s]+$/.test(query))return null;
  const tokens=query.match(/[A-Za-z]+/g)??[];
  if(!tokens.length||tokens.length>12)return null;
  const vocabulary=new Map();
  for(const result of results.slice(0,10)) {
    const words=new Set(normalize(`${String(result.title??'').slice(0,600)} ${String(result.snippet??'').slice(0,2400)}`).split(' '));
    for(const word of words)if(word.length>=4&&word.length<=32)vocabulary.set(word,(vocabulary.get(word)??0)+1);
  }
  const replacements=new Map();
  for(const original of tokens) {
    const token=original.toLowerCase();
    if(token.length<4||token.length>32||vocabulary.has(token))continue;
    const candidates=[];
    for(const [word,count] of vocabulary) {
      if(count<2||Math.abs(word.length-token.length)>2||word[0]!==token[0])continue;
      const edits=distance(token,word);
      if(edits>=1&&edits<=2&&edits/Math.max(token.length,word.length)<=.34)candidates.push({word,edits});
    }
    candidates.sort((a,b)=>a.edits-b.edits);
    // Ambiguous equally close alternatives are not a correction.
    if(candidates.length&&(!candidates[1]||candidates[1].edits>candidates[0].edits))replacements.set(token,candidates[0].word);
  }
  if(!replacements.size)return null;
  return query.replace(/[A-Za-z]+/g,original=>{
    const word=replacements.get(original.toLowerCase());
    if(!word)return original;
    return original===original.toUpperCase()?word.toUpperCase():/^[A-Z]/.test(original)?word[0].toUpperCase()+word.slice(1):word;
  });
}
