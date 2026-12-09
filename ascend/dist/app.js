import {initOnboarding} from './onboarding.js?v=29';
import {enhanceSelect} from './select-ui.mjs?v=3';
import {micButton,stopVoice} from './voice.mjs?v=1';
import {avatarSVG,placeholderSVG,openAvatarMaker,cleanAvatar} from './avatar.mjs?v=7';
import {mountSky} from './landing-fx.js?v=14';
import {applyChanges,replanPayload,rescheduleMissed} from './replan.mjs?v=2';
const skies={};
import{dayKey,minuteOf,taskBounds,currentTask,nextTask,isMissed,addDays,initialSeconds,progress,segmentSeconds,remainingSeconds,validateTask,stepSchedule,reconcileSteps,taskEmoji,weekProgress}from'./core.mjs?v=4';
const $=id=>document.getElementById(id), esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), uid=()=>crypto.randomUUID(), KEY='ascend.v1';
const icons={calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 11h18M8 15h2m4 0h2"/>',target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',checklist:'<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M8 2v4m8-4v4M8 13l3 3 5-6"/>',help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 .5c0 2-2.5 2-2.5 4M12 17h.01"/>',settings:'<path d="m10 3-.6 2.5-2 .9L5 5.7 3 9l1.8 1.8v2.4L3 15l2 3.3 2.4-.7 2 .9L10 21h4l.6-2.5 2-.9 2.4.7 2-3.3-1.8-1.8v-2.4L21 9l-2-3.3-2.4.7-2-.9L14 3z"/><circle cx="12" cy="12" r="3"/>',left:'<path d="m14 7-5 5 5 5"/>',right:'<path d="m10 7 5 5-5 5"/>',plus:'<path d="M12 5v14M5 12h14"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',play:'<path d="m9 5 11 7-11 7z"/>',pause:'<path d="M9 5v14M15 5v14"/>',volume:'<path d="m11 5-6 4H2v6h3l6 4zM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'};
icons.expand='<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>';icons.stop='<rect x="6" y="6" width="12" height="12" rx="2"/>';
const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]||icons.plus}</svg>`;
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
const emptyState=()=>({onboarded:false,backlog:[],preferences:null,version:1,goals:[],tasks:[],sessions:[],selectedGoal:'',active:null,demo:false});
let state=emptyState(),storageError=false;
try{const saved=localStorage.getItem(KEY);if(saved){const parsed=JSON.parse(saved);if(validBackup(parsed))state={...emptyState(),...parsed};else storageError=true;}}catch{storageError=true;}
let selectedDate=dayKey(), prepared=null, detached=false, toastTimeout, detailTaskId=null;
function validBackup(s){return s&&s.version===1&&Array.isArray(s.goals)&&Array.isArray(s.tasks)&&Array.isArray(s.sessions)&&s.goals.every(g=>typeof g.id==='string'&&typeof g.name==='string')&&s.tasks.every(t=>typeof t.id==='string'&&typeof t.title==='string'&&typeof t.date==='string'&&typeof t.start==='string'&&typeof t.end==='string'&&['task','commitment'].includes(t.kind)&&Number.isFinite(taskBounds(t).start)&&minuteOf(t.end)>minuteOf(t.start)&&(!t.substeps||(Array.isArray(t.substeps)&&t.substeps.every(v=>typeof v.id==='string'&&typeof v.title==='string'))))&&s.sessions.every(v=>Number.isFinite(v.seconds)&&v.seconds>=0&&typeof v.date==='string')&&(!s.active||(typeof s.active.title==='string'&&Number.isFinite(s.active.remaining)&&Number.isFinite(s.active.elapsed)&&['running','paused','ended'].includes(s.active.status)&&Number.isFinite(s.active.endAt)));}
function save(){try{localStorage.setItem(KEY,JSON.stringify(state));}catch{toast('Unable to save in this browser. Download a backup from Settings.');}}
function toast(text,action){const el=$('toast');el.textContent=text;if(action){const b=document.createElement('button');b.type='button';b.className='toast-action';b.textContent=action.label;b.onclick=()=>{el.hidden=true;clearTimeout(toastTimeout);action.onClick();};el.append(b);}el.hidden=false;clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>el.hidden=true,action?10000:4500);}
function goalName(id){return state.goals.find(g=>g.id===id)?.name||'General focus';}
function fmtTime(value){const[h,m]=value.split(':').map(Number);return`${h%12||12}${m?':'+String(m).padStart(2,'0'):''} ${h<12?'AM':'PM'}`;}
function niceDate(value,opts={month:'short',day:'numeric'}){return new Date(value+'T12:00:00').toLocaleDateString(undefined,opts);}
function options(selected,allText='No goal'){return`<option value="">${allText}</option>`+state.goals.map(g=>`<option value="${esc(g.id)}" ${g.id===selected?'selected':''}>${esc(g.name)}</option>`).join('');}
function goalProgress(id){return progress([...state.tasks,...(state.backlog||[]).map(t=>({...t,kind:'task',done:false}))],id);}
function setDone(task,done){task.done=done;if(done)task.completedAt??=Date.now();else delete task.completedAt;}
function render(){renderAvatar();
  if(state.selectedGoal&&!state.goals.some(g=>g.id===state.selectedGoal))state.selectedGoal='';
  $('goalFilter').innerHTML='<option value="">All goals</option>'+state.goals.map(g=>`<option value="${esc(g.id)}" ${g.id===state.selectedGoal?'selected':''}>${esc(g.name)}</option>`).join('');
  const ws=weekStart(selectedDate);$('headerDate').textContent=view==='week'?`${niceDate(ws)} – ${niceDate(addDays(ws,6))}`:niceDate(selectedDate,{weekday:'short',month:'short',day:'numeric'});
  $('todayButton').textContent=view==='week'?(ws===weekStart(dayKey())?'This week':`Week of ${niceDate(ws)}`):selectedDate===dayKey()?'Today':niceDate(selectedDate);$('prevDay').setAttribute('aria-label',view==='week'?'Previous week':'Previous day');$('nextDay').setAttribute('aria-label',view==='week'?'Next week':'Next day');
  renderTimeline();renderStats();renderFocus();
}
// ---- Calendar: day and week views ----------------------------------------
let view=state.view==='week'?'week':'day',pendingScroll=true,viewScroll={day:null,week:null},slipDismissed='';
const motionOK=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
const clock=s=>`${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;
const nowMinute=()=>{const n=new Date();return n.getHours()*60+n.getMinutes();};
function dayWord(date){const today=dayKey();if(date===today)return'Today';if(date===addDays(today,1))return'Tomorrow';if(date===addDays(today,-1))return'Yesterday';return niceDate(date,{weekday:'short',month:'short',day:'numeric'});}
const dayPhrase=d=>{const w=dayWord(d);return /^(Today|Tomorrow|Yesterday)$/.test(w)?w.toLowerCase():w;};
const weekStart=date=>{const d=new Date(date+'T12:00:00');return addDays(date,-((d.getDay()+6)%7));};
function clashing(){const p=state.preferences;if(!p?.busy?.length)return[];const now=Date.now();return state.tasks.filter(t=>t.kind==='task'&&!t.done&&t.id!==state.active?.taskId&&taskBounds(t).start>now&&p.busy.some(b=>b.days?.includes(new Date(t.date+'T12:00:00').getDay())&&minuteOf(t.start)<minuteOf(b.end)&&minuteOf(t.end)>minuteOf(b.start)));}
function needsTime(){const missed=slipped(),clash=clashing().filter(t=>!missed.includes(t));return{missed,clash,all:[...missed,...clash]};}
function slipped(){const from=addDays(dayKey(),-6),now=Date.now();return state.tasks.filter(t=>t.date>=from&&t.id!==state.active?.taskId&&isMissed(t,now)).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));}
function renderSlipped(){const {missed,clash,all}=detailTaskId?{missed:[],clash:[],all:[]}:needsTime(),key=all.map(t=>t.id).join(),box=$('slipped');box.hidden=!all.length||key===slipDismissed;if(box.hidden)return;const head=!missed.length?`${clash.length} ${clash.length===1?'task clashes':'tasks clash'} with your commitments.`:!clash.length?`${missed.length} ${missed.length===1?'task':'tasks'} slipped by.`:`${all.length} tasks need new times.`;const sub=missed.length&&clash.length?`${missed.length} slipped by, ${clash.length} ${clash.length===1?'clashes':'clash'} with your commitments`:all.length===1?esc(all[0].title):missed.length?'No harm done.':'Your week changed.';box.innerHTML=`<span class="slip-dot" aria-hidden="true"></span><p><strong>${head}</strong> <span>${sub}</span></p><button class="slip-go" id="slipGo" type="button">Find new times</button><button class="slip-x icon-button" id="slipX" type="button" aria-label="Dismiss">${icon('close')}</button>`;$('slipGo').onclick=findNewTimes;$('slipX').onclick=()=>{slipDismissed=key;box.hidden=true;};}
function findNewTimes(){const ids=needsTime().all.map(t=>t.id);if(!ids.length)return;const before={tasks:structuredClone(state.tasks),backlog:structuredClone(state.backlog||[])};const r=rescheduleMissed(state,ids,{stepsFor});state.tasks=r.tasks;state.backlog=r.backlog;save();render();const moved=r.rows.filter(x=>x.type==='moved'),later=r.rows.filter(x=>x.type==='later');const one=moved.length===1&&!later.length?moved[0]:null;toast(one?`Moved “${one.title}” to ${dayPhrase(one.to.date)} at ${fmtTime(one.to.start)}.`:`Found new times for ${moved.length} ${moved.length===1?'task':'tasks'}${later.length?`. ${later.length} kept for later`:''}.`,{label:'Undo',onClick:()=>{state.tasks=before.tasks;state.backlog=before.backlog;save();render();}});}
function setView(next){if(view===next)return;view=next;state.view=next;detailTaskId=null;pendingScroll=true;save();render();}
function checkButton(t,top){return`<button class="task-check ${t.done?'is-done':''}" type="button" style="top:${top}px" data-check="${esc(t.id)}" role="checkbox" aria-checked="${!!t.done}" aria-label="${esc(t.title)}: ${t.done?'completed':'mark complete'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6.5 12.5 3.6 3.6L17.5 8.5"/></svg></button>`;}
function toggleDone(id){const i=state.tasks.findIndex(t=>t.id===id),task=state.tasks[i];if(!task||task.kind!=='task')return;if(state.active?.taskId===id&&!task.done){endCheckIn();return;}const before=structuredClone(task);setDone(task,!task.done);if(task.done){task.substeps=stepsFor(task).map(s=>({...s,done:true}));task.step='';if(prepared?.taskId===id)prepared=null;}save();renderTimeline();renderStats();renderFocus();const b=document.querySelector(`[data-check="${CSS.escape(id)}"]`);if(task.done&&b&&motionOK())b.animate([{transform:'scale(.6)'},{transform:'scale(1.18)'},{transform:'scale(1)'}],{duration:380,easing:'cubic-bezier(.2,.8,.2,1)'});toast(task.done?`Done. “${task.title}” is complete.`:'Task reopened.',{label:'Undo',onClick:()=>{const j=state.tasks.findIndex(t=>t.id===id);if(j>=0)state.tasks[j]=before;save();renderTimeline();renderStats();renderFocus();}});}
function wireBlocks(root){root.querySelectorAll('[data-task]').forEach(b=>b.onclick=()=>zoomIntoTask(b));root.querySelectorAll('[data-check]').forEach(b=>b.onclick=e=>{e.stopPropagation();toggleDone(b.dataset.check);});}
function scrollTo(el,startHour,pxPerMin,firstStart){let target;if(view==='day'?selectedDate===dayKey():weekStart(dayKey())===weekStart(selectedDate))target=(nowMinute()-startHour*60-60)*pxPerMin;else target=firstStart!=null?(firstStart-startHour*60-30)*pxPerMin:0;el.scrollTop=Math.max(0,target);}
function renderTimeline(){if(detailTaskId&&state.tasks.some(t=>t.id===detailTaskId)){renderDetail();return;}detailTaskId=null;$('taskDetail').hidden=true;$('addTask').hidden=false;$('viewToggle').hidden=false;document.querySelector('.schedule-footer').hidden=false;document.querySelectorAll('#viewToggle [data-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===view));renderSlipped();if(view==='week'){renderWeek();return;}$('weekView').hidden=true;$('timelineScroll').hidden=false;$('scheduleHeading').textContent='Your day';const now=Date.now(),tasks=state.tasks.filter(t=>t.date===selectedDate).sort((a,b)=>a.start.localeCompare(b.start));const startHour=Math.min(8,...tasks.map(t=>Math.floor(minuteOf(t.start)/60)));const endHour=Math.max(21,...tasks.map(t=>Math.ceil(minuteOf(t.end)/60)));const height=(endHour-startHour)*60;$('timeline').style.height=height+'px';let html='';for(let h=startHour;h<=endHour;h++)html+=`<span class="hour-label" style="top:${(h-startHour)*60}px">${h%12||12} ${h<12?'AM':'PM'}</span>`;
for(const t of tasks){const top=minuteOf(t.start)-startHour*60,duration=minuteOf(t.end)-minuteOf(t.start),h=Math.max(duration-2,21),missed=isMissed(t,now),isTask=t.kind==='task';html+=`<button class="task-block ${isTask?'has-check':'commitment'} ${t.done?'done':''} ${missed?'missed':''}" style="top:${top}px;height:${h}px;left:3px;right:0" data-task="${esc(t.id)}" aria-label="${esc(t.title)}, ${fmtTime(t.start)} to ${fmtTime(t.end)}${t.done?', completed':missed?', missed':''}">${duration>=35?`<span class="task-time">${missed?'<b class="task-flag">Missed</b> ':''}${fmtTime(t.start)} – ${fmtTime(t.end)}</span>`:''}<span class="task-name">${duration<35&&missed?'<b class="task-flag">Missed</b> ':''}${esc(t.title)} <span class="task-emoji" aria-hidden="true">${taskEmoji(t.title,t.kind)}</span></span>${duration>=75&&t.step?`<span class="task-step">${esc(t.step)}</span>`:''}${duration>=100&&t.goalId?`<span class="task-goal">${esc(goalName(t.goalId))}</span>`:''}</button>`;if(isTask)html+=checkButton(t,top+(h<38?(h-24)/2:7));}
const nowMin=nowMinute();if(selectedDate===dayKey()&&nowMin>=startHour*60&&nowMin<=endHour*60)html+=`<div class="now-line" style="top:${nowMin-startHour*60}px"><span>NOW ${fmtTime(`${Math.floor(nowMin/60)}:${String(nowMin%60).padStart(2,'0')}`)}</span></div>`;
$('timeline').innerHTML=html;
$('timelineScroll').classList.toggle('is-empty',!tasks.length);$('timelineScroll').inert=!tasks.length;
$('emptyDay').hidden=!!tasks.length;
$('emptyDay').innerHTML=!tasks.length?`<span class="empty-symbol" aria-hidden="true">✳︎</span><h3>A little room to begin.</h3><button class="primary" id="emptyAddTask">Add a task</button>${state.goals.length<3?`<button class="text-button" id="emptyPlan">${state.goals.length?'Plan a new goal':'Plan a goal with Ascend'}</button>`:''}${!state.tasks.length?'<button class="text-button" id="emptySample">Explore a sample day</button>':''}`:'';
wireBlocks($('timeline'));
if($('emptyAddTask'))$('emptyAddTask').onclick=()=>openTask();if($('emptySample'))$('emptySample').onclick=loadSample;if($('emptyPlan'))$('emptyPlan').onclick=()=>planNewGoal();
const mins=tasks.reduce((s,t)=>s+minuteOf(t.end)-minuteOf(t.start),0);$('scheduleSummary').textContent=tasks.length?`${tasks.length} ${tasks.length===1?'item':'items'} · ${Math.floor(mins/60)}h ${mins%60?mins%60+'m ':''}planned`:'';$('dayCaption').textContent=niceDate(selectedDate,{weekday:'long'});
if(viewScroll.day!=null){$('timelineScroll').scrollTop=viewScroll.day;viewScroll.day=null;}else if(pendingScroll&&tasks.length){pendingScroll=false;scrollTo($('timelineScroll'),startHour,1,tasks[0]&&minuteOf(tasks[0].start));}}
const WEEK_PX=.8;
function renderWeek(){$('timelineScroll').hidden=true;$('emptyDay').hidden=true;$('weekView').hidden=false;$('scheduleHeading').textContent='Your week';const today=dayKey(),now=Date.now(),days=Array.from({length:7},(_,i)=>addDays(weekStart(selectedDate),i));const tasks=state.tasks.filter(t=>t.date>=days[0]&&t.date<=days[6]);const startHour=Math.min(8,...tasks.map(t=>Math.floor(minuteOf(t.start)/60))),endHour=Math.max(21,...tasks.map(t=>Math.ceil(minuteOf(t.end)/60)));const P=WEEK_PX;let head='',grid='';
for(const d of days){const n=new Date(d+'T12:00:00');head+=`<button type="button" class="wv-day ${d===today?'is-today':''}" data-day="${d}" aria-label="Open ${n.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})}"><span>${n.toLocaleDateString(undefined,{weekday:'short'})}</span><b>${n.getDate()}</b></button>`;}
for(let h=startHour;h<=endHour;h++)grid+=`<span class="wv-hour" style="top:${(h-startHour)*60*P}px"><b>${h%12||12}${h<12?'a':'p'}</b></span>`;
days.forEach((d,c)=>{if(d===today)grid+=`<i class="wv-today" style="--c:${c}"></i>`;});
for(const t of tasks.sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start))){const c=days.indexOf(t.date),top=(minuteOf(t.start)-startHour*60)*P,len=minuteOf(t.end)-minuteOf(t.start),h=Math.max(len*P-2,14),missed=isMissed(t,now);grid+=`<button type="button" class="wv-b ${t.kind==='commitment'?'commitment':''} ${t.done?'done':''} ${missed?'missed':''} ${h<30?'is-short':''}" style="--c:${c};top:${top}px;height:${h}px" data-task="${esc(t.id)}" aria-label="${esc(t.title)}, ${niceDate(t.date,{weekday:'long'})} ${fmtTime(t.start)} to ${fmtTime(t.end)}${t.done?', completed':missed?', missed':''}"><span>${esc(t.title)}</span>${h>=30?`<small>${fmtTime(t.start)}</small>`:''}</button>`;}
const nowMin=nowMinute(),ti=days.indexOf(today);if(ti>=0&&nowMin>=startHour*60&&nowMin<=endHour*60)grid+=`<div class="wv-now" style="--c:${ti};top:${(nowMin-startHour*60)*P}px"></div>`;
const kept=$('weekScroll')?.scrollTop;$('weekView').innerHTML=`<div class="wv-head">${head}</div><div class="wv-scroll" id="weekScroll"><div class="wv-grid" style="height:${(endHour-startHour)*60*P}px">${grid}</div></div>`;
$('weekView').querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>{selectedDate=b.dataset.day;view='day';state.view='day';pendingScroll=true;save();render();});
wireBlocks($('weekView'));
const mins=tasks.reduce((s,t)=>s+minuteOf(t.end)-minuteOf(t.start),0),count=tasks.filter(t=>t.kind==='task').length;$('scheduleSummary').textContent=tasks.length?`${count} ${count===1?'task':'tasks'} · ${Math.floor(mins/60)}h ${mins%60?mins%60+'m ':''}planned`:'Nothing planned this week';$('dayCaption').textContent=`${niceDate(days[0])} – ${niceDate(days[6])}`;
const scroller=$('weekScroll');if(viewScroll.week!=null){scroller.scrollTop=viewScroll.week;viewScroll.week=null;}else if(!pendingScroll&&kept!=null)scroller.scrollTop=kept;else if(pendingScroll){pendingScroll=false;const first=tasks.length?Math.min(...tasks.map(t=>minuteOf(t.start))):null;scrollTo(scroller,startHour,P,first);}}

