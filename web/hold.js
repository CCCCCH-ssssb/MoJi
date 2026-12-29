'use strict';
paths.pin='M8 3H16L15 10L19 14V16H5V14L9 10ZM12 16V22';
paths.trash='M4 6H20M9 6V3H15V6M6 6L7 21H17L18 6M10 10V17M14 10V17';
function holdItem(target){
 const goal=target.closest('[data-goal]');if(goal)return ['goal',goal.dataset.goal];
 const el=target.closest('.taskwrap')?.querySelector('.taskbody')||target.closest('button[data-act]');
 if(!el)return null;
 const kind=({logEdit:'log',habitDetail:'habit',editTask:'task',editBill:'bill',healthEdit:'health',sleepEdit:'sleep',intoBook:'book',readPage:'paper',note:'journal'})[el.dataset.act];
 if(kind==='habit')return [kind,el.dataset.id.split(':')[0]];
 if(kind==='sleep')return data.sleep.some(s=>s.date===el.dataset.id)?['sleep',el.dataset.id]:null;
 if(!kind||!el.dataset.id||kind==='journal'&&!data.notes[el.dataset.id])return null;
 return [kind,el.dataset.id]
}
function showHold(kind,key){
 const names={log:'打卡',habit:'习惯',task:'任务',goal:'目标',bill:'开销',sleep:'睡眠',health:'健康记录',book:'记事本',paper:'笔记',journal:'手记'};
 const act=()=>{
  if(kind==='journal')return popup('删除手记','<p>确认删除 '+esc(prettyPeriod(key))+' 的手记？</p>',()=>change(d=>{delete d.notes[key]},'手记已删除'),'确认删除');
  if(kind==='book'&&inBook(key).length){modal.close();return toast('请先移动或删除本内笔记，再删除空本')}
  if(kind==='paper'&&data.pages.find(x=>x.id===key)?.locked&&!unlockedTitles)return;
  handlers[{log:'delLog',habit:'delHabit',task:'delTask',goal:'delGoal',bill:'delBill',sleep:'delSleep',health:'healthDelete',book:'deleteBook',paper:'deletePage'}[kind]](key)
 };
 const group=kind==='task'&&!modal.open&&orderGroup(key);
 const order=group&&orderRows(group).length>1?btn('orderTasks','拖动排序','order','outline',key):'';
 const root=kind==='task'&&data.tasks.find(t=>t.id===key);
 const pin=root&&pending(root)?btn('pinTask',root.pinned?'取消置顶':'置顶','pin','outline',key):'';
 const actions=kind==='task'?
  btn('taskGoal','关联目标','target','outline',key)+btn('taskLabels','编辑标签','tag','outline',key)+
  btn('subAdd','添加子任务','branch','outline',key)+order:
  kind==='habit'?btn('habitGoals','关联目标','target','outline',key):'';
 popup(names[kind]+'操作',pin+actions+btn('holdDelete','删除','trash','redAction')+btn('close','取消','','outline'));
 modal.classList.add('holdSheet');
 handlers.holdDelete=act
}
Object.assign(handlers,{
 pinTask:key=>change(d=>{
  const t=taskBy(key,d);
  t.pinned=!t.pinned;
  closedGroups.delete(filter+':置顶')
 },taskBy(key).pinned?'已取消置顶':'已置顶'),
 taskGoal:linkTaskGoal,habitGoals:linkHabitGoals,orderTasks:taskOrder,saveOrder,cancelOrder:()=>render(),
 taskLabels:key=>{
  const t=taskBy(key);
  popup('编辑标签',field('标签','labels',t.labels.join(' '),'text','autofocus placeholder="多个标签用空格分隔"'),f=>{
   const labels=parseLabels(f.labels);
   return change(d=>taskBy(key,d).labels=labels,'标签已更新')
  })
 }
});
function initHold(){
 let session=null,blockNext=false;
 const reset=()=>{if(session)clearTimeout(session.timer);session=null};
 document.addEventListener('pointerdown',e=>{
  reset();blockNext=false;
  if($('.ordering')||!e.isPrimary||e.button!==0||e.target.closest('input,textarea,select,[contenteditable]'))return;
  const item=holdItem(e.target);if(!item)return;
  session={x:e.clientX,y:e.clientY,timer:setTimeout(()=>{
   reset();blockNext=true;showHold(...item)
  },540)}
 },{passive:true});
 document.addEventListener('pointermove',e=>{if(session&&Math.hypot(e.clientX-session.x,e.clientY-session.y)>9)reset()},{passive:true});
 for(const k of ['pointerup','pointercancel','scroll'])document.addEventListener(k,reset,true);
 document.addEventListener('click',e=>{if(blockNext&&e.detail){e.preventDefault();e.stopImmediatePropagation();blockNext=false}},true);
 document.addEventListener('contextmenu',e=>{if(holdItem(e.target))e.preventDefault()})
}
