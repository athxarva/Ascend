import test from 'node:test';
import assert from 'node:assert/strict';
import {handle,sameSite} from '../server/vercel.mjs';
import * as plan from '../api/plan.mjs';
import * as replan from '../api/replan.mjs';
import * as status from '../api/planning/status.mjs';

const env={GEMINI_API_KEY:'test-gemini'};
const post=(path,{origin='https://ascend.vercel.app',host='ascend.vercel.app',ip='1.1.1.1',body='{}'}={})=>new Request(`https://${host}${path}`,{method:'POST',body,headers:{host,...(origin?{origin}:{}),'x-forwarded-for':`${ip}, 10.0.0.1`}});

test('each Vercel route exports the right method',()=>{
 assert.equal(typeof plan.POST,'function');assert.equal(typeof replan.POST,'function');assert.equal(typeof status.GET,'function');
});

test('status works through the adapter without exposing the key',async()=>{
 const r=await handle(new Request('https://ascend.vercel.app/api/planning/status'),env);
 assert.deepEqual(await r.json(),{available:true,provider:'gemini'});
});

test('only the site itself can call the AI routes',async()=>{
 assert.equal(sameSite(post('/api/plan')),true);
 assert.equal(sameSite(post('/api/plan',{origin:'https://evil.example'})),false);
 assert.equal(sameSite(post('/api/plan',{origin:null})),false);
 const r=await handle(post('/api/plan',{origin:'https://evil.example',ip:'2.2.2.2'}),env,{fetcher:()=>{throw Error('Unexpected call');}});
 assert.equal(r.status,403);
});

test('each visitor is limited to six AI requests a minute',async()=>{
 const codes=[];
 for(let i=0;i<7;i++){const r=await handle(post('/api/plan',{ip:'3.3.3.3'}),env,{now:1000+i,fetcher:()=>{throw Error('Unexpected call');}});codes.push(r.status);}
 assert.deepEqual(codes,[400,400,400,400,400,400,429]);
 const later=await handle(post('/api/plan',{ip:'3.3.3.3'}),env,{now:1000+61000});
 assert.equal(later.status,400,'the limit resets after a minute');
 const other=await handle(post('/api/plan',{ip:'4.4.4.4'}),env,{now:1006});
 assert.equal(other.status,400,'other visitors are not affected');
});

test('oversized requests are refused before reading the body',async()=>{
 const r=await handle(new Request('https://ascend.vercel.app/api/replan',{method:'POST',body:'x',headers:{host:'ascend.vercel.app',origin:'https://ascend.vercel.app','content-length':'40000','x-forwarded-for':'5.5.5.5'}}),env);
 assert.equal(r.status,413);
});