// Opening a task: the block itself grows to fill the card and becomes the
// breakdown, while the calendar behind it zooms past. Back reverses it.
let zooming=false;
const ZOOM_EASE='cubic-bezier(.2,.8,.2,1)';
function ghostFor(block,body){const b=body.getBoundingClientRect(),r=block.getBoundingClientRect(),cs=getComputedStyle(block);const ghost=document.createElement('div');ghost.className='zoom-ghost';ghost.setAttribute('aria-hidden','true');ghost.innerHTML=`<span>${esc((block.querySelector('.task-name')||block.querySelector('span'))?.textContent||'')}</span>`;const x=r.left-b.left,y=r.top-b.top,rad=parseFloat(cs.borderTopLeftRadius)||8;Object.assign(ghost.style,{left:'0px',top:'0px',width:`${b.width}px`,height:`${b.height}px`});Object.assign(ghost.firstChild.style,{left:`${x+10}px`,top:`${y+7}px`,maxWidth:`${Math.max(0,r.width-20)}px`,color:cs.color});body.append(ghost);
 // Only clip-path, opacity and colour change while it grows, so the browser never has to lay the page out mid-animation.
 return{ghost,from:{clipPath:`inset(${y}px ${b.width-x-r.width}px ${b.height-y-r.height}px ${x}px round ${rad}px)`,backgroundColor:cs.backgroundColor},full:{clipPath:'inset(0px 0px 0px 0px round 10px)',backgroundColor:'rgb(255, 255, 255)'},origin:`${x+r.width/2}px ${y+r.height/2}px`};}
