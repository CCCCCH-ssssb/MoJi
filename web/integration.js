// All widget deep links are navigation only. Writes use private native receivers.
function syncWidgetChanges(){
 if(!signed||!native||!Rixu.widgetChanged?.())return false;
 const current=upgrade(JSON.parse(Rixu.read()));
 data=current;render();return true
}
function ringHome(){
 if(!signed)return;
 syncWidgetChanges();
 filter='todo';handlers.page('board');render();
 // Keep unsaved work beneath the native alarm dialog.
 if(modal.open&&!modal.dataset.dirty&&!$('#chatSheet')&&!modal.querySelector('textarea,input'))dismiss()
}
function widgetRoute(value){
 if(modal.open){toast('请先完成当前编辑');return}
 const [route,...tail]=value.split('_'),key=tail.join('_');
 const dest={expenses:'expense',expense:'expense',sleep:'health',habits:'health',habit:'health',hit:'health',note:'notebook',week:'day'};
 handlers.page(dest[route]||'board');
 if(route==='week'){if(/^\d{4}-\d\d-\d\d$/.test(key))pick(key);view='week'}
 if(route==='tasks')filter='todo';
 render();
 if(['task','expense','note'].includes(route))handlers.new();
 if(route==='ai')handlers.assistant();
 if(route==='sleep')handlers.sleepTrend();
 const h=habitBy(key);
 if(h&&route==='habit')habitDetail(key+':'+quickDayFor(h));
 if(h&&route==='hit'){
  const day=quickDayFor(h);
  if(h.source==='clock'||h.source==='check'&&(!h.withNote||data.logs.some(r=>r.habit===key&&r.date===day)))habitDetail(key+':'+day);
  else habitHit(key+':'+day)
 }
}

function reminderChanges(before,next){
 const channels=new Set();
 for(const key of ['tasks','habits']){
  const rows=doc=>key==='tasks'?[...taskTree(doc.tasks)].map(({task})=>task):doc[key];
  const old=new Map(rows(before).map(row=>[row.id,row]));
  for(const row of rows(next)){
   if(!row.remind||row.done||row.failedAt)continue;
   const prev=old.get(row.id);
   if(!prev||['remind','time','lead','due','channel','date','done','failedAt'].some(k=>prev[k]!==row[k]))
    channels.add(row.channel||'message')
  }
 }
 const r=next.reviewAlerts;
 if((r.month||r.quarter||r.year)&&JSON.stringify(r)!==JSON.stringify(before.reviewAlerts))channels.add(r.channel||'message');
 return channels
}
async function requestReminderAccess(before,next){
 const channels=reminderChanges(before,next);
 if(!channels.size)return;
 const steps=permissionSteps().filter(s=>!s.ok&&(
  s.id==='notify'&&(channels.has('ring')||channels.has('message')&&!Rixu.enabled())||
  s.id==='alarm'||s.id==='power'&&!s.manual||s.id==='fullScreen'&&channels.has('ring')));
 if(!steps.length)return;
 const box=document.createElement('dialog');
 box.className='permissionPrompt';
 box.innerHTML='<h2>开启提醒权限</h2><p class="hint">缺少权限时提醒可能延迟或无法显示。也可以先保存，稍后到设置 → 权限开启。</p>'+
  steps.map(s=>`<div class="guideRow"><span>${s.label}<small>${s.text}</small></span><button type="button" class="textbtn">去开启</button></div>`).join('')+
  '<button type="button" class="primary">继续保存</button>';
 document.body.append(box);
 const update=()=>{
  const current=permissionSteps();
  box.querySelectorAll('.textbtn').forEach((b,i)=>{
   const step=current.find(s=>s.id===steps[i].id);
   b.disabled=!step||step.ok;b.textContent=b.disabled?'已开启':'去开启';b.onclick=()=>step.run()
  })
 };
 box.querySelector('.primary').onclick=()=>box.close();
 window.refreshReminderPrompt=update;
 update();box.showModal();
 await new Promise(resolve=>box.onclose=resolve);
 window.refreshReminderPrompt=null;box.remove()
}
