// Vercel adapter for the planning API. server.mjs does this job locally;
// on Vercel each route in api/ is a function that calls handle().
// Abuse limits here are per function instance (instances are short-lived),
// so also keep a quota on the Google project.
import {planningAPI} from './planning.mjs';

const hits=new Map();let inFlight=0;
const json=(status,error)=>new Response(JSON.stringify({error}),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});

// Only the site itself may call the AI routes from a browser.
export function sameSite(request){
 const origin=request.headers.get('origin');
 const host=request.headers.get('x-forwarded-host')||request.headers.get('host');
 if(!origin)return request.headers.get('sec-fetch-site')==='same-origin';
 try{return !!host&&new URL(origin).host===host;}catch{return false;}
}

export async function handle(request,env=process.env,{now=Date.now(),fetcher}={}){
 if(request.method!=='POST')return planningAPI(request,env,fetcher);
 if(!sameSite(request))return json(403,'Forbidden.');
 if((+request.headers.get('content-length')||0)>30000)return json(413,'That request is too large.');
 const ip=(request.headers.get('x-forwarded-for')||'').split(',')[0].trim()||request.headers.get('x-real-ip')||'unknown';
 const recent=(hits.get(ip)||[]).filter(t=>t>now-60000);
 if(recent.length>=6||inFlight>=4)return json(429,'Give it a moment, then try again.');
 recent.push(now);hits.set(ip,recent);if(hits.size>5000)hits.clear();
 inFlight++;
 try{return await planningAPI(request,env,fetcher);}finally{inFlight--;}
}
