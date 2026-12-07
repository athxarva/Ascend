import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {planningAPI} from './server/planning.mjs';
const base=path.dirname(fileURLToPath(import.meta.url));
const env={...process.env};try{for(const line of (await readFile(path.join(base,'.env.local'),'utf8')).split('\n')){const m=line.match(/^([A-Z_]+)=(.*)$/);if(m&&!env[m[1]])env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}}catch{}
const port=Number(process.env.PORT||4317),mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png','.svg':'image/svg+xml'};
let inFlight=0;const requests=[];
http.createServer(async(req,res)=>{
 const host=req.headers.host;const allowed=new Set([`localhost:${port}`,`127.0.0.1:${port}`]);if(!allowed.has(host)){res.writeHead(403);res.end('Forbidden');return;}
 const url=new URL(req.url,`http://${host}`);
 try{
 if(url.pathname.startsWith('/api/')){
  if(req.headers.origin&&!new Set([`http://localhost:${port}`,`http://127.0.0.1:${port}`]).has(req.headers.origin)){res.writeHead(403);res.end();return;}
  const limit=url.pathname==='/api/replan'?30000:8000;let body='';for await(const chunk of req){body+=chunk;if(body.length>limit){res.writeHead(413);res.end();return;}}
  if(req.method==='POST'){while(requests.length&&requests[0]<Date.now()-60000)requests.shift();if(inFlight>=2||requests.length>=6){res.writeHead(429,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Give it a moment, then try again.'}));return;}requests.push(Date.now());inFlight++;}
  try{const response=await planningAPI(new Request(url,{method:req.method,headers:req.headers,...(req.method==='POST'?{body}: {})}),env);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());}finally{if(req.method==='POST')inFlight--;}
  return;
 }
 if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return;}
 const relative=decodeURIComponent(url.pathname)==='/'?'index.html':decodeURIComponent(url.pathname).replace(/^\/+/,''),file=path.resolve(base,'dist',relative),root=path.resolve(base,'dist')+path.sep;
 if(!file.startsWith(root)||relative.split('/').some(p=>p.startsWith('.'))){res.writeHead(404);res.end();return;}
 const content=await readFile(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(req.method==='HEAD'?undefined:content);
 }catch{res.writeHead(404);res.end('Not found');}
}).listen(port,'127.0.0.1',()=>console.log(`Ascend: http://localhost:${port}/ — AI ${(env.AI_PROVIDER==='openai'?env.OPENAI_API_KEY:env.GEMINI_API_KEY)?'configured':'not configured'}`));
