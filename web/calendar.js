// Split events at midnight before assigning overlap lanes.
let scrollToTime='', enlarged=false, focusSlot=null;
// 设置了时间的子任务单独出现在时间轴上，统计仍只读取根任务。
function* scheduledTasks(items){
 for(const task of items){
  if(task.time)yield task;
  if(pending(task))yield* scheduledTasks(task.subs)
 }
}
function eventsOn(day){
 const a=[],yesterday=offset(day,-1);
 for(const t of scheduledTasks(data.tasks)){
  const m=toMin(t.time),end=m+(t.duration||20);
  if(t.date===day)a.push({t,start:m,end:Math.min(1440,end)});
  else if(t.duration&&end>1440&&t.date===yesterday)a.push({t,start:0,end:end-1440});
 }
 return a.sort((a,b)=>a.start-b.start||b.end-a.end)
}
function layout(events){
 let group=[],ends=[];
 function flush(){for(const e of group)e.lanes=ends.length;group=[];ends=[]}
 for(const e of events){
  if(ends.every(end=>end<=e.start))flush();
  const free=ends.findIndex(end=>end<=e.start);
  e.lane=free<0?ends.length:free;
  ends[e.lane]=e.start+Math.max(20,e.end-e.start);group.push(e)
 }
 flush();return events
}
function chip(t,cls=''){
 return `<button title="${esc(t.title)}" class="calchip ${cls} ${t.failedAt?'failedEvent':t.done?'struck':''}" data-act="editTask" data-id="${t.id}" style="--accent:${tagColor(t.tag)}">${t.time?t.time+' ':''}${esc(t.title)}</button>`
}
function eventBlock(e){
 const {t,start,end,lane,lanes}=e;
 const pos=`top:${start}px;height:${Math.min(1440-start,Math.max(19,end-start-1))}px;left:${100*lane/lanes}%;width:${100/lanes}%;--accent:${tagColor(t.tag)}`;
 return `<button class="event ${t.failedAt?'failedEvent':t.done?'struck':''} ${!t.duration?'point':''}" data-act="editTask" data-id="${t.id}" title="${esc(t.title)} · ${eventTime(t)}" style="${pos}"><strong>${esc(t.title)}</strong>${end-start>=38?'<small>'+hm(start)+(t.duration?'–'+hm(end):'')+'</small>':''}</button>`
}
function weekView(){
 const days=Array.from({length:7},(_,i)=>offset(startWeek(selected),i));
 const cells=days.map((d,i)=>`<button data-act="selectDay" data-id="${d}" class="colhead ${d===selected?'sel':''} ${d===today()?'now':''}" aria-label="${d}"><span>周${zhDays[i]}</span><b>${+d.slice(-2)}</b></button>`).join('');
 const allday=days.map(d=>{const tasks=tasksAt(d).filter(t=>!t.time);return `<div class="allday">${tasks.slice(0,2).map(t=>chip(t)).join('')}${tasks.length>2?btn('agenda','+'+(tasks.length-2),'','moreday',d):tasks.length?'':btn('slot','＋','','emptyday',d)}</div>`}).join('');
 const hours=Array.from({length:24},(_,i)=>i);
 const line=days.map(d=>{
  const events=layout(eventsOn(d));
  return `<div class="lane ${d===selected?'sel':''}" data-date="${d}">${hours.map(h=>`<button data-act="slot" data-id="${d}T${pad(h)}:00" aria-label="${d} ${pad(h)}:00 添加日程" class="slot"></button>`).join('')}
  ${events.map(eventBlock).join('')}${d===today()?'<i class="nowline" style="top:'+toMin(dateTime().slice(11))+'px"></i>':''}</div>`
 }).join('');
 return `<div class="weekscroll ${enlarged?'zoomed':'compact'}"><div class="timegrid"><div class="gridhead"><div class="label"><span class="axisMonth">${+selected.slice(5,7)}月</span>${btn('zoom',enlarged?'整周':'放大','','zoom')}</div>${cells}<div class="label">全天</div>${allday}</div>
 <div class="weekbody"><div class="ruler">${hours.map(h=>'<span>'+pad(h)+':00</span>').join('')}</div>${line}</div></div></div>`
}
function monthView(){
 const first=startWeek(mon(selected)+'-01');
 const len=Math.round((dt(monthEnd(mon(selected)))-dt(first))/86400000)+1;
 return `<div class="bigmonth">${[...zhDays].map(day=>'<div class="dname">周'+day+'</div>').join('')}${Array.from({length:Math.ceil(len/7)*7},(_,i)=>{
  const d=offset(first,i),items=tasksAt(d).sort(sortT),extra=eventsOn(d).filter(e=>e.t.date!==d);
  return `<div class="monthday ${mon(d)!==mon(selected)?'outside':''} ${d===selected?'sel':''} ${d===today()?'now':''}"><button data-act="agenda" data-id="${d}" class="daynum"><b>${+d.slice(-2)}</b></button>
  ${[...extra.map(e=>e.t),...items].slice(0,2).map(t=>chip(t)).join('')}${items.length+extra.length>2?btn('agenda','+'+(items.length+extra.length-2),'','moreday',d):''}</div>`
 }).join('')}</div>`
}
function calendar(){
 const first=startWeek(selected),last=offset(first,6);
 const label=view==='week'?dateName(first)+' – '+dateName(last):monthName(mon(selected));
 return `<section class="card calendarcard"><div class="between calhead"><div class="group">${ib('step','left','上一周期','-1')}${btn('jump','<b>'+label+'</b>')}${ib('step','right','下一周期','1')}</div><div class="group">${btn('today','今天','','smallbtn')}<div class="seg">${btn('view','周','',view==='week'?'chosen':'','week')}${btn('view','月','',view==='month'?'chosen':'','month')}</div></div></div>
 ${view==='month'?monthView():weekView()}</section>
 <section class="card agenda"><div class="between"><h2>${dateName(selected)} · 周${zhDays[weekday(selected)]}</h2></div>${agendaItems(selected)}</section>`
}
function agendaItems(d){
 const list=[...eventsOn(d).filter(e=>e.t.date!==d).map(e=>e.t),...tasksAt(d).sort(sortT)];
 return list.map(t=>taskRow(t,t.date!==d,true,t.date!==d&&!data.tasks.includes(t)?1:0)).join('')||empty('这一天还没有安排','calendar')
}
function agenda(k){
 pick(k);render();popup(dateName(k)+' · 周'+zhDays[weekday(k)],btn('slot','添加日程','plus','textbtn',k)+agendaItems(k))
}
function positionWeek(prev){
 const w=$('.weekscroll');if(!w)return;
 const events=eventsOn(selected),start=scrollToTime?toMin(scrollToTime):events.length?events[0].start:540;
 w.scrollTop=scrollToTime||!prev?Math.max(0,start-60):prev[0];
 w.scrollLeft=prev&&!scrollToTime?prev[1]:Math.max(0,(weekday(selected)+.5)*((w.scrollWidth-44)/7)+44-w.clientWidth/2);
 scrollToTime='';
}
