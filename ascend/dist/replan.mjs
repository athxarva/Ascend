// Turns the model's suggested schedule edits into a checked, conflict-free
// schedule. The model only suggests; every rule is enforced here.
import {dayKey,minuteOf} from './core.mjs?v=4';
import {timeString,planningDates} from './planner.mjs';

const DAYS=14;
const overlaps=(a,b)=>a.date===b.date&&minuteOf(a.start)<minuteOf(b.end)&&minuteOf(a.end)>minuteOf(b.start);
const length=t=>minuteOf(t.end)-minuteOf(t.start);

export function replanPayload(state,request,now=new Date()){
 const dates=planningDates(dayKey(now),DAYS),first=dates[0],last=dates.at(-1);
 const p=state.preferences;
 return{
  request:request.trim().slice(0,300),
  now:{date:first,time:timeString(now.getHours()*60+now.getMinutes())},
  availability:p?.days?.length&&p.start&&p.end?{days:p.days,start:p.start,end:p.end}:null,
  goals:state.goals.slice(0,10).map(g=>({id:g.id,name:String(g.name).slice(0,120)})),
  tasks:state.tasks.filter(t=>t.date>=first&&t.date<=last).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start)).slice(0,150).map(t=>({id:t.id,title:String(t.title).slice(0,120),kind:t.kind==='commitment'?'commitment':'task',date:t.date,start:t.start,end:t.end,done:!!t.done,goalId:t.goalId||''})),
  later:(state.backlog||[]).slice(0,60).map(t=>({id:t.id,title:String(t.title).slice(0,120),minutes:Math.max(5,Math.min(240,Math.round(+t.minutes)||30)),goalId:t.goalId||''}))
 };
}

