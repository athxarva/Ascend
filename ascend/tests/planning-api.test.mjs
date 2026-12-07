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
test('a busy Gemini model alternates with a second model until one answers',async()=>{
 const seen=[];const r=await planningAPI(request(),geminiEnv,async url=>{seen.push(url.match(/models\/([^:]+)/)[1]);return seen.length<3?Response.json({error:{code:503}},{status:503}):generated();});
 assert.equal(r.status,200);assert.deepEqual(seen,['gemini-3.5-flash-lite','gemini-3.1-flash-lite','gemini-3.5-flash-lite']);
});
test('when every attempt is busy the error says so, without provider details',async()=>{
 let calls=0;const r=await planningAPI(request(),geminiEnv,async()=>{calls++;return Response.json({error:{message:'secret overload detail',code:503}},{status:503});});
 assert.equal(calls,5);assert.equal(r.status,503);const body=await r.text();assert.match(body,/busy/);assert.ok(!body.includes('secret'));
});
test('the daily minutes limit is part of the schema sent to Gemini',async()=>{
 await planningAPI(request({...input,minutes:15}),geminiEnv,async(url,opts)=>{const body=JSON.parse(opts.body);assert.equal(body.generationConfig.responseJsonSchema.properties.tasks.items.properties.minutes.maximum,15);return generated([{...tasks[0],minutes:15}]);});
});
const replanInput={request:'Dentist tomorrow 10 to 11',now:{date:'2026-12-07',time:'09:00'},availability:{days:[1,2,3,4,5],start:'08:00',end:'21:00'},goals:[{id:'g1',name:'Photography'}],tasks:[{id:'t1',title:'Shoot at golden hour',kind:'task',date:'2026-12-08',start:'10:00',end:'10:45',done:false,goalId:'g1'}],later:[{id:'l1',title:'Edit photos',minutes:30,goalId:'g1'}]};
const replanRequest=(body=replanInput)=>new Request('http://localhost/api/replan',{method:'POST',body:JSON.stringify(body)});
const replanned=value=>Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(value)}]}}]});
const blank={taskId:'',title:'',date:'',start:'',end:'',goalId:''};
test('replan sends the schedule with its schema and returns checked changes',async()=>{
 const out={summary:'You have the dentist at 10, so golden hour moves to the afternoon.',changes:[{...blank,action:'add_commitment',title:'Dentist',date:'2026-12-08',start:'10:00',end:'11:00'},{...blank,action:'move',taskId:'t1',date:'2026-12-08',start:'15:00',end:'15:45'},{...blank,action:'to_later',taskId:'l1'}]};
 const r=await planningAPI(replanRequest(),geminiEnv,async(url,opts)=>{const body=JSON.parse(opts.body);assert.deepEqual(body.generationConfig.responseJsonSchema.properties.changes.items.properties.action.enum,['add_commitment','add_task','move','to_later','mark_done']);assert.deepEqual(JSON.parse(body.contents[0].parts[0].text),replanInput);return replanned(out);});
 assert.equal(r.status,200);assert.deepEqual(await r.json(),out);
});
test('replan rejects bad input before calling the provider',async()=>{
 for(const bad of [{...replanInput,request:''},{...replanInput,request:'x'.repeat(301)},{...replanInput,now:{date:'tomorrow',time:'9'}},{...replanInput,tasks:[{...replanInput.tasks[0],start:'25:00'}]}]){
  const r=await planningAPI(replanRequest(bad),geminiEnv,()=>{throw Error('Unexpected call');});assert.equal(r.status,400);
 }
});
test('replan changes that invent ids or times never reach the browser',async()=>{
 for(const change of [{...blank,action:'move',taskId:'nope',date:'2026-12-08',start:'15:00',end:'15:45'},{...blank,action:'move',taskId:'t1',date:'2026-12-08',start:'16:00',end:'15:00'},{...blank,action:'add_commitment',title:'',date:'2026-12-08',start:'10:00',end:'11:00'},{...blank,action:'delete',taskId:'t1'},{...blank,action:'add_task',title:'More',date:'2026-12-08',start:'10:00',end:'11:00',goalId:'ghost'}]){
  const r=await planningAPI(replanRequest(),geminiEnv,async()=>replanned({summary:'ok',changes:[change]}));assert.equal(r.status,502);
 }
});
test('replan busy errors keep the friendly retry message',async()=>{
 let calls=0;const r=await planningAPI(replanRequest(),geminiEnv,async()=>{calls++;return new Response('overloaded',{status:503});});
 assert.equal(calls,5);assert.equal(r.status,503);assert.match(await r.text(),/busy/);
});
