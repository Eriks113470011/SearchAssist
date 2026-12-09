import {createServer} from 'node:http';
import {readFile,readdir} from 'node:fs/promises';
import {resolve,relative,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createSearchApi,publicSearchURL} from './searchapi.mjs';
import {SearchError} from './search-error.mjs';
import {validateSearch} from './results.mjs';
import {createHistory} from './history.mjs';

const defaultRoot=fileURLToPath(new URL('../build/',import.meta.url));
export async function startLocalServer({root=defaultRoot,port=8080,provider=createSearchApi(),history=createHistory()}={}) {
  root=resolve(root);const assets=new Map();
  async function collect(directory) {for(const entry of await readdir(directory,{withFileTypes:true})) {
    const path=resolve(directory,entry.name);
    if(entry.isDirectory())await collect(path);
    else if(entry.isFile()&&['.html','.mjs','.css','.svg'].includes(extname(path)))assets.set('/'+relative(root,path).split('\\').join('/'),path);
  }}
  await collect(root);
  const json=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}).end(JSON.stringify(value));};
  const server=createServer(async(req,res)=>{
    let controller;
    try {
      const host=req.headers.host??'';
      if(!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host))return json(res,403,{error:{code:'origin',message:'Use the local SearchAssist address.'}});
      const url=new URL(req.url,`http://${host}`);
      if(url.pathname==='/api/history'||url.pathname.startsWith('/api/history/')) {
        if(req.headers.origin&&req.headers.origin!==url.origin)return json(res,403,{error:{code:'origin',message:'Use the local SearchAssist page.'}});
        if(!['GET','DELETE','POST'].includes(req.method))return json(res,405,{error:{code:'method',message:'Method not supported.'}});
        if(['DELETE','POST'].includes(req.method)&&!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return json(res,415,{error:{code:'content_type',message:'Send a JSON history request.'}});
        const suffix=url.pathname.slice('/api/history'.length);
        if(suffix==='/undo'&&req.method==='POST') {
          let bytes=0;const chunks=[];
          for await(const chunk of req){bytes+=chunk.length;if(bytes>256)return json(res,413,{error:{message:'Undo request is too large.'}});chunks.push(chunk);}
          let token;
          try{token=JSON.parse(Buffer.concat(chunks).toString('utf8')).token;}catch{}
          if(typeof token!=='string'||!/^[a-f0-9-]{36}$/.test(token))return json(res,400,{error:{message:'Choose a valid Undo action.'}});
          const restored=history.undoDelete(token);
          return restored?json(res,200,restored):json(res,404,{error:{message:'Undo is no longer available. It lasts five minutes or until history is cleared or the server stops.'}});
        }
        if(req.method==='POST')return json(res,405,{error:{message:'Method not supported.'}});
        if(!suffix) {
          if(req.method==='DELETE'){history.clear();return json(res,200,{deleted:true});}
          const filter=url.searchParams.get('q')??'';
          if(filter.length>600)return json(res,400,{error:{code:'invalid_query',message:'Use a shorter history filter.'}});
          return json(res,200,{searches:history.list(filter)});
        }
        if(!/^\/[1-9]\d{0,14}$/.test(suffix))return json(res,404,{error:{code:'not_found',message:'Saved search not found.'}});
        const id=Number(suffix.slice(1));
        if(req.method==='DELETE'){const deleted=history.deleteWithUndo(id);return deleted?json(res,200,deleted):json(res,404,{deleted:false});}
        const saved=history.get(id);
        return saved?json(res,200,saved):json(res,404,{error:{code:'not_found',message:'Saved search not found.'}});
      }
      if(url.pathname==='/api/search') {
        if(req.method!=='POST')return json(res,405,{error:{code:'method',message:'Submit a search using POST.'}});
        if(req.headers.origin&&req.headers.origin!==url.origin)return json(res,403,{error:{code:'origin',message:'Search from the local SearchAssist page.'}});
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return json(res,415,{error:{code:'content_type',message:'Send a JSON search request.'}});
        let bytes=0;const chunks=[];
        for await(const chunk of req) {bytes+=chunk.length;if(bytes>4096)return json(res,413,{error:{code:'too_large',message:'The search request is too large.'}});chunks.push(chunk);}
        const body=Buffer.concat(chunks).toString('utf8');
        let input,refresh=false;
        try {const parsed=JSON.parse(body);input=validateSearch(parsed);if(parsed.refresh!==undefined&&typeof parsed.refresh!=='boolean')throw new Error('Refresh must be true or false.');refresh=parsed.refresh===true;}catch(error){return json(res,400,{error:{code:'invalid_query',message:error.message}});}
        if(!refresh){const saved=history.find(input.query,input.freshness);if(saved)return json(res,200,saved);}
        controller=new AbortController();res.on('close',()=>{if(!res.writableEnded)controller.abort();});
        try {
          const result=await provider.search(input,{signal:controller.signal});
          if(res.destroyed)return;
          if(['success','no-results'].includes(result.status)&&Array.isArray(result.results)) {
            try {const saved=history.save(input,result);return json(res,200,{...saved,fromHistory:false});}
            catch{return json(res,200,{...result,freshness:input.freshness,fromHistory:false,historyWarning:'Results loaded, but could not be saved on this machine.'});}
          }
          return json(res,200,result);
        }
        catch(error) {if(res.destroyed)return;return json(res,error instanceof SearchError?error.status:502,{error:{code:error.code??'search_failed',message:error instanceof SearchError?error.message:'Search could not finish.',providerStatus:error instanceof SearchError?error.providerStatus:null},sourceUrl:publicSearchURL(input.query,input.freshness)});}
      }
      if(!['GET','HEAD'].includes(req.method))return json(res,405,{error:{code:'method',message:'Method not supported.'}});
      const pathname=url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname;
      if(!assets.has(pathname))return json(res,404,{error:{code:'not_found',message:'Page not found.'}});
      const content=await readFile(assets.get(pathname));
      res.writeHead(200,{'Content-Type':{'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'}[extname(pathname)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}).end(req.method==='HEAD'?undefined:content);
    }catch{if(!res.destroyed&&!res.headersSent)json(res,500,{error:{code:'server_error',message:'The local server could not finish this request.'}});}
  });
  await new Promise((done,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',done);});
  return {origin:`http://127.0.0.1:${server.address().port}`,async close(){server.closeAllConnections();await new Promise(done=>server.close(done));await provider.close?.();history.close();}};
}
