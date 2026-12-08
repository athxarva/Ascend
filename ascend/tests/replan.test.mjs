import test from 'node:test';
import assert from 'node:assert/strict';
import {applyChanges,replanPayload} from '../dist/replan.mjs';
// Monday 7 Dec 2026, 09:00.
const now=new Date('2026-12-07T09:00:00');
let n=0;const uid=()=>`new${++n}`;
const blank={taskId:'',title:'',date:'',start:'',end:'',goalId:''};
const task=(id,date,start,end,extra={})=>({id,title:id,kind:'task',date,start,end,goalId:'g1',done:false,step:'',substeps:[],...extra});
const base=(tasks,backlog=[])=>({goals:[{id:'g1',name:'Photography'}],preferences:{days:[1,2,3,4,5],start:'08:00',end:'18:00',minutes:60,horizon:7,busy:[{name:'Lunch',days:[1,2,3,4,5],start:'12:00',end:'13:00'}]},tasks,backlog});
const opts={now,uid};

test('a new commitment pushes a clashing task to the next free time the same day',()=>{
 const state=base([task('shoot','2026-12-08','10:00','10:45'),task('edit','2026-12-08','11:00','11:30')]);
 const out=applyChanges(state,[{...blank,action:'add_commitment',title:'Dentist',date:'2026-12-08',start:'10:00',end:'11:00'}],opts);
 const shoot=out.tasks.find(t=>t.id==='shoot');
 assert.deepEqual([shoot.date,shoot.start,shoot.end],['2026-12-08','13:00','13:45']);
 assert.equal(out.tasks.find(t=>t.id==='edit').start,'11:00');
 assert.deepEqual(out.rows.map(r=>r.type),['added','room']);
 assert.equal(state.tasks[0].start,'10:00','the original state is untouched');
});

test('done, started and active tasks are never moved',()=>{
 const state=base([task('done','2026-12-08','10:00','10:30',{done:true}),task('started','2026-12-07','08:30','09:30'),task('active','2026-12-07','14:00','15:00')]);
 const out=applyChanges(state,[{...blank,action:'move',taskId:'done',date:'2026-12-09',start:'10:00',end:'10:30'},{...blank,action:'to_later',taskId:'started'},{...blank,action:'move',taskId:'active',date:'2026-12-09',start:'10:00',end:'11:00'}],{...opts,activeTaskId:'active'});
 assert.deepEqual(out.tasks.map(t=>[t.id,t.date,t.start]),state.tasks.map(t=>[t.id,t.date,t.start]));
 assert.deepEqual(out.rows.map(r=>r.type),['skipped','skipped','skipped']);
 assert.equal(out.changed,false);
});

test('moves keep the task length and skip weekends and lunch when making room',()=>{
 const state=base([task('a','2026-12-11','16:00','17:30'),task('b','2026-12-11','17:00','17:30')]);
 // Friday afternoon is cleared; b must move, and Saturday and Sunday are not available.
 const out=applyChanges(state,[{...blank,action:'add_commitment',title:'Flight',date:'2026-12-11',start:'15:00',end:'18:00'}],opts);
 const a=out.tasks.find(t=>t.id==='a'),b=out.tasks.find(t=>t.id==='b');
 assert.deepEqual([a.date,a.start,a.end],['2026-12-14','08:00','09:30']);
 assert.deepEqual([b.date,b.start,b.end],['2026-12-14','09:30','10:00']);
});

test('the model cannot stretch a task or move it into the past',()=>{
 const state=base([task('a','2026-12-08','10:00','10:30')]);
 let out=applyChanges(state,[{...blank,action:'move',taskId:'a',date:'2026-12-09',start:'14:00',end:'16:00'}],opts);
 assert.equal(out.tasks[0].end,'14:30');
 out=applyChanges(state,[{...blank,action:'move',taskId:'a',date:'2026-12-07',start:'08:00',end:'08:30'}],opts);
 assert.equal(out.tasks[0].date,'2026-12-08');assert.equal(out.rows[0].type,'skipped');
});

