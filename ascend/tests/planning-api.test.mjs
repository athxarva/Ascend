import test from 'node:test';import assert from 'node:assert/strict';import {planningAPI} from '../server/planning.mjs';
const input={goal:'Learn photography',type:'finite',context:'Beginner',deadline:'',horizon:7,minutes:30};
const request=(body=input)=>new Request('http://localhost/api/plan',{method:'POST',body:JSON.stringify(body)});
test('no configured key is explicit and no request is sent',async()=>{const r=await planningAPI(request(),{},()=>{throw Error('Unexpected call');});assert.equal(r.status,503);});
test('invalid input rejected before provider call',async()=>{const r=await planningAPI(request({...input,horizon:900}),{AI_PROVIDER:'openai',OPENAI_API_KEY:'test'},()=>{throw Error('Unexpected call');});assert.equal(r.status,400);});
test('valid structured provider plan is returned, raw credentials never included',async()=>{const tasks=[{title:'Try aperture settings',minutes:20,substeps:['Choose a subject']}];const r=await planningAPI(request(),{AI_PROVIDER:'openai',OPENAI_API_KEY:'test'},async(url,opts)=>{const data=JSON.parse(opts.body);assert.equal(data.store,false);assert.equal(data.text.format.strict,true);return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({tasks})}]}]});});assert.deepEqual(await r.json(),{tasks});});
test('provider quota error is friendly and does not expose provider body',async()=>{const r=await planningAPI(request(),{AI_PROVIDER:'openai',OPENAI_API_KEY:'test'},async()=>new Response('sensitive provider details',{status:429}));assert.equal(r.status,429);assert.equal((await r.text()).includes('sensitive provider details'),false);});
const geminiEnv={GEMINI_API_KEY:'test-gemini',OPENAI_API_KEY:'must-not-use'};
const tasks=[{title:'Try three angles',minutes:20,substeps:['Find a subject']}];
const generated=(value=tasks,finishReason='STOP')=>Response.json({candidates:[{finishReason,content:{parts:[{text:JSON.stringify({tasks:value})}]}}]});
test('Gemini is the default and sends schema with server-side header authentication',async()=>{
 const r=await planningAPI(request(),geminiEnv,async(url,opts)=>{
  assert.match(url,/generativelanguage.googleapis.com/);assert.ok(!url.includes('test-gemini'));
  assert.equal(opts.headers['x-goog-api-key'],'test-gemini');assert.equal(opts.headers.Authorization,undefined);
  const body=JSON.parse(opts.body);assert.equal(body.generationConfig.responseMimeType,'application/json');
  assert.deepEqual(JSON.parse(body.contents[0].parts[0].text),input);return generated();
 });assert.equal(r.status,200);assert.deepEqual(await r.json(),{tasks});
});
test('existing OpenAI key never silently activates a paid fallback',async()=>{
 const r=await planningAPI(request(),{OPENAI_API_KEY:'test'},()=>{throw Error('Unexpected call');});assert.equal(r.status,503);
 const status=await planningAPI(new Request('http://localhost/api/planning/status'),geminiEnv);
 assert.deepEqual(await status.json(),{available:true,provider:'gemini'});
});
test('Gemini quota errors are sanitized without retrying another provider',async()=>{
 let calls=0;const r=await planningAPI(request(),geminiEnv,async()=>{calls++;return Response.json({error:{message:'secret provider detail',code:429}},{status:429});});
 assert.equal(calls,1);assert.equal(r.status,429);const body=await r.text();assert.match(body,/request limit/);assert.ok(!body.includes('secret'));
});
test('Gemini incomplete, blocked and over-budget plans cannot reach the scheduler',async()=>{
 for(const response of [generated(tasks,'MAX_TOKENS'),generated(tasks,'SAFETY'),generated([{...tasks[0],minutes:60}]),Response.json({candidates:[]})]){
  const r=await planningAPI(request(),geminiEnv,async()=>response);assert.equal(r.status,502);
 }
});
test('null request body is rejected before provider call',async()=>{
 const r=await planningAPI(request(null),geminiEnv,()=>{throw Error('Unexpected call');});assert.equal(r.status,400);
});
