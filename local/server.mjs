import {createServer} from 'node:http';
import {readFile,readdir} from 'node:fs/promises';
import {resolve,relative,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createSearchApi,publicSearchURL} from './searchapi.mjs';
import {SearchError} from './search-error.mjs';
import {validateSearch} from './results.mjs';

const defaultRoot=fileURLToPath(new URL('../build/',import.meta.url));
export async function startLocalServer({root=defaultRoot,port=8080,provider=createSearchApi()}={}) {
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
      if(url.pathname==='/api/search') {
        if(req.method!=='POST')return json(res,405,{error:{code:'method',message:'Submit a search using POST.'}});
        if(req.headers.origin&&req.headers.origin!==url.origin)return json(res,403,{error:{code:'origin',message:'Search from the local SearchAssist page.'}});
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return json(res,415,{error:{code:'content_type',message:'Send a JSON search request.'}});
        let bytes=0;const chunks=[];
        for await(const chunk of req) {bytes+=chunk.length;if(bytes>4096)return json(res,413,{error:{code:'too_large',message:'The search request is too large.'}});chunks.push(chunk);}
        const body=Buffer.concat(chunks).toString('utf8');
        let input;
        try {input=validateSearch(JSON.parse(body));}catch(error){return json(res,400,{error:{code:'invalid_query',message:error.message}});}
        controller=new AbortController();res.on('close',()=>{if(!res.writableEnded)controller.abort();});
        try {return json(res,200,await provider.search(input,{signal:controller.signal}));}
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
  return {origin:`http://127.0.0.1:${server.address().port}`,async close(){server.closeAllConnections();await new Promise(done=>server.close(done));await provider.close?.();}};
}
