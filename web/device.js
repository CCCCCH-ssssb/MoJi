'use strict';
const native=typeof window.Rixu!=='undefined';
const DEFAULT_TAGS=['工作','运动','学习','生活','项目','习惯'];
const tagDefaults=['#5288b5','#27846d','#8881c5','#e09a49','#ce7975','#78994d'];
function defaultTags(){return DEFAULT_TAGS.map((name,i)=>({name,color:tagDefaults[i]}))}
const defaultAlerts=()=>({month:true,quarter:true,year:true,time:'20:30'});
const localKey='rixu-android-preview';
const isQuarter=s=>/^\d{4}-Q[1-4]$/.test(s);
const quarterOf=m=>m.slice(0,4)+'-Q'+Math.ceil(Number(m.slice(5,7))/3);
const inPeriod=(date,k)=>isQuarter(k)?!isQuarter(date)&&date.length>=7&&quarterOf(date)===k:date.startsWith(k);
const prettyPeriod=k=>isQuarter(k)?k.slice(0,4)+'年 第'+k.at(-1)+'季度':k.length===4?k+'年':k.length===7?monthName(k):dateName(k);
const mainTag=()=>data.categories.find(t=>t.name==='生活')?.name||data.categories[0].name;
function upgrade(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('不是有效的磨磨唧记备份');
 const version=raw.schemaVersion??0;
 if(![0,1,2].includes(version))throw Error('数据版本较新，请升级磨磨唧记后再打开');
 const d=migrate(raw);
 if(!version){
  d.categories=defaultTags();
  for(const t of d.tasks){
   if(!d.categories.some(a=>a.name===t.tag))d.categories.push({name:t.tag,color:tagDefaults[d.categories.length%6]});
  }
  d.reviewAlerts=defaultAlerts();
  d.schemaVersion=1;
 }
 if(version<2){d.books??=[];d.pages??=[];d.health??=[];d.schemaVersion=2}
 d.sleep??=[];d.habits??=[];d.logs??=[];
 if(!valid(d))throw Error('备份内容不完整或格式不正确');
 return d
}
function configValid(d){
 const a=d.reviewAlerts,c=d.categories;
 return (d.promptTags===undefined||Array.isArray(d.promptTags)&&d.promptTags.every(t=>t&&typeof t.label==='string'&&t.label.trim()&&typeof t.example==='string'&&t.example.trim()&&t.example.length<=4500))&&d.schemaVersion===2&&a&&channelOK(a.channel)&&['month','quarter','year'].every(k=>typeof a[k]==='boolean')&&
  typeof a.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(a.time)&&Array.isArray(c)&&c.length>0&&
  c.every(t=>t&&typeof t.name==='string'&&t.name.trim()&&typeof t.color==='string'&&/^#[0-9a-fA-F]{6}$/.test(t.color))&&
  new Set(c.map(t=>t.name)).size===c.length
}
function readLocal(){
 return native?Rixu.read():localStorage.getItem(localKey)
}
function persist(next){
 for(const r of next.health)if(r.kind==='exercise')r.classified=sportType(r);
 const raw=JSON.stringify(next);
 if(native){if(!Rixu.write(raw)){
  if(syncWidgetChanges())throw Error('桌面数据已同步，请核对后重试');
  throw Error('写入失败，请检查可用空间，再导出备份')
 }}
 else localStorage.setItem(localKey,raw);
}
function reload(){
 try{
  const raw=readLocal();
  data=raw?upgrade(JSON.parse(raw)):blank();
  if(!raw||native&&Rixu.legacy())persist(data);

 }catch(e){
  signed=false;
  app.innerHTML='<section class="card empty"><h2>无法读取本地数据</h2><p>原文件已保留。请检查手机存储空间或使用新版磨磨唧记。</p>'+btn('retry','重新读取','','outline')+btn('rawBackup','导出原文件','','outline')+'</section>'
  return
 }
 signed=true;render();refreshSleep()
}
function sendFile(name,value){
 if(native){Rixu.saveAs(name,value);return}
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([value],{type:name.endsWith('csv')?'text/csv':'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
function mergeBackup(original,extra){
 const out=JSON.parse(JSON.stringify(original));
 if(extra.promptTags){
  if(!out.promptTags)out.promptTags=extra.promptTags.slice();
  else for(const t of extra.promptTags)if(!out.promptTags.some(v=>v.label===t.label))out.promptTags.push(t);
 }
 const keys=new Set(['tasks','expenses','goals','health','books','pages','habits','logs'].flatMap(k=>out[k].map(r=>r.id)));
 for(const k of ['tasks','expenses','goals','health','books','pages','habits','logs']){
  for(const row of extra[k]){
   if(extra.partSet==='CH2027-v1'&&k==='goals'&&/^ch27g\d\d_\d\d$/.test(row.id)&&out.goals.some(g=>g.id===row.id))continue;
   if(keys.has(row.id))throw Error('两个文件含相同编号，可能已经导入过。请勿重复合并。');
   keys.add(row.id);out[k].push(row)
  }
 }
 for(const row of extra.sleep)if(!out.sleep.some(s=>s.date===row.date))out.sleep.push(row);
 for(const c of extra.categories)if(!out.categories.some(v=>v.name===c.name))out.categories.push(c);
 out.typeColors={...extra.typeColors,...out.typeColors};
 out.types=[...new Set([...out.types,...extra.types])];
 for(const [k,v] of Object.entries(extra.notes))if(!out.notes[k]?.includes(v))out.notes[k]=[out.notes[k],v].filter(Boolean).join('\n\n');
 if(!valid(out))throw Error('合并校验失败，请检查重复内容');
 return out
}
function importBackup(raw){
 try{
  const next=upgrade(JSON.parse(raw.replace(/^\uFEFF/,'')));
  const part=next.partSet==='CH2027-v1';
  popup(part?'年度计划 · 第 '+Number(next.partIndex)+' 段':'导入记录',`<p>文件中有 ${next.pages.length} 篇笔记、${next.tasks.length} 条任务、${next.goals.length} 个目标、${next.health.length} 条健康、${next.expenses.length} 笔开销和 ${Object.keys(next.notes).length} 条手记。</p>`+
    select('导入方式','method',part?[['merge','合并 · 保留已有目标和进度']]:[['merge','合并 · 保留手机上的记录'],['replace','替换 · 恢复完整备份']],'merge')+
    '<p class="hint" id="restoreHint">导入年度计划请选择合并。保留本机分类配色、昵称和提醒设置，有重复编号时停止导入。</p>',
    f=>{
     const result=part||f.method==='merge'?mergeBackup(data,next):next;
     return change(d=>{for(const k of Object.keys(d))delete d[k];for(const k of Object.keys(blank()))d[k]=result[k]},'记录已导入',()=>{pick(today());page='board';filter='todo';focusSlot=null;folded.clear();laterOpen=false;currentBook=''})
    },'确认合并',btn('export','先备份','','textbtn'));
  const form=$('#editor');form.elements.method.onchange=()=>{
   const replace=form.elements.method.value==='replace';
   $('#restoreHint').textContent=replace?'替换会清空当前记录和提醒设置。请先备份，确认所选文件完整。':'合并会保留原记录和设置，遇到重复编号时停止。';
   form.querySelector('[type=submit]').textContent=replace?'确认替换':'确认合并'
  }
 }catch(e){toast('无法导入：'+e.message)}
}
function localSize(){
 const bytes=native?Rixu.size()+Number(Rixu.chatSize?.()||0):new Blob([JSON.stringify(data)]).size;
 return bytes>=1048576?(bytes/1048576).toFixed(2)+' MB':bytes>=1024?(bytes/1024).toFixed(1)+' KB':bytes+' B'
}
// 常用功能放在个人页，导入和导出集中在数据管理页，减少误触。
function profileGroup(title,rows){
 return `<section class="profileGroup"><h3>${title}</h3><div>${rows.map(([action,icon,label,detail=''])=>
  btn(action,`<span>${label}</span><small>${esc(detail)}</small>${ic('right',16)}`,icon,'profileRow')).join('')}</div></section>`
}
function settings(){
 const stats=[['任务',data.tasks.length],['习惯',data.habits.length],['笔记',data.pages.length],['目标',data.goals.length]];
 const config=getConfig(),provider=config.active;
 const reminder=native&&Rixu.alarmState?JSON.parse(Rixu.alarmState()):null;
 const hint=!reminder?'':!reminder.enabled?'响铃通知已关':!Rixu.exact()?'检查精确定时':reminder.restricted?'检查后台权限':'';
 fullPage('用户中心',`<section class="profileHero">
  <button type="button" data-act="editName" aria-label="编辑昵称"><span class="profileAvatar">${ic('user',25)}</span>
   <strong>${esc(data.name)}</strong>${ic('pen',16)}</button>
  <div class="profileStats">${stats.map(([label,count])=>`<span><b>${count}</b>${label}</span>`).join('')}</div></section>`+
  profileGroup('常用功能',[
   ['alerts','bell','系统提醒',hint],['aiConfig','spark','AI 设置',config[provider].ready?provider:'未配置'],
   ['mailConfig','mail','邮件设置'],['sleepSettings','clock','睡眠估算']])+
  profileGroup('数据与工具',[
   ['manageData','book','数据管理与备份',localSize()],['widgetHelp','calendar','桌面小组件'],
   ['preferences','settings','设置','权限与调试']])+
  '<small class="profileVersion">磨磨唧记 · 1.11.2</small>',null,null,null,'profilePage');
}
function editName(){
 popup('编辑昵称',field('昵称','name',data.name,'text','required maxlength="25"'),
  f=>change(d=>{d.name=validateTitle(f.name)},'昵称已保存',settings))
}
function manageData(){
 fullPage('数据管理与备份',`<div class="storage"><b>${native?'本机加密数据':'浏览器本地数据'} · ${localSize()}</b>
 <p class="hint">${data.habits.length} 个习惯 · ${data.pages.length} 篇笔记 · ${data.tasks.length} 条任务 · ${data.goals.length} 个目标 · ${data.health.length} 条健康 · ${data.expenses.length} 笔开销 · ${Object.keys(data.notes).length} 条手记</p></div>
 <div class="backup">${btn('export','导出完整备份','','outline')}${btn('import','导入 JSON','','outline')}</div>
 ${btn('pastePlan','粘贴 JSON','book','outline')}
 ${btn('reports','导出 CSV 分析表','chart','outline')}
 <p class="hint">本机记录与 API 密钥分开加密。导出的 JSON 和 CSV 是明文，不含密钥和 AI 会话，请私密保存。加密笔记仅在原安装可解密，CSV 不导出私密内容。换机、清数据或卸载前，请先取消笔记加密，再导出完整备份。</p>
 <input hidden id="restore" type="file" accept=".json,application/json">`,null,null,null,'dataPage');
 $('#restore').onchange=async e=>{const file=e.target.files[0];if(file)importBackup(await file.text())}
}
function csvString(rows){
 const cell=v=>{
  let s=String(v??'');
  if(/^[\s]*[=+\-@]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"'
 };
 return '\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n')
}
function exportTable(k){
 let rows;
 if(k==='tasks'){
  rows=[['任务ID','所属任务ID','标题','分类','安排日期','开始时间','时长分钟','截止时间','状态','完成时间','目标','重复组','备注','失败时间','失败原因','标签']];
  for(const {task:t,parent} of taskTree(data.tasks)){
   rows.push([t.id,parent?.id||'',t.title,t.tag,t.date,t.time,t.duration||'',t.due,t.failedAt?'失败':t.done?'已完成':'待办',t.finished,data.goals.find(g=>g.id===t.goal)?.title,t.series,t.memo,t.failedAt,t.reason,t.labels.join(' ')])
  }
 }else if(k==='expenses')rows=[['时间','分类','金额（元）','备注'],...data.expenses.map(e=>[e.at,e.type,(e.cents/100).toFixed(2),e.memo])];
 else if(k==='pages')rows=[['记事本','标题','正文','更新时间'],...data.pages.filter(p=>!p.locked).map(p=>[bookBy(p.book).name,p.title,p.body,p.updated])];
 else if(k==='sleep')rows=[['起床日','开始','结束','分钟','来源'],...data.sleep.map(s=>[s.date,s.start,s.end,s.minutes,s.auto?'估算':'手动'])];
 else if(k==='health')rows=[['时间','类型','内容','千卡','时长分钟','估算','备注'],...data.health.map(h=>[h.at,h.kind==='food'?'饮食':'运动',h.title,h.kcal,h.minutes||'',h.estimated?'是':'否',h.memo])];
 else if(k==='habits')rows=[['习惯','周期','目标','日期','实际值','单位','打卡内容'],...data.habits.flatMap(h=>habitRows(h).map(r=>[h.title,cycles[h.cycle],timeBased(h)?fmtValue(h,h.target):h.target,r.date,timeBased(h)?fmtValue(h,r.value):r.value,h.unit,r.memo||'']))];
 else if(k==='goals')rows=[['周期','目标','类型','当前值','目标值','进度百分比','单位','说明'],...data.goals.map(g=>[g.period,g.title,g.mode,...progress(g),['number','sum'].includes(g.mode)?g.unit:'项',g.memo])];
 else rows=[['周期','内容'],...Object.entries(data.notes).sort()];
 sendFile('rixu-'+k+'-'+today()+'.csv',csvString(rows))
}
function reports(){
 popup('选择分析表','<p class="hint">UTF-8 CSV · 时间采用北京时间</p>'+[['tasks','任务与子任务'],['expenses','开销明细'],['health','饮食与运动'],['sleep','睡眠'],['habits','习惯记录'],['pages','普通笔记'],['goals','目标进度'],['notes','小记与复盘']].map(([k,l])=>btn('csv',l,'','outline',k)).join(''))
}

function tagLine(item,index){
 const used=item&&[...taskTree(data.tasks)].filter(({task})=>task.tag===item.name).length;
 return `<div class="tagline" data-index="${index}">
 <input type="color" aria-label="分类颜色" value="${item?.color||tagDefaults[modal.querySelectorAll('.tagline').length%6]}">
 <input type="text" placeholder="分类名称" aria-label="分类名称" maxlength="24" value="${esc(item?.name||'')}" required>
 ${used?'<small>'+used+' 项</small>':ib('dropTag','close','移除分类',String(index))}</div>`
}
function tagManager(){
 popup('管理任务分类','<p class="hint">点色块换色。改名会更新历史任务和复盘，已使用的分类不能直接删除。</p><div id="taglines">'+data.categories.map(tagLine).join('')+'</div>'+btn('newTag','新增分类','plus','textbtn'),()=>{
  const names=new Map(),categories=[];
  for(const row of modal.querySelectorAll('.tagline')){
   const [c,input]=row.querySelectorAll('input'),name=validateTitle(input.value),old=data.categories[+row.dataset.index];
   if(old)names.set(old.name,name);
   categories.push({name,color:c.value})
  }
  if(!categories.length||new Set(categories.map(c=>c.name)).size!==categories.length)throw Error('请保留至少一种分类，名称不能重复');
  return change(d=>{d.categories=categories;for(const {task} of taskTree(d.tasks))task.tag=names.get(task.tag)},'任务分类已更新')
 });
 $('#taglines').onclick=e=>{const del=e.target.closest('[data-act=dropTag]');if(del){e.stopPropagation();del.closest('.tagline').remove()}}
}
function alerts(){
 const a=data.reviewAlerts;
 popup('系统提醒',`<div id="permission"></div>
 ${field('响铃时长（秒）','seconds',a.seconds||30,'number','required min="5" max="180" step="1"')}<small>使用系统闹钟音量。超时自动延后 5 分钟，与手动延后共用次数。次数用完或点「关闭」即结束，测试铃声不会自动延后。</small>
 <label class="switch"><span>后台音量变化时顺延<small>响铃时调整音量可停铃并延后 5 分钟，次数用完即关闭。音量已到边界时请用通知。</small></span><input type="checkbox" name="volumeKey" ${a.volumeKey!==false?'checked':''}></label>
 <label class="switch"><span>息屏时顺延<small>包括自动息屏，无法区分电源键。已锁屏时请用音量键或通知。</small></span><input type="checkbox" name="screenOff" ${a.screenOff?'checked':''}></label>
 <h2>复盘提醒</h2>${channelSelect(a.channel)}
 ${[['month','每月最后一天'],['quarter','每季度最后一天'],['year','每年 12 月 31 日']].map(([v,l],i)=>`<label class="switch"><span>${['月度','季度','年度'][i]}复盘<small>${l}</small></span><input type="checkbox" name="${v}" ${a[v]?'checked':''}></label>`).join('')}
 ${field('提醒时间（北京时间）','time',a.time,'time','required')}
 <p class="hint">已经写过的周期不再提醒。单条任务可在编辑时按开始或截止时间单独设置提醒。</p>`,f=>change(d=>{if(f.month||f.quarter||f.year)checkChannel(f.channel);d.reviewAlerts={volumeKey:!!f.volumeKey,screenOff:!!f.screenOff,seconds:+f.seconds,channel:f.channel,month:!!f.month,quarter:!!f.quarter,year:!!f.year,time:f.time}},'复盘提醒已保存'));
 updatePermission()
}
function updatePermission(){
 window.refreshReminderPrompt?.();
 if($('#guideBox'))drawGuide();
 const el=$('#permission');if(!el)return;
 if(!native){el.innerHTML='<p class="hint">系统通知仅在安卓安装版生效。</p>';return}
 const on=Rixu.enabled(),exact=Rixu.exact(),s=Rixu.alarmState?JSON.parse(Rixu.alarmState()):{enabled:on};
 const wall=n=>new Date(n+28800000).toISOString().slice(5,16).replace('T',' ');
 const testing=s.trial>Date.now(),expanded=el.querySelector('details')?.open;
 el.innerHTML=`<div class="storage alarmHelp"><div class="between"><b>${!on||!s.enabled?'通知未全部开启':!exact?'普通定时可能延迟':'通知与精确定时已开启'}</b></div>
 ${s.volume===0?'<p class="hint">当前闹钟音量为零</p>':''}
 ${s.error?'<p class="hint">定时登记异常，请检查系统设置</p>':s.next?'<p class="hint">下次响铃 '+wall(s.next)+' · '+esc(s.mode)+'</p>':''}
 <details ${expanded?'open':''}><summary>提醒诊断与测试</summary>
 ${s.last?'<p class="hint">'+(s.due?'原定 '+wall(s.due)+'<br>':'')+'触发 '+wall(s.last)+(s.backup?' · 备用唤醒':s.fired?' · 定时唤醒':' · 刷新补发')+'</p>':''}
 ${s.audioAt?'<p class="hint">最近响铃 '+wall(s.audioAt)+' · '+esc(s.audio)+'</p>':''}
 <div class="between">${on?btn('test','测试消息','','textbtn'):''}${s.enabled?btn('ringTest','测试铃声','','textbtn')+btn('trial',testing?'取消测试':'1 分钟后响铃','','textbtn',testing?'off':'on'):''}</div>
 <div class="between"><small>${s.restricted?'后台运行受限':'锁屏或划掉后没响？'}</small>${btn('appPower','后台设置','','textbtn')}</div>
 <small>允许后台运行、自启动，并检查闹钟音量。精确响铃可能显示系统闹钟图标。</small>
 ${btn('alarmDiagnostics','查看提醒诊断记录','clock','textbtn')}</details></div>`
}
// 诊断只在本机展示，复制时只取原生层生成的脱敏事件。
function alarmDiagnostics(){
 if(!native||!Rixu.readReminderTrace)return toast('请在新版安卓应用中查看提醒诊断');
 const box=chatSheet('提醒诊断',`<label class="switch">本机调试记录<input type="checkbox" ${Rixu.reminderTraceEnabled()?'checked':''}></label>
  <p class="hint">默认在本机保留最近 80 个事件，时间为北京时间。不含任务内容，不随备份导出。关闭后停止新增。</p>
  <div class="chatActions"><button data-refresh class="outline">刷新</button><button data-copy class="outline">复制</button><button data-clear class="outline red">清除</button></div>
  <div class="reminderEvents"></div>`);
 const refresh=()=>{
  const text=Rixu.readReminderTrace();
  box.querySelector('.reminderEvents').textContent=text||'暂无记录';
  box.querySelector('[data-copy]').disabled=!text
 };
 box.querySelector('input').onchange=e=>Rixu.enableReminderTrace(e.target.checked);
 box.querySelector('[data-refresh]').onclick=refresh;
 box.querySelector('[data-clear]').onclick=()=>{Rixu.clearReminderTrace();refresh();box.querySelector('output').textContent='已清除'};
 box.querySelector('[data-copy]').onclick=()=>{Rixu.copyTrace(Rixu.readReminderTrace());box.querySelector('output').textContent='已复制'};
 refresh()
}
function handleBack(){
 const access=$('.permissionPrompt');if(access){access.close();return true}
 const conversation=$('#chatSheet');if(conversation?.open){conversation.close();return true}
 const picker=$('#choiceSheet');if(picker?.open){picker.close();return true}
 if($('#rangeSheet')?.open)return exitTrend();
 const sheet=$('#tagManager');if(sheet?.open){sheet.close();return true}
 if(modal.open){dismiss();return true}
 if($('.ordering')){render();return true}
 if(page==='notebook'&&openBook()){currentBook='';render();return true}
 if(page==='review'||page==='goal'){page='board';render();return true}
 if(page==='habits'){page='health';render();return true}
 if(page!=='board'){handlers.page('board');render();return true}
 return false
}
function openAlert(ref){
 if(!signed)return;
 syncWidgetChanges();
 const [kind,value]=ref.split(':');
 if(kind==='widget')return widgetRoute(value);
 if(modal.open){toast('先完成当前编辑，再打开提醒');return}
 if(kind==='alarms')return alerts();
 if(kind==='habit'){handlers.page('health');healthDay=today();render();const h=habitBy(value);if(h)habitDetail(value+':'+quickDayFor(h))}else if(kind==='task'){
  const t=taskBy(value);if(t){handlers.page('board');render();taskForm(t)}else toast('任务已移除')
 }else if(kind==='review'&&/^\d{4}(-Q[1-4]|-\d\d)?$/.test(value)){
  handlers.page('review');scope=isQuarter(value)?'quarter':value.length===4?'year':'month';
  panelMonth=scope==='year'?value+'-12':scope==='quarter'?value.slice(0,4)+'-'+pad(+value.at(-1)*3):value;render()
 }
}
let lastDay='';
// 打卡页可能整晚留在前台。按北京时间换日，不修改历史日期，也不打断编辑。
function refreshAtMidnight(){
 const next=Date.parse(offset(today(),1)+'T00:00:00+08:00');
 setTimeout(()=>{
  if(!document.hidden&&lastDay!==today()&&!saving)appResumed();
  refreshAtMidnight()
 },Math.max(1000,next-Date.now()+100))
}
function appResumed(){
 syncWidgetChanges();
 if(signed)refreshSleep();
 updatePermission();
 if(!signed||modal.open||$('.ordering')||document.activeElement?.matches('input,textarea'))return;
 if(page==='health'&&healthDay===lastDay)healthDay=today();
 if(page==='board'&&selected===lastDay&&lastDay!==today())pick(today());
 lastDay=today();render()
}
function reminderNote(){
 return !native?'系统提醒只在安卓安装版生效。':Rixu.enabled()?'手机系统通知 · 北京时间':'尚未开启通知，保存后请到「设置 → 权限」开启。'
}
function installDeviceActions(){
 Object.assign(handlers,{
  pastePlan:()=>popup('粘贴 JSON','<textarea id="pastePlan" name="json" aria-label="粘贴 JSON" required placeholder="每次粘贴一段完整的 JSON" spellcheck="false" autofocus style="min-height:36vh"></textarea>',f=>importBackup(f.json.trim()),'预览导入'),
  editName,manageData,alarmDiagnostics,traceSettings:()=>traceSettings(),
  preferences:()=>fullPage('设置',profileGroup('系统与权限',[
   ['guide','settings','权限'],['alerts','bell','系统提醒'],['widgetHelp','calendar','桌面小组件'],['sleepSettings','clock','睡眠估算']])+
   profileGroup('本机诊断',[['traceSettings','spark','Agent 调试'],['alarmDiagnostics','clock','提醒诊断']]),null,null,null,'preferencesPage'),
  widgetHelp:()=>popup('桌面小组件','<p>长按桌面空白处 → 小组件 → 磨磨唧记。添加后点卡片右上角调整外观或选择内容。</p><p class="hint">轻点任务左侧完成，打卡可直接勾选或累加。倒计时关联任务的截止或开始时间。</p>'),
  mailConfig,mailTest:()=>Rixu.mailTest(),ringTest:()=>Rixu.ringTest(),retry:reload,rawBackup:()=>{const raw=readLocal();if(!raw||raw==='!read_error')throw Error('文件无法读取');sendFile('rixu-original.json',raw)},
  export:()=>sendFile('rixu-backup-'+today()+'.json',JSON.stringify(data)),
  import:()=>native?Rixu.chooseBackup():$('#restore').click(),
  csv:exportTable,reports,tags:tagManager,alerts,
  newTag:()=>{const box=$('#taglines');box.insertAdjacentHTML('beforeend',tagLine(null,-1));box.lastElementChild.querySelector('input[type=text]').focus()},
  trial:v=>{Rixu.trial(v==='on');updatePermission();toast(v==='on'?'已安排，请返回桌面或锁屏测试':'测试已取消')},
  appPower:()=>Rixu.appSettings(),permission:()=>Rixu.permission(),exact:()=>Rixu.exactSettings(),test:()=>Rixu.test()
 });
 lastDay=today();refreshAtMidnight()
}

const channelOK=v=>v===undefined||['message','ring','email'].includes(v);
function channelSelect(value){
 return select('通知方式','channel',[['message','屏幕消息'],['ring','手机铃声'],['email','电子邮件']],value||'message')
}
function channelHint(k){
 return k==='email'?'通过 Resend 发送标题和提醒时间，须先在用户中心配置。':k==='ring'?'使用系统闹钟音量，受音量、勿扰与通知设置影响。':reminderNote()
}
function checkChannel(k){
 if(!channelOK(k))throw Error('请选择通知方式');
 if(k==='email'&&(!native||!JSON.parse(Rixu.mailSettings()).ready))throw Error('请到用户中心配置邮件设置')
}
function mailConfig(){
 if(!native)throw Error('请在安卓安装版设置邮件');
 const cfg=JSON.parse(Rixu.mailSettings());
 popup('邮件设置',field('收件地址','to',cfg.to,'email','autocomplete="off"')+
 field('发件地址','from',cfg.from||'onboarding@resend.dev','email')+
 field('Resend API Key','secret','','password','autocomplete="off" placeholder="'+(cfg.ready?'已保存 · 留空沿用':'re_…')+'"')+
 '<p class="hint">测试发件地址仅限发往自己的 Resend 注册邮箱；其他收件人需使用已验证域名。选用邮件时，地址、提醒标题和时间将发至 Resend。离线可能延迟。</p>'+
 (cfg.ready?'<label class="switch">清除邮件配置<input type="checkbox" name="forget"></label>'+btn('mailTest','用已保存的配置发测试邮件','','outline'):'')+
 (cfg.status?'<small>上次提醒：'+esc(cfg.status)+'</small>':''),f=>{
 if(!Rixu.setMail(f.from.trim(),f.to.trim(),f.secret.trim(),!!f.forget))throw Error('请检查地址和 API Key');
 $('#editor').elements.secret.value='';modal.close();toast(f.forget?'邮件设置已清除':'邮件设置已保存')
 })
}


let guideQueue=null;
function permissionSteps(){
 const state=JSON.parse(Rixu.alarmState()),rest=restState();
 return [
  {id:'notify',label:'通知',text:'接收任务、习惯和复盘提醒',ok:Rixu.enabled()&&state.enabled,run:()=>Rixu.permission()},
  {id:'alarm',label:'闹钟与提醒',text:'锁屏时按时响铃',ok:Rixu.exact(),run:()=>Rixu.exactSettings()},
  ...(state.fullScreen===false?[{id:'fullScreen',label:'锁屏响铃页',text:'可选 · 锁屏时显示关闭和延后按钮',ok:false,manual:true,run:()=>Rixu.fullScreenSettings()}]:[]),
  ...(rest===-1?[]:[{id:'usage',label:'睡眠自动估算',text:'使用情况访问 · 读取息屏、解锁时间',ok:rest===2,run:()=>Rixu.restEnable(true)}]),
  {id:'power',label:'后台运行',text:state.restricted?'后台受限，请在系统中放行':'按需检查自启动与电池限制',ok:false,manual:!state.restricted,run:()=>Rixu.appSettings()}
 ]
}
function guide(){
 guideQueue=null;
 fullPage('权限','<div id="guideBox"></div><div id="permission"></div>');
 updatePermission();
 drawGuide()
}
function drawGuide(){
 const box=$('#guideBox');if(!box||!native)return;
 const optional=box.querySelector('#optSleep')?.checked??(restState()===1);
 const steps=permissionSteps(),pending=steps.some(s=>!s.ok&&!s.manual&&s.id!=='usage');
 box.innerHTML=`<p class="hint">系统会分别确认权限。返回后继续下一项，已开启的会跳过。</p>${steps.map(s=>`<div class="guideRow"><span>${s.label}<small>${s.text}</small></span>${s.ok?'<b>已开启</b>':s.id==='usage'?'<label><input id="optSleep" type="checkbox" '+(optional?'checked':'')+'>选用</label>':btn('guideOne',s.manual?'检查':'去开启','','textbtn',s.id)}</div>`).join('')}
 <div class="guideActions">${btn('close','稍后','','outline')}${btn('guideStart',pending||optional?'依次开启':'完成','','primary')}</div>`;
 const opt=box.querySelector('#optSleep');
 if(opt)opt.onchange=()=>{box.querySelector('[data-act=guideStart]').textContent=pending||opt.checked?'依次开启':'完成'}
}
function guideReturned(){
 if(!guideQueue||!modal.open||!$('#guideBox'))return;
 drawGuide();
 const steps=permissionSteps();
 while(guideQueue.length){
  const key=guideQueue.shift(),step=steps.find(s=>s.id===key);
  if(step&&!step.ok){step.run();return}
 }
 guideQueue=null;
 if(!steps.some(s=>!s.ok&&!s.manual&&(s.id!=='usage'||restState()===1))){
  dismiss();refreshSleep();render()
 }
}
function installGuide(){
 handlers.guide=guide;
 handlers.guideOne=k=>permissionSteps().find(s=>s.id===k)?.run();
 handlers.guideStart=()=>{
  const sleep=$('#optSleep')?.checked;
  guideQueue=permissionSteps().filter(s=>!s.ok&&!s.manual&&(s.id!=='usage'||sleep)).map(s=>s.id);
  if(!guideQueue.length){guideQueue=null;dismiss();refreshSleep();render();return}
  guideReturned()
 }
}