// Progressive disclosure: the breakdown arrives piece by piece (toolbar, title,
// progress, each substep, then the actions) instead of all at once.
function revealDetail(){const items=[...$('taskDetail').children].flatMap(el=>el.classList.contains('minute-timeline')?[...el.children]:[el]);items.forEach((el,i)=>el.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:300,delay:Math.min(i,9)*65,easing:ZOOM_EASE,fill:'backwards'}));}
async function zoomIntoTask(button){
 if(zooming)return;zooming=true;
 const id=button.dataset.task,body=document.querySelector('.schedule-body'),context=view==='week'?$('weekView'):$('timelineScroll');
 if(view==='week')viewScroll.week=$('weekScroll').scrollTop;else viewScroll.day=$('timelineScroll').scrollTop;
 if(motionOK()){
  const {ghost,from,full,origin}=ghostFor(button,body);Object.assign(ghost.style,from);button.style.visibility='hidden';
  context.style.transformOrigin=origin;
  const away=context.animate([{transform:'scale(1)',opacity:1},{transform:'scale(1.08)',opacity:0}],{duration:300,easing:ZOOM_EASE,fill:'forwards'});
  ghost.firstChild.animate([{opacity:1},{opacity:0}],{duration:140,fill:'forwards'});
  const chrome=[$('scheduleHeading'),document.querySelector('.schedule-meta'),$('slipped'),document.querySelector('.heading-actions'),document.querySelector('.schedule-footer')].filter(el=>el&&!el.hidden);
  chrome.forEach(el=>el.animate([{opacity:1},{opacity:0}],{duration:140,fill:'forwards'}));
  await ghost.animate([from,full],{duration:340,easing:ZOOM_EASE,fill:'forwards'}).finished;
  detailTaskId=id;renderTimeline();away.cancel();context.style.transformOrigin='';chrome.forEach(el=>el.getAnimations().forEach(x=>x.cancel()));
  $('scheduleHeading').animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:260,easing:ZOOM_EASE});
  document.querySelector('.schedule-meta').animate([{opacity:0},{opacity:1}],{duration:260,delay:60,fill:'backwards'});
  revealDetail();
  ghost.animate([{opacity:1},{opacity:0}],{duration:200,easing:'ease-out',fill:'forwards'}).finished.then(()=>ghost.remove());
 }else{detailTaskId=id;renderTimeline();}
 $('taskDetail').scrollTop=0;$('backToDay')?.focus({preventScroll:true});zooming=false;
}
async function backToDay(){
 if(zooming)return;const id=detailTaskId;if(!id)return;zooming=true;
 const body=document.querySelector('.schedule-body');
 if(motionOK())await $('taskDetail').animate([{opacity:1,transform:'none'},{opacity:0,transform:'scale(.985)'}],{duration:130,easing:'ease-in',fill:'forwards'}).finished;
 detailTaskId=null;renderTimeline();$('taskDetail').getAnimations().forEach(a=>a.cancel());
 const context=view==='week'?$('weekView'):$('timelineScroll'),target=context.querySelector(`[data-task="${CSS.escape(id)}"]`);
 if(motionOK()&&target){
  const {ghost,from,full,origin}=ghostFor(target,body);target.style.visibility='hidden';ghost.firstChild.style.opacity=0;
  context.style.transformOrigin=origin;
  context.animate([{transform:'scale(1.08)',opacity:0},{transform:'scale(1)',opacity:1}],{duration:340,easing:ZOOM_EASE});
  ghost.firstChild.animate([{opacity:0},{opacity:1}],{duration:160,delay:180,fill:'forwards'});
  await ghost.animate([full,from],{duration:340,easing:ZOOM_EASE,fill:'forwards'}).finished;
  target.style.visibility='';ghost.remove();context.style.transformOrigin='';
 }
 target?.focus({preventScroll:true});zooming=false;
}

