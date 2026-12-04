import {dayKey,minuteOf,validateTask} from './core.mjs';
export const timeString=n=>`${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;
export function planningDates(start,days){return Array.from({length:days},(_,i)=>{const d=new Date(start+'T12:00:00');d.setDate(d.getDate()+i);return dayKey(d);});}
export function validateAvailability(a){if(!a.days?.length)return 'Pick at least one day that works for you.';if(!/^\d{2}:\d{2}$/.test(a.start)||!/^\d{2}:\d{2}$/.test(a.end)||minuteOf(a.start)>=minuteOf(a.end)||minuteOf(a.end)>1439)return 'Choose an end time later than your start time.';if(!Number.isFinite(+a.minutes)||a.minutes<10||a.minutes>240)return 'Choose between 10 and 240 minutes per day.';if(+a.minutes>minuteOf(a.end)-minuteOf(a.start))return 'Your daily focus time needs to fit inside your available hours.';return '';}
export function scheduleDraft(tasks,preferences,existing=[],now=new Date()){
 const error=validateAvailability(preferences);if(error)throw Error(error);
 const dates=planningDates(dayKey(now),preferences.horizon),scheduled=[],backlog=[];
 const used={};
 for(const task of tasks){let placed=false;const duration=+task.minutes;if(!Number.isInteger(duration)||duration<5||duration>240)throw Error('Task estimates must be between 5 and 240 minutes.');
 for(const date of dates){if(preferences.deadline&&date>preferences.deadline)break;if(!preferences.days.includes(new Date(date+'T12:00:00').getDay()))continue;
 let start=minuteOf(preferences.start);if(date===dayKey(now))start=Math.max(start,Math.ceil((now.getHours()*60+now.getMinutes()+1)/5)*5);
 const end=minuteOf(preferences.end),busy=[...existing.filter(t=>t.date===date),...scheduled.filter(t=>t.date===date)].map(t=>[minuteOf(t.start),minuteOf(t.end)+(scheduled.includes(t)?5:0)]);
 for(const block of preferences.busy||[])if(block.days.includes(new Date(date+'T12:00:00').getDay()))busy.push([minuteOf(block.start),minuteOf(block.end)]);
 if((used[date]||0)+duration>preferences.minutes)continue;
 while(start+duration<=end){const overlap=busy.find(([a,b])=>start<b&&start+duration>a);if(overlap){start=overlap[1];continue;}scheduled.push({...task,date,start:timeString(start),end:timeString(start+duration)});used[date]=(used[date]||0)+duration;placed=true;break;}
 if(placed)break;
 }if(!placed)backlog.push({...task});}
 return{scheduled,backlog};
}
export function validateDraft(rows,preferences,existing=[],now=new Date()){
 const dates=new Set(planningDates(dayKey(now),preferences.horizon)),accepted=[],used={};
 for(const row of rows){if(!row.title?.trim())return 'Give every task a name.';if(!dates.has(row.date))return 'Keep tasks inside your chosen planning window.';if(preferences.deadline&&row.date>preferences.deadline)return 'A task falls after your deadline.';const day=new Date(row.date+'T12:00:00').getDay();if(!preferences.days.includes(day))return 'A task falls on a day you haven’t made available.';const start=minuteOf(row.start),end=minuteOf(row.end);if(!Number.isFinite(start)||!Number.isFinite(end)||start<minuteOf(preferences.start)||end>minuteOf(preferences.end))return 'Keep tasks inside your available hours.';if(new Date(row.date+'T'+row.start)<=now)return 'A task starts in the past. Move it to a future slot.';if((preferences.busy||[]).some(b=>b.days.includes(day)&&start<minuteOf(b.end)&&end>minuteOf(b.start)))return 'A task overlaps a busy time.';const error=validateTask({...row,id:row.id||'draft-'+accepted.length},[...existing,...accepted]);if(error)return error;used[row.date]=(used[row.date]||0)+end-start;if(used[row.date]>preferences.minutes)return 'A day exceeds your chosen daily focus time.';accepted.push({...row,id:row.id||'draft-'+accepted.length});}
 return '';
}