// changes: the model's list. Returns the new tasks and backlog plus readable
// rows for the preview. Nothing in `state` is modified.
export function applyChanges(state,changes,{now=new Date(),activeTaskId=null,uid,markDone,stepsFor=t=>t.substeps||[]}={}){
 const today=dayKey(now),nowMin=now.getHours()*60+now.getMinutes();
 const dates=planningDates(today,DAYS);
 const tasks=structuredClone(state.tasks),backlog=structuredClone(state.backlog||[]);
 const goals=new Set(state.goals.map(g=>g.id));
 const p=state.preferences;
 const hours=p?.days?.length?{days:p.days,start:minuteOf(p.start),end:minuteOf(p.end)}:{days:[0,1,2,3,4,5,6],start:8*60,end:21*60};
 const isPast=t=>t.date<today||(t.date===today&&minuteOf(t.start)<nowMin);
 const locked=t=>t.done||isPast(t)||t.id===activeTaskId;
 const rows=[],touched=new Set(),before=new Map(tasks.map(t=>[t.id,{date:t.date,start:t.start,end:t.end}]));
 const skip=(title,why)=>rows.push({type:'skipped',title,why});
 const setTime=(t,date,start,minutes)=>{t.date=date;t.start=start;t.end=timeString(minuteOf(start)+minutes);};
 const fitsDay=(start,minutes)=>minuteOf(start)+minutes<=23*60+59;

 for(const c of changes){
  if(c.action==='add_commitment'||c.action==='add_task'){
   const item={id:uid(),title:c.title.trim(),kind:c.action==='add_commitment'?'commitment':'task',date:c.date,start:c.start,end:c.end,goalId:c.action==='add_task'&&goals.has(c.goalId)?c.goalId:'',done:false,step:'',substeps:[]};
   if(c.date<today||c.date>dates.at(-1)){skip(item.title,'That date is outside the next two weeks.');continue;}
   if(item.date===today&&minuteOf(item.end)<=nowMin){skip(item.title,'That time has already passed.');continue;}
   const clash=tasks.find(t=>overlaps(t,item)&&(t.kind==='commitment'||locked(t)));
   if(clash){skip(item.title,`It clashes with “${clash.title}”.`);continue;}
   tasks.push(item);touched.add(item.id);rows.push({type:'added',kind:item.kind,title:item.title,to:item});
  }else if(c.action==='move'){
   const t=tasks.find(x=>x.id===c.taskId);
   if(t){
    if(locked(t)){skip(t.title,t.done?'It’s already done.':t.id===activeTaskId?'You’re focusing on it right now.':'It has already started.');continue;}
    const minutes=length(t);
    if(c.date<today||c.date>dates.at(-1)||(c.date===today&&minuteOf(c.start)<nowMin)||!fitsDay(c.start,minutes)){skip(t.title,'That new time doesn’t work.');continue;}
    const moved={...t};setTime(moved,c.date,c.start,minutes);
    const clash=t.kind==='commitment'&&tasks.find(x=>x.id!==t.id&&x.kind==='commitment'&&overlaps(x,moved));
    if(clash){skip(t.title,`It would clash with “${clash.title}”.`);continue;}
    setTime(t,c.date,c.start,minutes);touched.add(t.id);
   }else{
    const later=backlog.find(x=>x.id===c.taskId);if(!later)continue;
    const minutes=Math.max(5,Math.min(240,+later.minutes||30));
    if(c.date<today||c.date>dates.at(-1)||(c.date===today&&minuteOf(c.start)<nowMin)||!fitsDay(c.start,minutes)){skip(later.title,'That new time doesn’t work.');continue;}
    const subs=(later.substeps||[]).map(s=>typeof s==='string'?{id:uid(),title:s,done:false}:s);
    const item={id:later.id,title:later.title,kind:'task',goalId:later.goalId||'',done:false,step:subs[0]?.title||'',substeps:subs};
    setTime(item,c.date,c.start,minutes);
    backlog.splice(backlog.indexOf(later),1);tasks.push(item);touched.add(item.id);before.set(item.id,'later');
   }
  }else if(c.action==='to_later'){
   const t=tasks.find(x=>x.id===c.taskId);if(!t)continue;
   if(t.kind==='commitment'){skip(t.title,'Commitments stay on the calendar.');continue;}
   if(locked(t)){skip(t.title,t.done?'It’s already done.':'It has already started.');continue;}
   tasks.splice(tasks.indexOf(t),1);backlog.push({id:t.id,title:t.title,minutes:length(t),goalId:t.goalId||'',substeps:stepsFor(t).filter(s=>!s.done).map(s=>s.title)});
   rows.push({type:'later',title:t.title,from:before.get(t.id)});
  }else if(c.action==='mark_done'){
   const t=tasks.find(x=>x.id===c.taskId);
   if(!t||t.kind!=='task'||t.done||t.id===activeTaskId)continue;
   markDone?markDone(t):(t.done=true);rows.push({type:'done',title:t.title});
  }
 }

 // Fixed: commitments, locked tasks and anything the user's request placed.
 // Every other future task keeps its time unless it now clashes, in which
 // case it moves to the next free time within the user's hours.
 const placed=tasks.filter(t=>t.kind==='commitment'||locked(t));
 const free=(date,from,minutes)=>{
  const day=new Date(date+'T12:00:00').getDay();if(!hours.days.includes(day))return null;
  let start=Math.max(hours.start,from);if(date===today)start=Math.max(start,Math.ceil((nowMin+1)/5)*5);
  start=Math.ceil(start/5)*5;
  const busy=placed.filter(t=>t.date===date).map(t=>[minuteOf(t.start),minuteOf(t.end)]);
  for(const b of p?.busy||[])if(b.days?.includes(day))busy.push([minuteOf(b.start),minuteOf(b.end)]);
  while(start+minutes<=hours.end){const o=busy.find(([a,b])=>start<b&&start+minutes>a);if(!o)return timeString(start);start=Math.ceil(o[1]/5)*5;}
  return null;
 };
 const relocate=t=>{
  const minutes=length(t);
  for(const date of dates){if(date<t.date)continue;const start=free(date,date===t.date?minuteOf(t.start):0,minutes);if(start){setTime(t,date,start,minutes);return true;}}
  return false;
 };
 // Keep everything that still fits first, then find new times for the rest,
 // so a task that has to move never lands on one that could have stayed.
 const pending=[];
 for(const t of tasks.filter(t=>touched.has(t.id)&&t.kind==='task')){if(placed.some(x=>overlaps(x,t)))pending.push(t);else placed.push(t);}
 const touchedItems=tasks.filter(t=>touched.has(t.id));
 for(const t of tasks.filter(t=>!touched.has(t.id)&&!placed.includes(t)).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start))){
  // Clashes that existed before this edit are left as they were.
  if(touchedItems.some(x=>x!==t&&overlaps(x,t))&&!placed.includes(t))pending.push(t);else placed.push(t);
 }
 for(const t of pending){
  if(relocate(t)){placed.push(t);if(!touched.has(t.id))rows.push({type:'room',title:t.title,from:before.get(t.id),to:{date:t.date,start:t.start,end:t.end}});continue;}
  tasks.splice(tasks.indexOf(t),1);backlog.push({id:t.id,title:t.title,minutes:length(t),goalId:t.goalId||'',substeps:stepsFor(t).filter(s=>!s.done).map(s=>s.title)});
  const from=before.get(t.id);touched.delete(t.id);
  for(let i=rows.length-1;i>=0;i--)if(rows[i].type==='added'&&rows[i].to===t)rows.splice(i,1);
  if(from==='later')skip(t.title,'There’s no free time for it yet.');else rows.push({type:'later',title:t.title,from:from||null,why:'No free time in the next two weeks.'});
 }
 // Requested moves, described by where each task finally landed.
 for(const t of tasks){
  if(!touched.has(t.id)||!before.has(t.id))continue;
  const from=before.get(t.id);
  if(from==='later')rows.push({type:'scheduled',title:t.title,to:{date:t.date,start:t.start,end:t.end}});
  else if(from.date!==t.date||from.start!==t.start)rows.push({type:'moved',title:t.title,from,to:{date:t.date,start:t.start,end:t.end}});
 }
 const order=['added','scheduled','moved','done','later','room','skipped'];
 rows.sort((a,b)=>order.indexOf(a.type)-order.indexOf(b.type));
 const changed=rows.some(r=>r.type!=='skipped');
 return{tasks,backlog,rows,changed};
}