test('to_later and scheduling from later round-trip without losing substeps',()=>{
 const state=base([task('a','2026-12-08','10:00','10:30',{substeps:[{id:'s1',title:'Pack',done:true},{id:'s2',title:'Shoot',done:false}]})],[{id:'l1',title:'Edit photos',minutes:45,goalId:'g1',substeps:['Cull']}]);
 const out=applyChanges(state,[{...blank,action:'to_later',taskId:'a'},{...blank,action:'move',taskId:'l1',date:'2026-12-09',start:'09:00',end:'09:45'}],opts);
 assert.deepEqual(out.backlog,[{id:'a',title:'a',minutes:30,goalId:'g1',substeps:['Shoot']}]);
 const l1=out.tasks.find(t=>t.id==='l1');assert.deepEqual([l1.date,l1.start,l1.end,l1.substeps[0].title],['2026-12-09','09:00','09:45','Cull']);
 assert.deepEqual(out.rows.map(r=>r.type),['scheduled','later']);
});

test('new commitments that clash with other commitments are refused',()=>{
 const state=base([{...task('call','2026-12-08','10:00','11:00'),kind:'commitment',goalId:''}]);
 const out=applyChanges(state,[{...blank,action:'add_commitment',title:'Dentist',date:'2026-12-08',start:'10:30',end:'11:30'}],opts);
 assert.equal(out.tasks.length,1);assert.equal(out.rows[0].type,'skipped');
});

test('clashes that existed before the edit are left alone',()=>{
 const state=base([task('a','2026-12-20','10:00','11:00'),task('b','2026-12-20','10:30','11:30')]);
 const out=applyChanges(state,[{...blank,action:'add_commitment',title:'Call',date:'2026-12-08',start:'15:00',end:'16:00'}],opts);
 assert.deepEqual(out.tasks.filter(t=>t.kind==='task').map(t=>t.start),['10:00','10:30']);
});

test('payload covers two weeks and sends only the fields the server accepts',()=>{
 const state=base([task('a','2026-12-07','10:00','10:30',{substeps:[{id:'s',title:'x',done:false}],completedAt:1}),task('far','2027-01-20','10:00','10:30')],[{id:'l',title:'L',minutes:500,goalId:null,substeps:[]}]);
 const p=replanPayload(state,'  Dentist tomorrow  ',now);
 assert.equal(p.request,'Dentist tomorrow');assert.deepEqual(p.now,{date:'2026-12-07',time:'09:00'});
 assert.deepEqual(p.tasks,[{id:'a',title:'a',kind:'task',date:'2026-12-07',start:'10:00',end:'10:30',done:false,goalId:'g1'}]);
 assert.deepEqual(p.later,[{id:'l',title:'L',minutes:240,goalId:''}]);
 assert.deepEqual(p.availability,{days:[1,2,3,4,5],start:'08:00',end:'18:00'});
});

import {rescheduleMissed} from '../dist/replan.mjs';
test('missed tasks move to the next free time within the user’s hours, around other tasks',()=>{
  const now=new Date('2026-11-25T17:10:00');
  const state={preferences:{days:[0,1,2,3,4,5,6],start:'18:00',end:'20:00',busy:[]},backlog:[],tasks:[
   {id:'m',title:'Missed',kind:'task',date:'2026-11-24',start:'18:00',end:'19:00',done:false},
   {id:'x',title:'Tonight',kind:'task',date:'2026-11-25',start:'18:00',end:'19:00',done:false}]};
  const r=rescheduleMissed(state,['m'],{now});
  const moved=r.tasks.find(t=>t.id==='m');
  assert.deepEqual([moved.date,moved.start,moved.end],['2026-11-25','19:00','20:00']);
  assert.equal(r.rows[0].type,'moved');assert.equal(state.tasks[0].date,'2026-11-24');
});
