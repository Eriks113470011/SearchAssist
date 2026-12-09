import './build-frontend.mjs';
import {startLocalServer} from '../local/server.mjs';
const port=Number(process.env.PORT??8080);
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('PORT must be an integer from 1 to 65535.');
const app=await startLocalServer({port});
console.log(`SearchAssist: ${app.origin}\nProfessor demo: ${app.origin}/demo/\nLive browser search uses DuckDuckGo. No API key is needed. Press Ctrl+C to stop.`);
let closing=false;
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{if(closing)return;closing=true;await app.close();process.exit(0);});