// Finds new times for tasks that slipped by, without AI: each goes to the
// next free time within the user's hours, from now onwards, around everything
// else on the calendar. Tasks with no room in the next two weeks go to later.
export function rescheduleMissed(state,ids,{now=new Date(),stepsFor=t=>t.substeps||[]}={}){
 const today=dayKey(now),nowMin=now.getHours()*60+now.getMinutes();
 const dates=planningDates(today,DAYS);
 const tasks=structuredClone(state.tasks),backlog=structuredClone(state.backlog||[]);
 const p=state.preferences;
 const hours=p?.days?.length?{days:p.days,start:minuteOf(p.start),end:minuteOf(p.end)}:{days:[0,1,2,3,4,5,6],start:8*60,end:21*60};
 const wanted=new Set(ids),moving=tasks.filter(t=>wanted.has(t.id)).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
 const placed=tasks.filter(t=>!wanted.has(t.id));
 const rows=[];
 const free=(date,minutes)=>{
  const day=new Date(date+'T12:00:00').getDay();if(!hours.days.includes(day))return null;
  let start=hours.start;if(date===today)start=Math.max(start,Math.ceil((nowMin+1)/5)*5);
  start=Math.ceil(start/5)*5;
  const busy=placed.filter(t=>t.date===date).map(t=>[minuteOf(t.start),minuteOf(t.end)]);
  for(const b of p?.busy||[])if(b.days?.includes(day))busy.push([minuteOf(b.start),minuteOf(b.end)]);
  while(start+minutes<=hours.end){const o=busy.find(([a,b])=>start<b&&start+minutes>a);if(!o)return timeString(start);start=Math.ceil(o[1]/5)*5;}
  return null;
 };
 for(const t of moving){
  const minutes=length(t),from={date:t.date,start:t.start,end:t.end};
  let to=null;
  for(const date of dates){const start=free(date,minutes);if(start){to={date,start,end:timeString(minuteOf(start)+minutes)};break;}}
  if(to){Object.assign(t,to);placed.push(t);rows.push({type:'moved',title:t.title,from,to});continue;}
  tasks.splice(tasks.indexOf(t),1);
  backlog.push({id:t.id,title:t.title,minutes,goalId:t.goalId||'',substeps:stepsFor(t).filter(s=>!s.done).map(s=>s.title)});
  rows.push({type:'later',title:t.title,from});
 }
 return{tasks,backlog,rows};
}
