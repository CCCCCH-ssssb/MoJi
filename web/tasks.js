// Shared task model. Wall-clock dates and reminders use UTC+08:00.
const moneyTypes=['餐饮','交通','购物','居家','运动','娱乐','其他'];
let folded=new Set(), billType='', laterOpen=false;
const dateTime=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,16);
const toMin=s=>Number(s.slice(0,2))*60+Number(s.slice(3,5));
const hm=m=>pad(Math.floor(m/60)%24)+':'+pad(m%60);
const when=(d)=>d===today()?'今天':d===offset(today(),1)?'明天':d===offset(today(),-1)?'昨天':d.slice(0,4)===today().slice(0,4)?dateName(d):d;
const stamp=s=>s?when(s.slice(0,10))+' '+s.slice(11,16):'';
const taskBy=(k,d=data)=>findTask(d.tasks,k)?.task;
const eventTime=t=>t.time?(t.duration?t.time+'–'+(toMin(t.time)+t.duration>=1440?'次日':'')+hm(toMin(t.time)+t.duration):t.time):'';
const pending=t=>!t.done&&!t.failedAt;
const isLate=t=>pending(t)&&t.due&&t.due<dateTime();
const baseTask=()=>({failedAt:'',reason:'',duration:0,due:'',finished:'',subs:[],remind:'',lead:10,channel:'message'});
// 主任务始终留在根数组，子任务只在编辑、日程和导出时展开。
function findTask(items,key,parent=null){
 for(const task of items){
  if(task.id===key)return {task,parent,items};
  const found=findTask(task.subs,key,task);
  if(found)return found
 }
}
function* taskTree(items,parent=null){
 for(const task of items){
  yield {task,parent};
  yield* taskTree(task.subs,task)
 }
}
// 兼容旧版只保存名称、勾选状态和完成时间的子任务。
function normalizeTask(t,parent){
 const task={...baseTask(),time:'',memo:'',goal:'',series:'',labels:[],...t};
 if(parent){
  task.date??=parent.date;
  task.tag??=parent.tag
 }
 task.subs=task.subs.map(s=>normalizeTask(s,task));
 return task
}
function migrate(d){
 if(!d||typeof d!=='object'||!Array.isArray(d.tasks))return d;
 d.types??=[...moneyTypes];d.expenses??=[];
 d.typeColors??={};
 d.tasks=d.tasks.map(t=>normalizeTask(t));
 return d
}
function validTask(t,d,unique,date,moment){
 const completed=typeof t.done==='boolean'&&(t.finished===''||t.done&&moment(t.finished));
 const failed=t.failedAt===''&&t.reason===''||!t.done&&moment(t.failedAt)&&typeof t.reason==='string'&&t.reason.trim();
 const goal=!t.goal||d.goals.some(g=>g.id===t.goal&&!aggregates(g)&&inPeriod(t.date,g.period));
 return unique(t.id)&&[t.title,t.time,t.tag,t.memo,t.goal,t.series].every(v=>typeof v==='string')&&t.title.trim()&&
  completed&&failed&&goal&&(t.rank===undefined||Number.isSafeInteger(t.rank))&&date(t.date)&&(!t.time||/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time))&&
  channelOK(t.channel)&&d.categories.some(c=>c.name===t.tag)&&
  Array.isArray(t.labels)&&t.labels.every(x=>typeof x==='string'&&x.trim()&&x.length<=24)&&
  Number.isInteger(t.duration)&&t.duration>=0&&t.duration<=1440&&(!t.duration||t.time)&&
  (t.due===''||moment(t.due))&&['','start','due'].includes(t.remind)&&(!t.remind||(t.remind==='start'?t.time:t.due))&&
  [0,10,30,60,1440].includes(t.lead)&&Array.isArray(t.subs)&&
  t.subs.every(s=>validTask(s,d,unique,date,moment))
}
function extraValid(d,unique,date){
 const moment=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d$/.test(s)&&date(s.slice(0,10));
 if(!Array.isArray(d.types)||!d.types.length||new Set(d.types).size!==d.types.length||!d.types.every(x=>typeof x==='string'&&x.trim()&&x.length<=24))return false;
 if(!Array.isArray(d.expenses)||!d.expenses.every(e=>e&&unique(e.id)&&d.types.includes(e.type)&&moment(e.at)&&typeof e.memo==='string'&&Number.isSafeInteger(e.cents)&&e.cents>0&&e.cents<=1e11))return false;
 if(!d.typeColors||typeof d.typeColors!=='object'||Array.isArray(d.typeColors)||
    !Object.entries(d.typeColors).every(([type,c])=>d.types.includes(type)&&typeof c==='string'&&/^#[\da-f]{6}$/i.test(c)))return false;
 return d.tasks.every(t=>validTask(t,d,unique,date,moment))
}
function flip(item){
 item.done=!item.done;
 item.finished=item.done?dateTime():'';
}
function tick(t,action='toggle',arg=t.id){
 return `<button type="button" data-act="${action}" data-id="${arg}" class="tick" aria-label="${t.done?'撤销完成':'完成'}：${esc(t.title)}"><span>${t.done?ic('check',16):''}</span></button>`
}
// 仅展示用户安排的时间。完成、失败的记录时间仍可在编辑页查看。
function taskMeta(t,showDate,live){
 const goal=data.goals.find(g=>g.id===t.goal);
 const start=t.time?`${ic('clock',14)}<time>${showDate?when(t.date)+' ':''}${eventTime(t)}</time>`:'';
 const bell=live&&t.remind?ic('bell',14):'';
 const link=goal?`<span class="linkedMark" style="color:${colors[goal.c]}">${ic('target',13)}</span><span>${esc(goal.title)}</span>`:'';
 const meta=start+(t.time?bell:'')+link;
 const late=live&&isLate(t);
 const due=t.due?`<div class="detail ${late?'late':''}">${late?'已逾期 · ':'截止 '}${stamp(t.due)}${t.time?'':bell}</div>`:'';
 return (meta?`<div class="meta taskmeta">${meta}</div>`:'')+due
}
function taskRow(t,showDate=false,full=false,depth=0,active=true){
 const sub=t.subs,open=!folded.has(t.id)&&sub.length;
 const live=active&&pending(t);
 const category=depth?'':btn('editTask',esc(t.tag),'','tag',t.id).replace('class="tag"','class="tag" style="--tag:'+tagColor(t.tag)+'"');
 const labels=t.labels.map(x=>`<span>#${esc(x)}</span>`).join('');
 const childRows=full&&open?`<div class="sublist ${depth>=3?'deep':''}">${sub.map(s=>taskRow(s,s.date!==t.date,true,depth+1,live)).join('')}${btn('subAdd','添加子任务','plus','subadd',t.id)}</div>`:'';
 const count=live?stats(sub)[0]+'/'+sub.length:open?'收起':'展开';
 return `<div class="taskwrap ${depth?'nested':''}" data-task="${t.id}"><div class="task ${t.done?'isdone':''}">${t.failedAt?ib('editTask','close','失败：'+t.title,t.id,'failedIcon'):tick(t)}
 <button type="button" class="taskbody" data-act="editTask" data-id="${t.id}"><div class="line"><strong>${esc(t.title)}</strong>${t.series?ic('repeat',15):''}</div>${taskMeta(t,showDate,live)}
 ${labels?'<div class="taskLabels">'+labels+'</div>':''}
 ${t.failedAt?'<div class="detail late failure">'+esc(t.reason)+'</div>':''}</button>
 <div class="rowend">${category}
 ${full?(sub.length?btn('fold',count,open?'down':'right','subtoggle',t.id):ib('subAdd','branch','添加子任务：'+t.title,t.id)):''}</div></div>${childRows}</div>`
}
function nearestPending(sorted){
 const seen=new Set();
 return sorted.filter(t=>{
  if(!pending(t))return false;
  if(!t.series)return true;
  if(seen.has(t.series))return false;
  seen.add(t.series);return true
 })
}
function board(){
 const tasks=data.tasks.slice().sort(sortT),now=today();
 const all=filter==='today'?tasks.filter(t=>t.date===now||t.due.startsWith(now)):tasks;
 const todo=filter==='todo'?nearestPending(all):all.filter(pending),done=all.filter(t=>t.done).sort((a,b)=>b.finished.localeCompare(a.finished)),failed=all.filter(t=>t.failedAt).sort((a,b)=>b.failedAt.localeCompare(a.failedAt));
 const until=offset(now,6),later=filter==='todo'?todo.filter(t=>t.date>until&&!t.series&&(!t.due||t.due.slice(0,10)>until)):[];
 const groups=filter==='done'?[['已完成',done]]:filter==='failed'?[['失败',failed]]:filter==='late'?[['已逾期',todo.filter(isLate)]]:
  [['之前',todo.filter(t=>t.date<now)],['今天',todo.filter(t=>t.date===now)],['接下来',todo.filter(t=>t.date>now&&!later.includes(t))]];
 if(filter==='all'||filter==='today')groups.push(['已完成',done],['失败',failed]);
 if(laterOpen&&later.length)groups.push(['稍后',later]);
 const list=groups.map(([title,items])=>items.length?`<div class="listgroup"><h3>${title}<span>${items.length}</span></h3>${orderedTasks(items).map(t=>taskRow(t,t.date!==now,true)).join('')}</div>`:'').join('');
 const f=[['todo','待办'],['today','今天'],['late','逾期'],['all','全部'],['done','已完成'],['failed','失败']];
 return `<div class="heroWrap">${banner()}${ib('note','pen','每日小记',selected,'jot'+(data.notes[selected]?' noted':''))}</div>${monthlyStrip()}
 <section class="card taskboard"><div class="filters">${f.map(([k,l])=>btn('filter',l,'',filter===k?'on':'',k)).join('')}</div>
 ${list||(later.length?'':empty('这里还没有任务','box'))}${later.length?btn('later',(laterOpen?'收起':'稍后')+' · '+later.length+' 项',laterOpen?'left':'down','later'):''}</section>`
}
// 标签独立于原来的单选分类，支持空格、逗号和 # 分隔。
function parseLabels(text){
 const labels=[...new Set(text.split(/[\s,，#]+/).filter(Boolean))];
 if(labels.some(x=>x.length>24))throw Error('每个标签最多 24 个字');
 return labels
}
function subEditor(){
 return `<div class="subedit"><textarea rows="1" maxlength="120" placeholder="子任务名称" required></textarea>${ib('removeSub','close','移除子任务')}</div>`
}
function taskForm(t=null,link='',slot=null,parent=t?findTask(data.tasks,t.id)?.parent:null){
 const date=t?.date||slot?.date||parent?.date||(page==='board'?today():selected);
 const existing=(t?.subs||[]).map(s=>btn('editChild',esc(s.title),'branch','existingChild',s.id)).join('');
 const recurrence=t?(t.series?'<p class="hint">这是重复任务，仅编辑本次。删除时可以选择后续安排。</p>':''):
 select('重复','repeat',[['once','不重复'],['daily','每天'],['interval','每隔 X 天'],['weekday','每个工作日（周一至周五）'],['weekly','每周同一天'],['custom','指定星期'],['monthly','每月同一日（月末自动调整）']],'once')+
 '<div id="repeatbox" hidden><div id="intervalBox" hidden><label>间隔天数<input type="number" name="gap" value="1" min="0" max="365" step="1" inputmode="numeric" disabled></label><p class="hint" id="gapHint"></p></div><div id="days" hidden>'+[...zhDays].map((d,i)=>'<label class="daypick"><input type="checkbox" name="days" value="'+i+'"><span>'+d+'</span></label>').join('')+'</div>'+field('重复至（含当天，最多一年）','end',offset(date,27),'date')+'<p class="hint">每次都有独立的子任务、截止时间和提醒。跨出目标周期后不关联原目标。</p></div>';
 popup((t?'编辑':'添加')+(parent?'子任务':'任务'),
 (parent?'<p class="hint">隶属于 '+esc(parent.title)+' · 仅主任务参与统计</p>':'')+
 `<label>任务名称<textarea name="title" class="taskTitle" rows="2" required maxlength="120" placeholder="想做什么？" autofocus>${esc(t?.title)}</textarea></label>`+
 (t?select('任务状态','state',[['todo','待办'],['done','已完成'],['failed','失败']],t.failedAt?'failed':t.done?'done':'todo')+
 '<div id="failure">'+area('失败原因（必填）','reason',t.reason,'发生了什么？')+'</div>'+
 '<p class="hint" id="statusTime">'+(t.failedAt?'失败于 '+t.failedAt.replace('T',' '):t.finished?'完成于 '+t.finished.replace('T',' '):'')+'</p>':'')+
 '<div class="pair">'+field('日期','date',date,'date','required min="1900-01-01" max="2200-12-31"')+field('开始时间','time',t?.time||slot?.time||'','time')+'</div>'+
 '<div class="durationfields">'+field('时长（分钟）','duration',t?.duration||slot?.duration||'','number','placeholder="可选" min="0" max="1440" step="1" inputmode="numeric"') +
 '<div class="durationbar">'+[15,30,60,90,120].map(n=>btn('duration',n+' 分钟','','',n)).join('')+'</div></div>'+field('截止时间（可选）','due',t?.due,'datetime-local')+
 '<div class="subfields"><span class="label">子任务</span>'+existing+'<div id="subeditor"></div>'+btn('insertSub','添加子任务','plus','subadd')+'</div>'+
 recurrence+'<div class="pair">'+select('系统提醒','remind',[['','不提醒'],['start','按开始时间'],['due','按截止时间']],t?.remind||'')+select('提醒时间','lead',[['0','准时'],['10','提前 10 分钟'],['30','提前 30 分钟'],['60','提前 1 小时'],['1440','提前 1 天']],String(t?.lead??10))+'</div>'+channelSelect(t?.channel)+'<p class="hint" id="mailhint"></p>'+
 select('任务分类','tag',data.categories.map(c=>[c.name,c.name]),t?.tag||parent?.tag||mainTag())+
 field('标签','labels',t?.labels.join(' ')||'','text','placeholder="多个标签用空格分隔"')+
 select('关联目标','goal',taskGoalOptions(date),t?.goal||link)+'<p class="hint" id="goalhint"></p>'+area('备注','memo',t?.memo||'','可选'),async(f,fd)=>{
 const subs=t?.subs.slice()||[],duration=Number(f.duration||0),done=f.state==='done',failed=f.state==='failed';
 if(failed&&!f.reason.trim())throw Error('请填写失败原因');
 if(duration&&!f.time)throw Error('设置时长时，请选择开始时间');
 if((failed||done)&&((f.remind==='start'&&!f.time)||(f.remind==='due'&&!f.due)))f.remind='';
 if(f.remind)checkChannel(f.channel);
 if(f.remind==='start'&&!f.time||f.remind==='due'&&!f.due)throw Error('请先填写系统提醒对应的时间');
 const v={
  ...t,title:validateTitle(f.title),tag:validateTitle(f.tag),labels:parseLabels(f.labels),
  date:f.date,time:f.time,duration,due:f.due,goal:f.goal||'',memo:f.memo,subs,
  remind:f.remind,channel:f.channel,lead:+f.lead,done,
  finished:done?(t.done?t.finished:dateTime()):'',
  failedAt:failed?(t.failedAt||dateTime()):'',reason:failed?f.reason.trim():''
 };
 for(const input of modal.querySelectorAll('.subedit textarea')){
  subs.push(normalizeTask({id:id(),title:validateTitle(input.value),done:false},v))
 }
 const rows=[],series=f.repeat!=='once'&&!t?id():'',days=fd.getAll('days').map(Number);
 if(!series)rows.push({...v,id:t?.id||id(),series:t?.series||''});
 else{
  if(!f.end||f.end<f.date||f.end>offset(f.date,365))throw Error('请设置一年以内的结束日期');
  const g=data.goals.find(g=>g.id===f.goal);
  for(let d=f.date,i=0;d<=f.end;d=offset(d,1),i++){
   if((f.repeat==='interval'&&i%(Number(f.gap)+1)!==0)||(f.repeat==='weekly'&&weekday(d)!==weekday(f.date))||(f.repeat==='weekday'&&weekday(d)>4)||(f.repeat==='custom'&&!days.includes(weekday(d)))||(f.repeat==='monthly'&&+d.slice(-2)!==Math.min(+f.date.slice(-2),+monthEnd(mon(d)).slice(-2))))continue;
   const due=f.due?offset(f.due.slice(0,10),i)+f.due.slice(10):'';
   rows.push({...v,date:d,due,goal:g&&inPeriod(d,g.period)?g.id:'',id:id(),series,subs:subs.map(s=>({...s,date:d,id:id(),done:false,finished:''}))});
  }
  if(!rows.length)throw Error('所选范围内没有安排，请检查星期和日期');
 }
 await change(d=>{
  const items=parent?taskBy(parent.id,d).subs:d.tasks;
  if(t)items[items.findIndex(y=>y.id===t.id)]=rows[0];
  else items.push(...rows)
 },t?'任务已更新':rows.length+' 项任务已添加',()=>{
  if(parent){folded.delete(parent.id);return}
  if(page==='board'){
   focusSlot=rows[0];
   if(!t||t.failedAt&&!failed||t.done&&!done)filter='todo';
   if(filter!=='todo'){if(failed)filter='failed';else if(done)filter='done'}
   if(!t&&!series&&v.date>offset(today(),6))laterOpen=true;
  }else if(page==='day'){pick(rows[0].date);page='day';scrollToTime=rows[0].time}
 });
 if(f.channel==='ring'&&f.remind&&native&&!Rixu.exact())toast('已保存。请在用户中心 → 系统提醒允许精确定时');
 },t?'保存':'添加任务',t?btn('delTask','删除','','danger',t.id)+(page==='board'?btn('locate','看日历','','textbtn',t.id):''):'');
 const editor=$('#editor'),form=editor.elements;
 // 在父任务表单里也能直达子任务，避免切换时误丢修改。
 let dirty=false;
 editor.oninput=()=>{dirty=true};
 editor.querySelectorAll('.existingChild').forEach(button=>{
  button.onclick=e=>{
   e.stopPropagation();
   if(!dirty||confirm('放弃尚未保存的修改，打开子任务？'))taskForm(taskBy(button.dataset.id))
  }
 });
 if(t){
  form.state.onchange=()=>{
   const failed=form.state.value==='failed';
   $('#failure').hidden=!failed;form.reason.required=failed;
   $('#statusTime').hidden=form.state.value!==(t.failedAt?'failed':t.done?'done':'todo');
   form.remind.parentElement.parentElement.hidden=form.state.value!=='todo';form.remind.onchange?.();
   $('#mailhint').hidden=form.state.value!=='todo'
  };
  form.state.onchange()
 }
 const hint=()=>{$('#goalhint').textContent=taskGoalHint(form.goal.value,parent)};
 form.goal.onchange=hint;hint();
 form.channel.onchange=form.remind.onchange=()=>{
  form.lead.parentElement.hidden=!form.remind.value;
  form.channel.parentElement.hidden=!form.remind.value||form.state?.value&&form.state.value!=='todo';
  $('#mailhint').textContent=form.channel.parentElement.hidden?'':channelHint(form.channel.value)
 };form.remind.onchange();
 form.date.onchange=()=>{if(!form.date.value)return;const s=form.date.value,old=form.goal.value;form.goal.innerHTML=taskGoalOptions(s).map(([k,l])=>'<option value="'+k+'" '+(k===old?'selected':'')+'>'+esc(l)+'</option>').join('');if(!t)form.end.value=offset(s,27);hint()};
 if(!t){
  const preview=()=>{const g=Number(form.gap.value);$('#gapHint').textContent=!form.date.value||!form.gap.value||!form.gap.validity.valid?'请输入 0～365 的整数':(g===0?'每天':'每隔 '+g+' 天')+' · '+[0,1,2].map(i=>offset(form.date.value,i*(g+1))).filter(d=>!form.end.value||d<=form.end.value).map(dateName).join('、')};
  form.gap.oninput=preview;form.date.addEventListener('change',preview);form.end.onchange=preview;
  form.repeat.onchange=()=>{
   const interval=form.repeat.value==='interval';
   $('#intervalBox').hidden=form.gap.disabled=!interval;form.gap.required=interval;preview();$('#repeatbox').hidden=form.repeat.value==='once';$('#days').hidden=form.repeat.value!=='custom';form.end.required=form.repeat.value!=='once'};}
 $('#subeditor').onclick=e=>{const b=e.target.closest('[data-act=removeSub]');if(b){e.stopPropagation();b.closest('.subedit').remove()}};
}
function subAdd(k){
 taskForm(null,'',null,taskBy(k))
}
function deleteTask(key){
 const {task:t,parent}=findTask(data.tasks,key);
 const message='将删除「'+esc(t.title)+'」'+(t.subs.length||t.series?'及其所有下级任务':'')+'。';
 const range=t.series?select('删除范围','range',[['one','仅本次'],['future','本次及之后的同组任务（含已完成）']],'one'):'';
 popup(parent?'删除子任务':'删除任务','<p>'+message+'</p>'+range,f=>change(d=>{
  const {items}=findTask(d.tasks,key);
  for(let i=items.length-1;i>=0;i--){
   const x=items[i];
   if(x.id===key||f.range==='future'&&x.series===t.series&&x.date>=t.date)items.splice(i,1)
  }
 },'任务已删除'),'确认删除')
}
