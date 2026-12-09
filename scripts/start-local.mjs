import './build-frontend.mjs';
import {startLocalServer} from '../local/server.mjs';
import {createHistory} from '../local/history.mjs';
import {fileURLToPath} from 'node:url';
try{process.loadEnvFile(new URL('../.env.local',import.meta.url));}catch(error){if(error.code!=='ENOENT')throw error;}
const port=Number(process.env.PORT??8080);
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('PORT must be an integer from 1 to 65535.');
const history=createHistory(fileURLToPath(new URL('../data/search-history.sqlite',import.meta.url)));
const app=await startLocalServer({port,history});
console.log(`SearchAssist: ${app.origin}\nProfessor demo: ${app.origin}/demo/\nLive search uses Google via SearchApi. Set SEARCHAPI_API_KEY in .env.local. Press Ctrl+C to stop.`);
let closing=false;
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{if(closing)return;closing=true;await app.close();process.exit(0);});