function stepsFor(task){
  if(Array.isArray(task.substeps))return task.substeps;
  return task.step?[{id:task.id+'-first',title:task.step,done:!!task.done}]:[];
}
function minuteLabel(value){return `${String(Math.floor(value/60)).padStart(2,'0')}:${String(value%60).padStart(2,'0')}`;}
function renderDetail(){
  const task=state.tasks.find(t=>t.id===detailTaskId);if(!task){detailTaskId=null;renderTimeline();return;}
  $('timelineScroll').hidden=true;$('weekView').hidden=true;$('slipped').hidden=true;$('viewToggle').hidden=true;$('emptyDay').hidden=true;$('taskDetail').hidden=false;$('addTask').hidden=true;
  document.querySelector('.schedule-footer').hidden=true;$('scheduleHeading').textContent='Task breakdown';
  $('scheduleSummary').textContent=niceDate(task.date,{weekday:'short',month:'short',day:'numeric'});
  $('dayCaption').textContent=`${minuteOf(task.end)-minuteOf(task.start)} min`;
  const steps=stepSchedule({...task,substeps:stepsFor(task)}),count=steps.filter(s=>s.done).length;
  const totalMinutes=minuteOf(task.end)-minuteOf(task.start),pxPerMinute=Math.max(3,Math.min(10,420/totalMinutes));
  let rows='';
  for(const step of steps){
    const ticks=Array.from({length:step.minutes},(_,i)=>`<i class="minute-tick ${i%5===0?'major':''}" style="top:${i*pxPerMinute}px"></i>`).join('');
    rows+=`<div class="minute-step ${step.done?'completed':''}" style="min-height:${Math.max(step.minutes*pxPerMinute,80)}px"><div class="minute-scale"><time>${minuteLabel(step.startMinute)}</time>${ticks}</div><label class="substep-card"><input type="checkbox" data-step="${esc(step.id)}" ${step.done?'checked':''}><span><strong>${esc(step.title)}</strong><small>${step.minutes} min · ${minuteLabel(step.startMinute)}–${minuteLabel(step.endMinute)}</small></span></label></div>`;
  }
  $('taskDetail').innerHTML=`<div class="detail-toolbar"><button class="text-button" id="backToDay">${icon('left')}Back to day</button><button class="secondary small-button" id="editDetail">Edit task</button></div><div class="detail-heading"><h2>${esc(task.title)} <span aria-hidden="true">${taskEmoji(task.title,task.kind)}</span></h2><p>${fmtTime(task.start)} – ${fmtTime(task.end)}${task.goalId?' · '+esc(goalName(task.goalId)):''}</p></div>${steps.length?`<div class="detail-progress"><span>${count} of ${steps.length} substeps</span><div><i style="width:${count/steps.length*100}%"></i></div></div><div class="minute-timeline">${rows}<time class="end-time">${minuteLabel(minuteOf(task.end))}</time></div>`:`<div class="detail-empty"><p>${task.kind==='commitment'?'Time reserved.':'Break this task into smaller steps.'}</p>${task.kind==='task'?'<button class="secondary" id="addSubsteps">Add substeps</button>':''}</div>`}<div class="detail-actions">${task.kind==='task'?`<button class="primary" id="detailFocus" ${task.done?'disabled':''}>Focus on task</button><button class="secondary" id="detailComplete">${task.done?'Reopen task':'Mark complete'}</button>`:''}</div>`;
  $('backToDay').onclick=backToDay;$('editDetail').onclick=()=>openTask(task.id);
  if($('addSubsteps'))$('addSubsteps').onclick=()=>{openTask(task.id);$('taskSteps').focus();};
  $('taskDetail').querySelectorAll('[data-step]').forEach(input=>input.onchange=()=>{task.substeps=stepsFor(task).map(step=>step.id===input.dataset.step?{...step,done:input.checked}:step);task.step=task.substeps.find(step=>!step.done)?.title||'';if(!input.checked)setDone(task,false);if(prepared?.taskId===task.id)prepared.step=task.step;if(state.active?.taskId===task.id)state.active.step=task.step;save();const scroll=$('taskDetail').scrollTop;renderDetail();$('taskDetail').scrollTop=scroll;renderFocus();renderStats();$('taskDetail').querySelector(`[data-step="${CSS.escape(input.dataset.step)}"]`)?.focus({preventScroll:true});});
  if($('detailFocus'))$('detailFocus').onclick=()=>focusOnTask(task,$('detailFocus').getBoundingClientRect());
  if($('detailComplete'))$('detailComplete').onclick=()=>{if(state.active?.taskId===task.id){endCheckIn();return;}setDone(task,!task.done);if(task.done)task.substeps=stepsFor(task).map(step=>({...step,done:true}));save();renderDetail();renderStats();renderFocus();};
}
function renderStats(){const id=state.selectedGoal,p=weekProgress(state.tasks,id),sessions=state.sessions.filter(s=>!id||s.goalId===id);let seconds=sessions.reduce((a,s)=>a+s.seconds,0);if(state.active&&(!id||state.active.goalId===id))seconds+=state.active.elapsed+segmentSeconds(state.active);const hours=seconds/3600;$('hoursValue').innerHTML=`${hours===0?'0':hours<.1?'<0.1':hours.toFixed(1).replace(/\.0$/,'')}<span>h</span>`;$('hoursGoal').textContent=id?goalName(id):'your goals';const week=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return {label:d.toLocaleDateString(undefined,{weekday:'short'}),minutes:Math.round(sessions.filter(s=>s.date===dayKey(d)).reduce((n,s)=>n+s.seconds,0)/60)};});const peak=Math.max(30,...week.map(d=>d.minutes));$('focusWeek').innerHTML=week.map(d=>`<div title="${d.label}: ${d.minutes} minutes"><i style="height:${Math.max(3,d.minutes/peak*100)}%"></i><span>${d.label[0]}</span></div>`).join('');$('sessionsCount').textContent=sessions.length?`${sessions.length} ${sessions.length===1?'session':'sessions'}`:'0 sessions';
$('progressPercent').innerHTML=p.total?`${p.percent}<span>%</span>`:'–';$('progressLabel').textContent=p.total?`${p.complete} of ${p.total} due ${p.total===1?'task':'tasks'} done`:'Nothing due yet';$('progressDetail').textContent=id?goalName(id):'All goals';
// One bar per day: the track is what was due, the fill is what got done.
const now=Date.now(),today=dayKey(),days=Array.from({length:7},(_,i)=>{const key=addDays(today,i-6),list=state.tasks.filter(t=>t.kind==='task'&&t.date===key&&(!id||t.goalId===id)&&(t.done||taskBounds(t).end<=now));return{key,label:new Date(key+'T12:00:00').toLocaleDateString(undefined,{weekday:'short'}),due:list.length,done:list.filter(t=>t.done).length};});const most=Math.max(1,...days.map(d=>d.due));
$('chartWrap').innerHTML=`<div class="pbars" role="img" aria-label="Tasks done each day for the last seven days: ${days.map(d=>`${d.label} ${d.done} of ${d.due}`).join(', ')}">${days.map(d=>`<div class="pbar ${d.key===today?'is-today':''}" title="${d.label}: ${d.due?`${d.done} of ${d.due} done`:'nothing due'}"><i style="height:${d.due?Math.max(14,d.due/most*100):6}%" class="${d.due?'':'is-empty'}"><b style="height:${d.due?d.done/d.due*100:0}%"></b></i><span>${d.label[0]}</span></div>`).join('')}</div>`;}
function slotFor(t){return{taskId:t.id,goalId:t.goalId,title:t.title,step:t.step,remaining:initialSeconds(t),total:initialSeconds(t),scheduled:true,slot:{date:t.date,start:t.start,end:t.end,upcoming:taskBounds(t).start>Date.now()}};}
function selection(){if(state.active)return state.active;if(prepared)return prepared;if(!detached){const t=currentTask(state.tasks)||nextTask(state.tasks);if(t)return slotFor(t);}return null;}
function renderFocus(){const s=selection(),active=state.active;const secs=s?(active?remainingSeconds(active):s.remaining):1500;
let status='Free time',when='',caption='';
if(active){status=active.status==='running'?'Focusing':active.status==='ended'?'Finished':'Paused';when=active.status==='running'?`Ends ${fmtTime(new Date(active.endAt).toTimeString().slice(0,5))}`:active.status==='paused'?'Take your time':'';caption=active.status==='ended'?'Session complete':`of ${Math.round(active.total/60)} min`;}
else if(s?.slot){status=s.slot.upcoming?'Up next':'Now';when=s.slot.upcoming?`${dayWord(s.slot.date)} · ${fmtTime(s.slot.start)}`:`Until ${fmtTime(s.slot.end)}`;caption=s.slot.upcoming?`${Math.round(s.remaining/60)} min session`:'left in this block';}
else if(s){status='Ready';caption=`${Math.round(s.remaining/60)} min session`;}
else caption='25 min session';
const card=document.querySelector('.focus-card');card.dataset.state=active?active.status:s?.slot?(s.slot.upcoming?'next':'now'):s?'ready':'free';
$('focusStatus').textContent=status;$('focusWhen').textContent=when;
$('focusHeading').textContent=s?`${s.title} ${taskEmoji(s.title)}`:'Nothing scheduled';$('focusContext').textContent=s?(s.step?`Next step · ${s.step}`:(s.taskId?'':'Independent session')):'Start a session for anything you like.';
$('timer').textContent=clock(secs);$('timerCaption').textContent=caption;updateTimerVisual(secs,active?.total||s?.remaining||1500);$('immersivePause').textContent=active?.status==='paused'?'Resume':'Pause';
const startLabel=!s?'Start a session':s.slot?.upcoming?'Start now':'Start';
$('timerActions').innerHTML=active?(active.status==='ended'?'<button class="primary" id="checkIn">Check in</button>':`<button class="primary" id="pauseTimer">${active.status==='running'?'Pause':'Resume'}</button><button class="secondary" id="finishTimer">Finish</button>`):`<button class="primary" id="startTimer">${startLabel}</button>`;
$('focusSecondary').innerHTML=active&&active.status!=='ended'?'<button id="enterFocus">Focus view</button>':active?'':`<button id="independentButton">${s?'Something else':'Choose what to work on'}</button>${detached||prepared?'<button id="followSchedule">Back to schedule</button>':''}`;
for(const [id,name] of [['startTimer','play'],['pauseTimer',active?.status==='running'?'pause':'play'],['finishTimer','stop'],['checkIn','checklist'],['enterFocus','expand'],['independentButton','plus'],['followSchedule','calendar']]){const button=$(id);if(button)button.innerHTML=icon(name)+'<span>'+button.textContent+'</span>';}
if($('enterFocus'))$('enterFocus').onclick=()=>enterFocus();if($('startTimer'))$('startTimer').onclick=()=>startTimer();if($('pauseTimer'))$('pauseTimer').onclick=togglePause;if($('finishTimer'))$('finishTimer').onclick=()=>endCheckIn();if($('checkIn'))$('checkIn').onclick=()=>showFinish();if($('independentButton'))$('independentButton').onclick=openIndependent;if($('followSchedule'))$('followSchedule').onclick=()=>{prepared=null;detached=false;renderFocus();};
renderImmersive();}
function startTimer(origin=$('startTimer')?.getBoundingClientRect()){let s=selection();if(!s){openIndependent();return;}const {slot,...rest}=s;const now=Date.now();state.active={...rest,id:uid(),date:dayKey(),remaining:s.remaining,total:s.remaining,elapsed:0,status:'running',runningSince:now,endAt:now+s.remaining*1000};prepared=null;save();renderFocus();renderStats();enterFocus(origin);}
function focusOnTask(task,origin){if(state.active){toast('Finish your current session first.');return false;}prepared=slotFor(task);delete prepared.slot;detached=false;if(task.goalId&&state.selectedGoal!==task.goalId){state.selectedGoal=task.goalId;save();render();}startTimer(origin);return true;}

function accrue(){const s=state.active;if(!s||s.status!=='running')return;s.elapsed+=segmentSeconds(s);s.remaining=remainingSeconds(s);s.runningSince=null;}
function togglePause(){const s=state.active;if(!s)return;if(s.status==='running'){accrue();s.status='paused';}else{const now=Date.now();s.status='running';s.runningSince=now;s.endAt=now+s.remaining*1000;}save();renderFocus();}
function endCheckIn(){if(!state.active)return;accrue();state.active.status='ended';save();renderFocus();showFinish();}
function showFinish(){leaveFocus();const s=state.active;if(!s)return;$('finishMessage').textContent=`You spent ${Math.max(0,Math.round(s.elapsed/60))} ${Math.round(s.elapsed/60)===1?'minute':'minutes'} on “${s.title}”. ${s.taskId?'How did it go?':'Every bit of focus counts.'}`;$('markComplete').hidden=!s.taskId;$('saveProgress').textContent=s.taskId?'Save session · more to do':'Save session';if(!$('finishDialog').open)$('finishDialog').showModal();}
function logSession(complete=false){const s=state.active;if(!s)return;accrue();if(s.elapsed>0)state.sessions.push({id:s.id,taskId:s.taskId||null,goalId:s.goalId||'',title:s.title,date:s.date,seconds:Math.round(s.elapsed),endedAt:Date.now()});if(complete){const task=state.tasks.find(t=>t.id===s.taskId);if(task){setDone(task,true);task.substeps=stepsFor(task).map(step=>({...step,done:true}));}}state.active=null;prepared=null;detached=false;save();$('finishDialog').close();render();toast(complete?'One more step forward. Task completed.':'Your focus time is saved.');}
function openTask(id){const task=state.tasks.find(t=>t.id===id);$('taskForm').reset();delete $('taskForm').dataset.backlogId;$('taskError').textContent='';$('taskId').value=task?.id||'';$('taskDialogTitle').textContent=task?'Edit scheduled task':'Plan a task';$('taskTitle').value=task?.title||'';$('taskKind').value=task?.kind||'task';$('completionLabel').hidden=!task||task.kind!=='task';$('taskDone').checked=task?.done||false;$('taskGoal').innerHTML=options(task?.goalId??state.selectedGoal);$('taskSteps').value=(task?stepsFor(task):[]).map(x=>x.title).join('\n');$('substepsLabel').hidden=task?.kind==='commitment';$('taskDate').value=task?.date||selectedDate;const now=new Date();const h=Math.min(22,now.getHours()+1);$('taskStart').value=task?.start||`${String(h).padStart(2,'0')}:00`;$('taskEnd').value=task?.end||`${String(h).padStart(2,'0')}:30`;$('deleteTask').hidden=!task;$('focusTask').hidden=!task||task.kind!=='task'||task.done;$('taskGoal').disabled=$('taskKind').value==='commitment';$('taskDialog').showModal();}
$('taskKind').onchange=()=>{$('substepsLabel').hidden=$('taskKind').value==='commitment';$('taskGoal').disabled=$('taskKind').value==='commitment';$('completionLabel').hidden=!$('taskId').value||$('taskKind').value!=='task';};
$('taskForm').onsubmit=e=>{e.preventDefault();const id=$('taskId').value;const prior=state.tasks.find(t=>t.id===id);if(state.active?.taskId===id){$('taskError').textContent='Finish the active focus session before editing this task.';return;}const task={...prior,id:id||uid(),title:$('taskTitle').value.trim(),kind:$('taskKind').value,goalId:$('taskKind').value==='commitment'?'':$('taskGoal').value,step:'',substeps:[],date:$('taskDate').value,start:$('taskStart').value,end:$('taskEnd').value,done:$('taskKind').value==='task'&&$('taskDone').checked};setDone(task,task.done);const titles=$('taskSteps').value.split('\n').map(v=>v.trim()).filter(Boolean);if(task.kind==='task'&&titles.length>minuteOf(task.end)-minuteOf(task.start)){$('taskError').textContent='Allow at least one minute per substep.';return;}task.substeps=task.kind==='task'?reconcileSteps(prior?stepsFor(prior):[],titles,uid):[];task.step=task.substeps.find(v=>!v.done)?.title||'';const error=validateTask(task,state.tasks);if(error){$('taskError').textContent=error;return;}if(prior)state.tasks=state.tasks.map(t=>t.id===id?task:t);else state.tasks.push(task);if($('taskForm').dataset.backlogId)state.backlog=(state.backlog||[]).filter(t=>t.id!==$('taskForm').dataset.backlogId);if(prepared?.taskId===id)prepared=null;selectedDate=task.date;save();$('taskDialog').close();render();toast(prior?'Task updated.':'Task added.');};
$('deleteTask').onclick=()=>{const id=$('taskId').value;if(state.active?.taskId===id){$('taskError').textContent='Finish the active focus session before deleting this task.';return;}if(!confirm('Delete this task? Logged focus time will be kept.'))return;state.tasks=state.tasks.filter(t=>t.id!==id);if(prepared?.taskId===id)prepared=null;save();$('taskDialog').close();render();toast('Task removed.');};
$('focusTask').onclick=()=>{if(state.active){$('taskError').textContent='Finish your current focus session before switching tasks.';return;}const t=state.tasks.find(t=>t.id===$('taskId').value);const origin=$('focusTask').getBoundingClientRect();$('taskDialog').close();focusOnTask(t,origin);};
function planLine(id,p){const last=state.tasks.filter(t=>t.goalId===id).map(t=>t.date).sort().at(-1);return `${p.complete} of ${p.total} ${p.total===1?'task':'tasks'} in your plan done${last&&last>=dayKey()?` · plan runs to ${niceDate(last)}`:''}`;}
function planNewGoal(){if(state.goals.length>=3){openGoals();return;}$('goalsDialog').open&&$('goalsDialog').close();setup.open();}
function openGoals(){const full=state.goals.length>=3;$('planGoal').disabled=full;$('goalNewNote').textContent=full?'Three goals is the limit for now, so each one gets real time.':state.goals.length?'Ascend asks a few questions and fits it around your current plan.':'Ascend asks a few questions and fits it around your week.';$('planGoal').onclick=planNewGoal;document.querySelector('.goal-quick').hidden=full;$('goalsList').innerHTML=state.goals.length?state.goals.map(g=>{const p=goalProgress(g.id);return`<div class="goal-row ${state.selectedGoal===g.id?'selected':''}"><div><strong>${esc(g.name)}</strong><p>${planLine(g.id,p)}</p>${g.commitment?`<button class="text-button" data-letter="${esc(g.id)}">Your letter</button>`:''}</div><button data-select-goal="${esc(g.id)}">${state.selectedGoal===g.id?'Selected':'Select'}</button></div>`;}).join(''):'<p class="dialog-description">Your first goal starts here.</p>';$('goalsList').querySelectorAll('[data-select-goal]').forEach(b=>b.onclick=()=>{state.selectedGoal=b.dataset.selectGoal;save();render();$('goalsDialog').close();});$('goalsList').querySelectorAll('[data-letter]').forEach(b=>b.onclick=()=>showLetter(b.dataset.letter));const backlog=state.backlog||[];if(backlog.length){const section=document.createElement('section');section.className='goal-backlog';section.innerHTML='<h3>For later</h3>'+backlog.map(t=>`<div class="goal-row"><div><strong>${esc(t.title)}</strong><p>${esc(goalName(t.goalId))} · ${t.minutes} min</p></div><button data-backlog="${esc(t.id)}">Schedule</button></div>`).join('');$('goalsList').append(section);section.querySelectorAll('[data-backlog]').forEach(b=>b.onclick=()=>{const task=backlog.find(t=>t.id===b.dataset.backlog);$('goalsDialog').close();openTask();$('taskTitle').value=task.title;$('taskGoal').value=task.goalId;$('taskGoal').dispatchEvent(new Event('change'));$('taskSteps').value=task.substeps.join('\n');$('taskForm').dataset.backlogId=task.id;});}if(!$('goalsDialog').open)$('goalsDialog').showModal();}
$('goalForm').onsubmit=e=>{e.preventDefault();const name=$('goalName').value.trim();if(!name)return;if(state.goals.length>=3){toast('Keep it manageable: three active goals for now.');return;}if(state.goals.some(g=>g.name.toLowerCase()===name.toLowerCase())){toast('That goal already exists.');return;}const g={id:uid(),name,createdAt:Date.now()};state.goals.push(g);state.selectedGoal=g.id;$('goalForm').reset();save();render();openGoals();toast('Goal added.');};
$('goalFilter').onchange=e=>{state.selectedGoal=e.target.value;save();renderStats();};
function openIndependent(){if(state.active){toast('Finish your current session first.');return;}$('independentTitle').value='';$('independentGoal').innerHTML=options(state.selectedGoal);$('independentDialog').showModal();}
$('independentForm').onsubmit=e=>{e.preventDefault();const mins=Number($('independentMinutes').value),title=$('independentTitle').value.trim();if(!title||mins<1||mins>240)return;prepared={taskId:null,goalId:$('independentGoal').value,title,remaining:mins*60};detached=true;$('independentDialog').close();startTimer();};
$('markComplete').onclick=()=>logSession(true);$('saveProgress').onclick=()=>logSession(false);$('extendSession').onclick=()=>{const s=state.active;if(!s)return;const now=Date.now();s.remaining=300;s.total+=300;s.runningSince=now;s.endAt=now+300000;s.status='running';save();$('finishDialog').close();renderFocus();};
$('finishDialog').addEventListener('cancel',e=>{e.preventDefault();$('finishDialog').close();});
function moveDay(delta){detailTaskId=null;pendingScroll=true;selectedDate=addDays(selectedDate,view==='week'?delta*7:delta);render();}
$('prevDay').onclick=()=>moveDay(-1);$('nextDay').onclick=()=>moveDay(1);$('todayButton').onclick=$('todayNav').onclick=()=>{selectedDate=dayKey();detailTaskId=null;pendingScroll=true;render();};document.querySelectorAll('#viewToggle [data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));$('addTask').onclick=$('planningNav').onclick=()=>openTask();$('goalsNav').onclick=openGoals;$('settingsNav').onclick=()=>$('settingsDialog').showModal();$('helpNav').onclick=()=>$('helpDialog').showModal();document.querySelector('.wordmark').onclick=e=>{e.preventDefault();selectedDate=dayKey();detailTaskId=null;pendingScroll=true;render();};document.querySelectorAll('.close-dialog').forEach(b=>b.onclick=()=>b.closest('dialog').close());
function loadSample(){if(state.active){toast('Finish your focus session first.');return;}if(state.tasks.length||state.goals.length){toast('A sample day is available in an empty workspace. Export your data before resetting.');return;}const today=dayKey(),g1={id:uid(),name:'Build my design career'},g2={id:uid(),name:'Make time for myself'};state.goals=[g1,g2];state.selectedGoal=g1.id;state.demo=true;const samples=[['09:00','09:30','Set the day in motion','Pick three things that matter today','task',g1.id,true],['10:00','12:00','Job search','Find three roles and tailor one application','task',g1.id,false],['12:30','13:30','Lunch & a little fresh air','','commitment','',false],['14:00','15:00','Explore portfolio ideas','Sketch three directions for a case study','task',g1.id,false],['17:30','18:30','Workout · push day','Show up. Start with the warm-up.','task',g2.id,false]];state.tasks=samples.map(([start,end,title,step,kind,goalId,done])=>({id:uid(),date:today,start,end,title,step,kind,goalId,done,...(done?{completedAt:Date.now()}:{})}));state.tasks.forEach(t=>{const titles=t.title==='Job search'?['Find three roles','Tailor my resume','Send applications']:t.title==='Explore portfolio ideas'?['Collect references','Sketch three directions','Choose a direction']:t.step?[t.step]:[];t.substeps=titles.map(title=>({id:uid(),title,done:t.done}));});state.sessions=[{id:uid(),date:today,title:'Set the day in motion',goalId:g1.id,seconds:1500}];save();selectedDate=today;$('settingsDialog').close();render();toast("You're exploring a sample day.");}
$('sampleDay').onclick=loadSample;
function reset(){state=emptyState();detailTaskId=null;prepared=null;detached=false;selectedDate=dayKey();save();document.querySelectorAll('dialog[open]').forEach(d=>d.close());render();toast('A fresh start.');}
$('resetData').onclick=()=>{if(confirm('Delete all goals, tasks, and focus history in this browser? Download a backup first if you want to keep them.'))reset();};
$('exportData').onclick=()=>{const copy=structuredClone(state);if(copy.active){copy.active.elapsed+=segmentSeconds(copy.active);copy.active.remaining=remainingSeconds(copy.active);copy.active.runningSince=null;copy.active.status='paused';}const blob=new Blob([JSON.stringify(copy,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`ascend-backup-${dayKey()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Backup downloaded.');};
$('importData').onclick=()=>$('importFile').click();$('importFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>5000000)throw Error();const data=JSON.parse(await f.text());if(!validBackup(data))throw Error();if(!confirm('Replace this browser’s data with the backup?'))return;state={...emptyState(),...data};prepared=null;detached=false;save();render();$('settingsDialog').close();toast('Backup restored.');}catch{toast('This file is not a valid Ascend backup.');}finally{e.target.value='';}};
let audioContext=null,audioSource=null,audioGain=null,audioFilter=null,lfo=null,lfoGain=null,audioPlaying=false;
async function playSound(){try{if(!audioContext)audioContext=new(window.AudioContext||window.webkitAudioContext)();await audioContext.resume();if(audioSource){audioSource.stop();audioSource.disconnect();}if(lfo){lfo.stop();lfo.disconnect();lfo=null;}if(audioGain)audioGain.disconnect();if(audioFilter)audioFilter.disconnect();if(lfoGain)lfoGain.disconnect();const type=$('soundType').value,rate=audioContext.sampleRate,buffer=audioContext.createBuffer(1,rate*8,rate),data=buffer.getChannelData(0);let last=0;for(let i=0;i<data.length;i++){const white=Math.random()*2-1;if(type==='rain')data[i]=white*.35;else{last=(last+.02*white)/1.02;data[i]=last*3.5;}}audioSource=audioContext.createBufferSource();audioSource.buffer=buffer;audioSource.loop=true;audioFilter=audioContext.createBiquadFilter();audioFilter.type='lowpass';audioFilter.frequency.value=type==='rain'?2800:type==='ocean'?700:450;audioGain=audioContext.createGain();audioGain.gain.value=Number($('volume').value)/100*.6;audioSource.connect(audioFilter).connect(audioGain).connect(audioContext.destination);if(type==='ocean'){lfo=audioContext.createOscillator();lfo.frequency.value=.12;lfoGain=audioContext.createGain();lfoGain.gain.value=Number($('volume').value)/100*.25;lfo.connect(lfoGain).connect(audioGain.gain);lfo.start();}audioSource.start();audioPlaying=true;renderMusic();}catch{toast('Audio could not start. Try again in a supported browser.');}}
function renderMusic(){$('musicPlay').innerHTML=icon(audioPlaying?'pause':'play');$('musicPlay').setAttribute('aria-label',audioPlaying?'Pause ambient sound':'Play ambient sound');$('soundStatus').textContent=audioPlaying?'PLAYING':'OFF';$('albumArt').classList.toggle('playing',audioPlaying);skies.art?.setSpeed(audioPlaying?3.5:.6);}
$('musicPlay').onclick=()=>{if(audioPlaying){audioContext.suspend();audioPlaying=false;renderMusic();}else playSound();};$('soundType').onchange=()=>{if(audioPlaying)playSound();};$('volume').oninput=e=>{const v=Number(e.target.value)/100;if(audioGain)audioGain.gain.setTargetAtTime(v*.6,audioContext.currentTime,.1);if(lfoGain)lfoGain.gain.setTargetAtTime(v*.25,audioContext.currentTime,.1);};
let lastMinute='',lastTaskId='',lastDay=dayKey();function tick(){rotateCopy();const now=new Date(),minute=now.toISOString().slice(0,16);if(lastMinute!==minute){if(lastDay!==dayKey()){if(selectedDate===lastDay)selectedDate=dayKey();lastDay=dayKey();}lastMinute=minute;renderTimeline();renderStats();}if(state.active?.status==='running'){if(remainingSeconds(state.active)===0){endCheckIn();}else{const seconds=remainingSeconds(state.active);updateTimerVisual(seconds,state.active.total);$('timer').textContent=clock(seconds);}}else if(!state.active&&!prepared&&!detached){const current=currentTask(state.tasks)||nextTask(state.tasks);if(current?.id!==lastTaskId){lastTaskId=current?.id;renderFocus();}else if(current){$('timer').textContent=clock(initialSeconds(current));}}}
window.addEventListener('storage',e=>{if(e.key===KEY&&e.newValue){try{const incoming=JSON.parse(e.newValue);if(validBackup(incoming)){state={...emptyState(),...incoming};render();toast('Updated from another Ascend tab.');}}catch{}}});document.addEventListener('visibilitychange',()=>{if(!document.hidden){tick();renderFocus();}});
const quotes=["Make room for progress.","One small step is still a step forward.","Give this moment your attention.","Start where you are. Keep moving.","Progress grows with practice.","You don’t need to do it all today.","A little focus. A little closer.","Let the next step be enough."];
const headlines=['Make room for <em>progress.</em>','A little closer to <em>your goal.</em>','Small steps. Real <em>momentum.</em>','Give your goals a little <em>space.</em>'];
let copySlot=-1;
function rotateCopy(){const slot=Math.floor(Date.now()/180000);if(slot===copySlot)return;copySlot=slot;const quote=quotes[slot%quotes.length];$('quote').textContent=quote;$('immersiveQuote').textContent=quote;}
function updateTimerVisual(seconds,total){const ratio=Math.max(0,Math.min(1,seconds/Math.max(1,total)));$('focusBar').style.setProperty('--done',state.active?1-ratio:0);$('immersiveRing').style.setProperty('--remaining',ratio);$('immersiveTimer').textContent=clock(seconds);}
let focusReturn=null;
function enterFocus(origin){if(!state.active||state.active.status==='ended')return;focusReturn=document.activeElement;const screen=$('focusScreen');screen.hidden=false;skies.focus?.wake();document.querySelector('.app-shell').inert=true;document.body.classList.add('immersed');const x=origin?origin.left+origin.width/2:innerWidth/2,y=origin?origin.top+origin.height/2:innerHeight/2;const radius=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));if(!matchMedia('(prefers-reduced-motion: reduce)').matches)screen.animate([{clipPath:`circle(0px at ${x}px ${y}px)`},{clipPath:`circle(${radius}px at ${x}px ${y}px)`}],{duration:650,easing:'cubic-bezier(.22,.8,.2,1)'});$('immersivePause').focus({preventScroll:true});}
function leaveFocus(){if($('focusScreen').hidden)return;$('focusScreen').hidden=true;document.querySelector('.app-shell').inert=false;skies.app?.wake();skies.art?.wake();document.body.classList.remove('immersed');if(focusReturn?.isConnected)focusReturn.focus({preventScroll:true});else $('pauseTimer')?.focus({preventScroll:true});}
$('leaveFocus').onclick=leaveFocus;$('immersivePause').onclick=togglePause;$('immersiveFinish').onclick=endCheckIn;
$('focusScreen').addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();leaveFocus();}if(e.key==='Tab'){const buttons=[...$('focusScreen').querySelectorAll('button')].filter(b=>!b.closest('[hidden]'));const index=buttons.indexOf(document.activeElement);if((e.shiftKey&&index===0)||(!e.shiftKey&&index===buttons.length-1)){e.preventDefault();buttons[e.shiftKey?buttons.length-1:0].focus();}}});
// Focus view: what you're working on and the step you're on, with a way to
// tick it off without leaving.
function renderImmersive(){const s=state.active;if(!s)return;$('immersiveTitle').textContent=s.title;const task=s.taskId&&state.tasks.find(t=>t.id===s.taskId),steps=task?stepsFor(task):[],idx=steps.findIndex(x=>!x.done);$('immersiveStep').hidden=!steps.length;$('immersiveQuote').hidden=!!steps.length;if(!steps.length)return;$('immersiveDots').innerHTML=steps.map((x,i)=>`<i class="${x.done?'is-done':i===idx?'is-now':''}"></i>`).join('');if(idx<0){$('immersiveStepCount').textContent='All steps done';$('immersiveStepTitle').textContent='Nice work. Finish whenever you’re ready.';$('immersiveNext').hidden=true;}else{$('immersiveStepCount').textContent=`Step ${idx+1} of ${steps.length}`;$('immersiveStepTitle').textContent=steps[idx].title;$('immersiveNext').hidden=false;$('immersiveNext').textContent=idx===steps.length-1?'Done, that’s the last step':'Done, next step';}}
$('immersiveNext').onclick=()=>{const s=state.active,task=s?.taskId&&state.tasks.find(t=>t.id===s.taskId);if(!task)return;const steps=stepsFor(task),idx=steps.findIndex(x=>!x.done);if(idx<0)return;task.substeps=steps.map((x,i)=>i===idx?{...x,done:true}:x);task.step=task.substeps.find(x=>!x.done)?.title||'';s.step=task.step;save();renderImmersive();if(motionOK())$('immersiveStepTitle').animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:320,easing:ZOOM_EASE});renderFocus();if(detailTaskId===task.id)renderDetail();if(task.substeps.every(x=>x.done))$('immersiveFinish').focus({preventScroll:true});};

document.querySelectorAll('select').forEach(select=>enhanceSelect(select,select.id==='goalFilter'?{footers:[{label:'+ Plan a new goal',onClick:()=>planNewGoal()},{label:'Manage goals',onClick:openGoals}]}:{}));
const inApp=()=>$('focusScreen').hidden;skies.app=mountSky($('appSky'),{isActive:inApp,keepClear:[document.querySelector('.date-navigation'),$('askButton'),document.querySelector('.goal-control'),$('pageHeadline')]});skies.art=mountSky($('artSky'),{cellSize:6,speed:.6,isActive:inApp});skies.focus=mountSky($('focusSky'),{isActive:()=>!$('focusScreen').hidden});
$('pageHeadline').innerHTML=headlines[Math.floor(Math.random()*headlines.length)];rotateCopy();render();if(state.active?.status==='ended')showFinish();tick();setInterval(tick,1000);if(state.demo)toast("You're exploring a sample day.");if(storageError)toast('Saved data could not be read. Your previous storage has not been overwritten.');

let hintAfterSetup=false;
// Someone who has already left the landing page once (by making a plan or
// choosing Open app) goes straight to the dashboard on later visits.
const RETURNING='ascend.returning.v1';
const isReturning=()=>{try{return localStorage.getItem(RETURNING)==='1';}catch{return false;}};
const markReturning=()=>{try{localStorage.setItem(RETURNING,'1');}catch{}};
const setup=initOnboarding({getState:()=>state,commit:draft=>{
 if(state.goals.length>=3)throw Error('You already have three active goals.');
 if(state.goals.some(g=>g.name.toLowerCase()===draft.goal.toLowerCase()))throw Error('That goal already exists.');
 const id=uid(),goal={id,name:draft.goal,type:draft.type,deadline:draft.deadline,createdAt:Date.now(),commitment:{text:draft.letter,signature:draft.signatureMode==='draw'?draft.signature:[],name:draft.signatureMode==='type'?draft.typedSignature:'',date:dayKey()}};
 const next=structuredClone(state);next.goals.push(goal);next.selectedGoal=id;next.onboarded=true;next.preferences={days:draft.days,start:draft.start,end:draft.end,minutes:draft.minutes,horizon:draft.horizon,busy:draft.busy};
 next.tasks.push(...draft.scheduled.map(t=>({id:uid(),title:t.title,date:t.date,start:t.start,end:t.end,kind:'task',goalId:id,done:false,step:t.substeps?.[0]||'',substeps:(t.substeps||[]).map(title=>({id:uid(),title,done:false}))})));
 next.backlog=[...(next.backlog||[]),...draft.backlog.map(t=>({id:uid(),title:t.title,minutes:t.minutes,goalId:id,substeps:t.substeps||[]}))];
 try{localStorage.setItem(KEY,JSON.stringify(next));}catch{throw Error('Your browser couldn’t save the plan. Download a backup or free some storage, then try again.');}
 state=next;selectedDate=draft.scheduled[0]?.date||dayKey();pendingScroll=true;save();render();toast('A little closer already. Your plan is ready.');hintAfterSetup=true;
},onClose:()=>{markReturning();render();if(hintAfterSetup){hintAfterSetup=false;showHint(900);}}});
$('setupButton').onclick=()=>planNewGoal();
if((setup.shouldStart()&&!isReturning())||new URLSearchParams(location.search).get('setup')==='1'){const url=new URL(location.href);url.searchParams.delete('setup');history.replaceState(null,'',url);setup.open();}

function showLetter(id){const goal=state.goals.find(g=>g.id===id);if(!goal?.commitment)return;const c=goal.commitment;let dialog=$('letterDialog');if(!dialog){dialog=document.createElement('dialog');dialog.id='letterDialog';document.body.append(dialog);}dialog.innerHTML=`<div class="dialog-heading"><h2>A promise to yourself</h2><button class="icon-button" aria-label="Close letter">${icon('close')}</button></div><article class="ob-paper"><div class="ob-paper-top"><span>${esc(goal.name)}</span><time>${esc(c.date)}</time></div><p class="saved-letter"></p><div class="ob-sign-label">Signed,</div>${c.name?'<p class="saved-signature"></p>':c.signature?.length?'<canvas width="1000" height="220" aria-label="Your saved signature"></canvas>':'<p class="ob-note">A promise, with or without a signature.</p>'}</article>`;dialog.querySelector('.saved-letter').textContent=c.text;const signature=dialog.querySelector('.saved-signature');if(signature)signature.textContent=c.name;const canvas=dialog.querySelector('canvas');if(canvas){const ctx=canvas.getContext('2d');ctx.strokeStyle='#29416b';ctx.lineWidth=3;ctx.lineCap='round';for(const stroke of c.signature){ctx.beginPath();stroke.forEach(([x,y],i)=>i?ctx.lineTo(x*1000,y*220):ctx.moveTo(x*1000,y*220));ctx.stroke();}}dialog.querySelector('button').onclick=()=>dialog.close();dialog.showModal();}

// ⌘K: tell Ascend something changed. Gemini suggests edits, replan.mjs checks
// them and makes room, and nothing is saved until the preview is applied.
const isMac=/mac|iphone|ipad/i.test(navigator.userAgentData?.platform||navigator.platform||navigator.userAgent);
if(!isMac)document.querySelectorAll('.mod-key').forEach(k=>k.textContent='Ctrl');
let askAbort=null,askPlan=null,aiStatus=null,hintTimer;
const askState=value=>{if(value)$('askDialog').dataset.state=value;return $('askDialog').dataset.state;};
function askBlocked(){const ob=$('onboarding');return(ob&&!ob.hidden)||!$('focusScreen').hidden||[...document.querySelectorAll('dialog[open]')].some(d=>d.id!=='askDialog');}
async function aiAvailable(){if(aiStatus===null){try{aiStatus=!!(await(await fetch('/api/planning/status')).json()).available;}catch{aiStatus=false;}}return aiStatus;}
function sizeAsk(){const i=$('askInput');i.style.height='auto';i.style.height=Math.min(i.scrollHeight,148)+'px';}
function askReset(keepText){askAbort?.abort();askAbort=null;askPlan=null;askState('input');$('askBody').innerHTML='';$('askInput').disabled=false;if(!keepText)$('askInput').value='';sizeAsk();}
function openAsk(){if(askBlocked()||$('askDialog').open)return;hideHint();askReset();$('askDialog').showModal();sizeAsk();$('askInput').focus({preventScroll:true});aiAvailable().then(ok=>{if(!ok&&$('askDialog').open&&askState()==='input')askOffline();});}
// Close with a short fade instead of disappearing at once.
function closeAsk(instant){const d=$('askDialog');if(!d.open||d.classList.contains('is-closing'))return;if(instant||matchMedia('(prefers-reduced-motion: reduce)').matches){d.close();return;}d.classList.add('is-closing');setTimeout(()=>{d.classList.remove('is-closing');d.close();},200);}
$('askDialog').addEventListener('cancel',e=>{e.preventDefault();closeAsk();});
function askOffline(){askState('offline');$('askBody').innerHTML='<p class="ask-summary">AI isn’t connected right now, but you can still change things by hand.</p><div class="ask-actions"><button class="primary" id="askManual" type="button">Add a task</button></div>';$('askManual').onclick=()=>{closeAsk(true);openTask();};}
function askError(message){askState('error');$('askInput').disabled=false;$('askBody').innerHTML=`<p class="ask-error">${esc(message)}</p><div class="ask-actions"><button class="secondary" id="askRetry" type="button">Try again</button></div>`;$('askRetry').onclick=()=>$('askForm').requestSubmit();}
const askWhen=x=>`${niceDate(x.date,{weekday:'short',month:'short',day:'numeric'})}, ${fmtTime(x.start)}`;
const askSpan=x=>`${askWhen(x)}–${fmtTime(x.end)}`;
const askLabels={added:'Added',scheduled:'Scheduled',moved:'Moved',done:'Done',later:'For later',room:'Made room',skipped:'Left as is'};
function askRow(r){
 let detail='';
 if(r.type==='added'||r.type==='scheduled')detail=askSpan(r.to)+(r.kind==='commitment'?' · commitment':'');
 else if(r.type==='moved'||r.type==='room')detail=r.from.date===r.to.date?`${niceDate(r.to.date,{weekday:'short',month:'short',day:'numeric'})}, ${fmtTime(r.from.start)} → ${fmtTime(r.to.start)}`:`${askWhen(r.from)} → ${askWhen(r.to)}`;
 else if(r.type==='later')detail=[r.from?`Was ${askWhen(r.from)}`:'',r.why||'Saved in your goal’s later list'].filter(Boolean).join(' · ');
 else if(r.type==='done')detail='Marked complete';
 else detail=r.why||'';
 return`<li class="ask-row is-${r.type}"><span class="ask-tag">${askLabels[r.type]}</span><div><strong>${esc(r.title)}</strong><p>${esc(detail)}</p></div></li>`;
}
function askPreview(){
 const p=askPlan;askState('preview');$('askInput').disabled=false;
 $('askBody').innerHTML=`<p class="ask-summary">${esc(p.summary||(p.changed?'Here’s what I’d change.':'Nothing needs to change.'))}</p>${p.rows.length?`<ul class="ask-rows">${p.rows.map(askRow).join('')}</ul>`:''}<div class="ask-actions">${p.changed?'<button class="primary" id="askApply" type="button">Apply changes</button>':''}<button class="secondary" id="askEdit" type="button">${p.changed?'Edit request':'Try something else'}</button></div>`;
 $('askEdit').onclick=()=>{askReset(true);$('askInput').focus();$('askInput').select();};
 if(p.changed){$('askApply').onclick=askApply;$('askApply').focus();}
}
function askApply(){
 const p=askPlan;if(!p)return;
 if(state.active?.taskId&&!p.tasks.some(t=>t.id===state.active.taskId)){askError('Your focus session changed while this was open. Try again.');return;}
 const snapshot={tasks:structuredClone(state.tasks),backlog:structuredClone(state.backlog||[]),selectedDate};
 state.tasks=p.tasks;state.backlog=p.backlog;
 if(prepared?.taskId&&!state.tasks.some(t=>t.id===prepared.taskId&&!t.done))prepared=null;
 if(detailTaskId&&!state.tasks.some(t=>t.id===detailTaskId))detailTaskId=null;
 const first=p.rows.find(r=>r.to)?.to?.date;if(first)selectedDate=first;
 save();askPlan=null;closeAsk();render();
 const count=p.rows.filter(r=>r.type!=='skipped').length;
 toast(`Schedule updated · ${count} ${count===1?'change':'changes'}.`,{label:'Undo',onClick:()=>{state.tasks=snapshot.tasks;state.backlog=snapshot.backlog;selectedDate=snapshot.selectedDate;prepared=null;save();render();toast('Your schedule is back the way it was.');}});
}
$('askForm').onsubmit=async e=>{stopVoice();
 e.preventDefault();const text=$('askInput').value.trim();if(!text||askState()==='loading')return;
 if(!(await aiAvailable())){askOffline();return;}
 askAbort?.abort();const controller=askAbort=new AbortController();
 askState('loading');$('askInput').disabled=true;
 $('askBody').innerHTML='<div class="ask-loading"><span class="ask-dots"><i></i><i></i><i></i></span><p>Reorganising your week…</p></div>';
 try{
  const r=await fetch('/api/replan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(replanPayload(state,text)),signal:controller.signal});
  const data=await r.json().catch(()=>({}));
  if(controller.signal.aborted)return;
  if(!r.ok||!Array.isArray(data.changes))throw Error(data.error||'Couldn’t reorganise your schedule just now. Try again in a moment.');
  askPlan={...applyChanges(state,data.changes,{activeTaskId:state.active?.taskId||null,uid,stepsFor,markDone:t=>{setDone(t,true);t.substeps=stepsFor(t).map(s=>({...s,done:true}));t.step='';}}),summary:data.summary};
  askPreview();
 }catch(err){if(err.name==='AbortError'||controller.signal.aborted)return;askError(err.message||'Couldn’t reach Ascend. Check your connection and try again.');}
 finally{if(askAbort===controller)askAbort=null;}
};
$('askInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('askForm').requestSubmit();}});
$('askInput').addEventListener('input',()=>{sizeAsk();if(['preview','error'].includes(askState())){askPlan=null;askState('input');$('askBody').innerHTML='';}});
$('askChips').onclick=e=>{const b=e.target.closest('button');if(!b)return;$('askInput').value=b.textContent;sizeAsk();$('askInput').focus();};
$('askDialog').addEventListener('close',()=>{askAbort?.abort();askAbort=null;stopVoice();});
{const note=$('askNote'),said=note.textContent;let t;const mic=micButton($('askInput'),{className:'ask-mic',onError:msg=>{note.textContent=msg;note.classList.add('is-warn');clearTimeout(t);t=setTimeout(()=>{note.textContent=said;note.classList.remove('is-warn');},5000);}});if(mic)$('askSend').before(mic);}
$('askDialog').addEventListener('mousedown',e=>{if(e.target!==$('askDialog'))return;const r=$('askDialog').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeAsk();});
$('askButton').onclick=openAsk;
document.addEventListener('keydown',e=>{
 if(!(e.metaKey||e.ctrlKey)||e.altKey||e.shiftKey||e.key.toLowerCase()!=='k')return;
 if($('askDialog').open){e.preventDefault();closeAsk();return;}
 if(askBlocked())return;e.preventDefault();openAsk();
});
// A short, disappearing reminder that the shortcut exists.
function showHint(delay=1200){
 if(matchMedia('(hover: none)').matches)return;
 clearTimeout(hintTimer);
 hintTimer=setTimeout(()=>{if(askBlocked()||$('askDialog').open)return;const h=$('kbdHint');h.classList.remove('is-out');h.hidden=false;hintTimer=setTimeout(hideHint,6000);},delay);
}
function hideHint(){clearTimeout(hintTimer);const h=$('kbdHint');if(h.hidden)return;h.classList.add('is-out');hintTimer=setTimeout(()=>{h.hidden=true;h.classList.remove('is-out');},420);}
$('kbdHint').onclick=hideHint;
try{const seen=+localStorage.getItem('ascend.hint.v1')||0;if(seen<3&&(state.onboarded||state.tasks.length)&&!askBlocked()){localStorage.setItem('ascend.hint.v1',String(seen+1));showHint();}}catch{}

// Phone menu: the sidebar slides in from the hamburger.
function setMenu(open){
 document.body.classList.toggle('menu-open',open);$('menuScrim').hidden=!open;
 $('menuButton').setAttribute('aria-expanded',String(open));$('menuButton').setAttribute('aria-label',open?'Close menu':'Open menu');
 if(open)$('todayNav').focus({preventScroll:true});
}
$('menuButton').onclick=()=>setMenu(!document.body.classList.contains('menu-open'));
$('menuScrim').onclick=()=>setMenu(false);
$('appSidebar').addEventListener('click',e=>{if(e.target.closest('button,a'))setMenu(false);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('menu-open')){setMenu(false);$('menuButton').focus();}});
matchMedia('(max-width: 639px)').addEventListener('change',()=>setMenu(false));

// Profile picture: a placeholder until you make your own face.
const shuffleIcon='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h3.5c4 0 6.5 10 11 10H21m0 0-3-3m3 3-3 3M3 17h3.5c1.6 0 2.9-1.6 4-3.6m2.9-4.4c1.1-1.2 2.4-2 4.1-2H21m0 0-3-3m3 3-3 3"/></svg>';
function renderAvatar(){const b=$('avatarButton');if(!b)return;const p=cleanAvatar(state.profile);b.innerHTML=p?avatarSVG(p,{title:''}):placeholderSVG('');b.classList.toggle('is-empty',!p);b.setAttribute('aria-label',p?'Edit your profile picture':'Add a profile picture');$('avatarTip').textContent=p?'Profile picture':'Add a profile picture';}
$('avatarButton').onclick=()=>{if(document.body.classList.contains('menu-open'))setMenu(false);openAvatarMaker({current:cleanAvatar(state.profile),closeIcon:icon('close'),shuffleIcon,onSave:p=>{state.profile=p;save();renderAvatar();toast('Profile picture saved.');},onRemove:()=>{delete state.profile;save();renderAvatar();toast('Profile picture removed.');}});};
renderAvatar();
