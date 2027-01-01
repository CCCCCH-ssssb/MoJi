'use strict';
let agentSession=null;
// An outstanding request keeps a revision token, never the full local database.
const revisions=new WeakMap();
function dataRevision(){
 if(!revisions.has(data))revisions.set(data,Symbol());
 return revisions.get(data)
}
function discardAI(){
 if(agentSession?.turn)audit(agentSession,agentSession.busy?'离开页面 · 请求取消':'离开页面 · 未确认');
 agentSession?.sizer?.disconnect();
 chipObserver?.disconnect();
 if(agentSession?.busy&&native)Rixu.stopAI?.(agentSession.id);
 agentSession=null;
 const sheet=$('#chatSheet');if(sheet){sheet.close();sheet.remove()}
}
function getConfig(){
 return native?JSON.parse(Rixu.aiSettings()):{active:'DeepSeek',DeepSeek:{model:'deepseek-flash'},OpenAI:{model:'gpt-4.1-mini'}}
}
function configure(){
 const cfg=getConfig();
 const fields=select('服务商','provider',[['DeepSeek','DeepSeek'],['OpenAI','OpenAI']],cfg.active)+
 field('模型','model',cfg[cfg.active].model,'text','required maxlength="100" autocapitalize="off" spellcheck="false"')+
 field('API Key','secret','','password','maxlength="1024" autocomplete="new-password" spellcheck="false"')+
 '<p id="secretHint" class="hint"></p><p class="hint">发送时会附带所选照片，Agent 会带上本会话近期对话。读取本机记录需逐次允许。用量计入你自己的 API 账户。图片识别需要视觉模型。密钥只保存在本机，不随备份导出。</p>'+
 '<label class="switch" id="forgetBox">移除此服务的密钥<input type="checkbox" name="forget"></label>';
 const save=f=>{
  if(!native)throw Error('请在安卓安装版配置');
  if(!cfg[f.provider].ready&&!f.secret.trim())throw Error('请输入 API Key');
  if(!Rixu.setAI(f.provider,f.model.trim(),f.secret.trim(),!!f.forget))throw Error('无法保存，请检查模型名称、密钥和本机密钥库');
  form.elements.secret.value='';
  if(sheet){
   sheet.close();
   const s=agentSession,draft=$('#askText').value;
   const same=getConfig().active===s.provider;
   // 更换服务商时隔离原会话和附件。取消设置则完全保留当前页面。
   if(s.chat)showChat(same?s.chat:null,draft);
   else showAgent(draft,s.mode,s.end,undefined,false);
   if(same&&s.photo)displayPhoto(agentSession,s.photo)
  }else modal.close();
  toast(f.forget?'密钥已移除':'已切换至 '+f.provider)
 };
 const sheet=agentSession?chatSheet('AI 设置','<form>'+fields+'<button class="primary" type="submit">保存</button></form>'):null;
 if(!sheet)popup('AI 设置',fields,save);
 const form=sheet?sheet.querySelector('form'):$('#editor');
 if(sheet)form.onsubmit=e=>{
  e.preventDefault();
  try{save(Object.fromEntries(new FormData(form)))}catch(error){sheet.querySelector('output').textContent=error.message}
 };
 const f=form.elements;
 f.provider.onchange=()=>{
  const v=cfg[f.provider.value];f.model.value=v.model;f.secret.value='';f.forget.checked=false;
  $('#forgetBox').hidden=!v.ready;$('#secretHint').textContent=v.ready?'已加密保存。留空沿用当前密钥。':'请使用对应服务商的 API 密钥。'
 };f.provider.onchange()
}
const recordTypes={tasks:'任务',expenses:'开销',health:'健康与睡眠',goals:'目标',notes:'小记与复盘',pages:'普通笔记',habits:'习惯',books:'笔记本',categories:'分类',reviewAlerts:'复盘提醒'};
function expenseContext(rows){
 // Sum in integer cents. The provider sees only fixed-point CNY amounts.
 let sum=0,count=0;
 const groups=new Map();
 const expenses=rows.map(({cents,...row})=>{
  sum+=cents;count+=row.count??1;
  const type=row.type??row.group;
  groups.set(type,(groups.get(type)||0)+cents);
  return {...row,amount:(cents/100).toFixed(2)}
 });
 if(!Number.isSafeInteger(sum))throw Error('金额过大，请缩小日期范围');
 return {expenses,expenseTotals:{currency:'CNY',unit:'元',count,totalAmount:(sum/100).toFixed(2),
  byType:Array.from(groups,([type,value])=>({type,amount:(value/100).toFixed(2)}))}}
}
function contextFor(categories,from,to,taskName=''){
 if(Array.isArray(categories)&&!categories.length)return {payload:{},allowed:new Set()};
 const validDay=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&dateStr(dt(v))===v;
 if(!Array.isArray(categories)||!categories.every(k=>typeof k==='string'&&Object.hasOwn(recordTypes,k)))throw Error('不支持的记录类型');
 if(!validDay(from)||!validDay(to)||from>to)throw Error('请核对所选日期范围');
 const range=v=>v.slice(0,10)>=from&&v.slice(0,10)<=to;
 const payload={from,to},allowed=new Set();
 for(const k of categories){
  if(k==='habits'){
   payload.habits=data.habits.filter(h=>h.start<=to&&(!h.end||h.end>=from)).map(h=>{
    allowed.add(h.id);
    const records=habitRows(h).filter(r=>range(r.date)).map(r=>{
     if(isManual(h))allowed.add(r.id);
     return {id:isManual(h)?r.id:undefined,date:r.date,memo:r.memo,value:timeBased(h)?fmtValue(h,r.value):r.value}
    });
    return {...h,target:timeBased(h)?fmtValue(h,h.target):h.target,records}
   });
   continue
  }
  if(k==='health'){
   payload.sleep=data.sleep.filter(s=>range(s.date));
   for(const row of payload.sleep)allowed.add('sleep:'+row.date)
  }
  if(k==='pages'){
   payload.pages=data.pages.filter(p=>p.locked===false&&range(p.updated)).map(({id,title,body,updated,book})=>({id,title,body,updated,bookName:bookBy(book).name}));
   for(const p of payload.pages)allowed.add(p.id);
   continue
  }
  if(k==='books'){
   payload.books=data.books.map(({id,name,c})=>({id,name,c}));
   payload.books.forEach(b=>allowed.add(b.id));continue
  }
  if(k==='categories'){
   payload.categories={task:data.categories,expense:data.types.map(name=>({name,color:expenseColor(name)}))};
   allowed.add('config:categories');continue
  }
  if(k==='reviewAlerts'){
   payload.reviewAlerts=data.reviewAlerts;allowed.add('config:reviewAlerts');continue
  }
  if(k==='notes'){
   payload.notes=Object.fromEntries(Object.entries(data.notes).filter(([p])=>p.length===10?range(p):isQuarter(p)?quarterOf(from)<=p&&p<=quarterOf(to):from.slice(0,p.length)<=p&&p<=to.slice(0,p.length)));
   for(const period of Object.keys(payload.notes))allowed.add('note:'+period);
   continue
  }
  let rows=data[k].filter(x=>k==='goals'?periodBounds(x.period)[0]<=to&&periodBounds(x.period)[1]>=from:k==='tasks'?range(x.date)||x.due&&range(x.due):range(x.at));
  if(k==='tasks'){
   // 先取日期范围，再按名称筛选。保留组内不同标题，避免只拿到部分周期。
   if(taskName){
    const matches=rows.filter(t=>[...taskTree([t])].some(({task})=>task.title.includes(taskName)));
    const series=new Set(matches.map(t=>t.series).filter(Boolean));
    rows=rows.filter(t=>matches.includes(t)||series.has(t.series))
   }
   for(const {task} of taskTree(rows))allowed.add(task.id);
   payload.taskCategories=data.categories.map(c=>c.name)
  }else for(const r of rows)allowed.add(r.id);
  if(k==='expenses')payload.expenseCategories=data.types;
  payload[k]=rows.map(r=>k==='goals'?{...r,progress:progress(r)}:r)
 }
 // 全年每日重复时，同组相同字段只发一次，仍保留每次的编号和日期用于精确编辑。
 if(taskName&&payload.tasks&&JSON.stringify(payload).length>42000){
  const templates=new Map(),compact=[];
  for(const task of payload.tasks){
   if(!task.series){compact.push(task);continue}
   const {id,date,...fields}=task,key=JSON.stringify(fields);
   if(!templates.has(key)){
    const template={...fields,occurrences:[]};
    templates.set(key,template);compact.push(template)
   }
   templates.get(key).occurrences.push({id,date})
  }
  if(JSON.stringify(compact).length<JSON.stringify(payload.tasks).length)payload.tasks=compact
 }
 if(JSON.stringify(payload).length>42000){
  // Summaries intentionally contain no IDs: summary-only requests cannot edit existing rows.
  allowed.clear();
  const summary={from,to,summaryOnly:true};
  for(const key of ['expenses','tasks','health','goals']){
   if(!payload[key])continue;
   const groups=new Map();
   const rows=payload[key].flatMap(r=>r.occurrences?r.occurrences.map(x=>({...r,...x})):[r]);
   for(const row of rows){
    const bucket=JSON.stringify([(row.at||row.date||row.period).slice(0,7),row.type||row.tag||row.kind||'目标']);
    if(!groups.has(bucket))groups.set(bucket,{period:JSON.parse(bucket)[0],group:JSON.parse(bucket)[1],count:0});
    const r=groups.get(bucket);r.count++;
    if(key==='expenses')r.cents=(r.cents||0)+row.cents;
    if(key==='health'){r.kcal=(r.kcal||0)+row.kcal;r.minutes=(r.minutes||0)+row.minutes}
    if(key==='tasks'){r.completed=(r.completed||0)+Number(row.done);r.failed=(r.failed||0)+Number(!!row.failedAt)}
    if(key==='goals')r.completed=(r.completed||0)+Number(row.progress[2]===100)
   }
   summary[key]=Array.from(groups.values())
  }
  if(summary.expenses)Object.assign(summary,expenseContext(summary.expenses));
  if(payload.pages||payload.notes||payload.habits||payload.books||payload.categories||payload.reviewAlerts||payload.sleep?.length||JSON.stringify(summary).length>42000)throw Error('所选内容较多，请缩短日期范围或少选几类');
  return {payload:summary,allowed}
 }
 if(payload.expenses)Object.assign(payload,expenseContext(payload.expenses));
 return {payload,allowed}
}
function aiTools(cfg){
 const p=cfg.active,model=cfg[p].ready?cfg[p].model:p+' · 配置密钥';
 return `<div class="aiTools"><button type="button" class="providerKey" data-act="aiConfig">${ic('settings',16)}<span>${esc(model)}</span></button>
  <div class="chipTools"><button type="button" data-act="aiExamples" aria-expanded="false" class="textbtn">能力与示例${ic('down',15)}</button>${ib('managePrompts','settings','管理标签')}</div></div>`
}
function aiTabs(chat){
 const head=modal.querySelector('.dialoghead');
 head.querySelector('h2').textContent='AI 助手';
 head.querySelector('.headEnd').innerHTML=`<div class="seg">${btn('aiMode','快速','',chat?'':'chosen','quick')}${btn('aiMode','Agent','',chat?'chosen':'','chat')}</div>`
}
function showAgent(initial='',mode='',detailEnd='',days=healthRange,openPhoto=true){
 const cfg=getConfig(),provider=cfg.active,ready=cfg[provider].ready;
 const healthMode=['meal','sport','insight'].includes(mode);
 const end=healthMode?detailEnd||healthDay||today():today(),from=offset(end,1-(mode==='insight'?days:7));
 fullPage('磨磨唧记 AI',`${aiTools(cfg)}
 <div class="aiExamples" hidden></div>
 <div class="promptBox"><textarea id="askText" name="ask" maxlength="4500" placeholder="说说你想记录或了解什么…">${esc(initial)}</textarea><div id="photoBox"></div>
 <div class="between photoOnly">${btn('attach','照片','camera','textbtn')}</div></div>
 <details id="contextPanel" ${mode==='insight'?'open':''}><summary>附带记录 <span id="amountSent">默认不发送历史</span></summary>
 <div class="ctxChecks">${Object.entries(recordTypes).map(([k,n])=>`<label><input type="checkbox" name="ctx" value="${k}" ${mode==='insight'&&k==='health'?'checked':''}>${n}</label>`).join('')}</div>
 <div class="pair">${field('从','from',from,'date')}${field('到','to',end,'date')}</div>
 <label id="taskMatch" hidden>筛选任务名称（可选）<input name="matchTitle" type="text" maxlength="120" placeholder="含同组任务，请选足日期范围"></label>
 <p class="hint">修改周期时，日期需覆盖要改的待办。任务含子任务、备注和分类，目标含所选期间的上级年度目标。加密笔记始终排除。</p><details><summary>查看将发送的记录</summary><div id="ctxPreview"></div></details></details>
 <p class="hint">${ready?'发送到 '+provider+' · 快速模式不保存会话，附带记录需确认。':'请先在用户中心配置 API Key。'}</p>
 <div id="agentStatus" aria-live="polite"></div><div id="changes"></div>`,(_,fd)=>askAgent(fd),ready?'发送':'去配置','','agentPage');
 aiTabs(false);
 agentSession={id:id(),provider,ready,photo:'',busy:false,mode,end};
 const form=$('#editor'),ctx=()=>contextFor(new FormData(form).getAll('ctx'),form.elements.from.value,form.elements.to.value,form.elements.matchTitle.value.trim());
 const update=()=>{
  $('#taskMatch').hidden=!form.querySelector('[value=tasks]:checked');
  try{const c=ctx();$('#ctxPreview').innerHTML=recordPreview(c.payload);
   $('#amountSent').textContent=c.payload.summaryOnly?'仅发送月度分类汇总':c.payload.from?recordCount(c.payload)+' 条':'不发送历史'
  }catch(e){$('#amountSent').textContent='请调整范围';$('#ctxPreview').textContent=e.message}
 };
 form.onchange=form.elements.matchTitle.oninput=update;update();drawPrompts();fitComposer();
 if(ready&&mode==='meal'&&openPhoto)handlers.attach()
}
function recordCount(p){
 return ['tasks','expenses','goals','health','sleep','pages','habits','books'].reduce((n,k)=>n+(p[k]?.length||0),0)+Object.keys(p.notes||{}).length+(p.categories?.task.length||0)+(p.categories?.expense.length||0)+Number(!!p.reviewAlerts)
}
function scopeLabel(req){
 return req.categories.map(k=>recordTypes[k]).join('、')+' · '+req.from+' 至 '+req.to
}
function prepareRead(req){
 onlyKeys(req,['categories','from','to','taskName']);
 const {categories,from,to,taskName=''}=req;
 if(!Array.isArray(categories)||!categories.length||categories.length>Object.keys(recordTypes).length||
    new Set(categories).size!==categories.length||typeof taskName!=='string'||taskName.length>120)
  throw Error('无效的读取范围，请指定日期和记录类型');
 return contextFor(categories,from,to,taskName)
}
function readCard(s,req,context,reason=''){
 const p=context.payload,m=p.expenseTotals;
 s.pending={context,req};
 displayAnswer(reason);
 $('#changes').innerHTML=`<section class="readCard">
  <div class="readHeading">${ic('chart',18)}允许发送给 ${esc(s.provider)}？</div>
  <b>${req.from} 至 ${req.to}</b>
  <p>${req.categories.map(k=>recordTypes[k]).join('、')} · ${p.summaryOnly?'仅月度分类汇总':recordCount(p)+' 项'}</p>
  ${s.photo?'<small>本次会一并发送所选照片</small>':''}
  ${req.taskName?'<p>任务含同组：'+esc(req.taskName)+'</p>':''}
  ${p.categories||p.books||p.reviewAlerts?'<small>笔记本名称、分类和复盘提醒按所选项提供全部设置，不受日期限制。</small>':''}
  ${p.tasks?'<small>含所选主任务的子任务、备注与分类</small>':''}
  ${p.habits?'<small>含习惯设置与区间内的打卡记录</small>':''}
  ${m?`<div class="moneyCheck">本机合计 · ${m.count} 笔 <strong>¥${m.totalAmount}</strong></div>`:''}
  ${recordPreview(p)}
  <div class="chatActions">${btn('denyRead','不允许','','outline')}${btn('allowRead','仅允许这次','check','primary')}</div></section>`;
 setSending(s,false);scrollResult(s)
}
function scrollResult(s){
 const feed=$('#chatFeed');
 if(feed)feed.scrollTop=feed.scrollHeight;
 else $('#agentStatus').scrollIntoView({block:'center'})
}
// Never render a tool call, an incomplete escape or the raw response envelope.
function streamText(s,delta){
 s.stream+=delta;
 const match=/^\s*\{\s*"answer"\s*:\s*"((?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*)/.exec(s.stream);
 if(!match)return;
 const answer=JSON.parse('"'+match[1]+'"').replace(/[\ud800-\udbff]$/,'');
 if(!answer||s.displayed===answer)return;
 const feed=$('#chatFeed')||modal.querySelector('.fields');
 const follow=!s.displayed||feed.scrollHeight-feed.scrollTop-feed.clientHeight<80;
 displayAnswer(answer);
 s.displayed=answer;
 if(follow)feed.scrollTop=feed.scrollHeight
}
// 正文、进度和确认卡分区更新。切换阶段时不删除已经可读的内容。
function showProgress(text){
 const status=$('#agentStatus');
 if(!status.querySelector('.aiText'))return status.textContent=text;
 let hint=status.querySelector('.aiProgress');
 if(!hint){hint=document.createElement('small');hint.className='aiProgress';status.append(hint)}
 hint.textContent=text
}
function stopReply(){
 const s=agentSession;
 if(!s?.busy)return;
 if(native)Rixu.stopAI?.(s.id);
 s.id=id();
 failRequest(s,'已停止生成，本次没有写入')
}
function setSending(s,busy){
 $('#agentStatus').classList.toggle('streaming',busy);
 const stop=$('[data-act=stopReply]');
 if(busy&&!stop)$('#changes').innerHTML=btn('stopReply','停止生成','','stopReply');
 if(!busy){stop?.remove();s.stream='';s.displayed=''}

 s.busy=busy;
 const lock=busy||!!s.pending||!!s.stage;
 $('#editor button[type=submit]').disabled=lock;
 for(const el of modal.querySelectorAll('[data-act=attach],[data-act=removePhoto],[data-act=aiConfig],[data-act=chatRecords],[data-act=detachRecords],[data-act=editChat],[data-act=newChat],[data-act=aiMode],[data-act=example],#contextPanel input'))el.disabled=lock;
 $('#askText').readOnly=lock
}
function askAgent(fd){
 const s=agentSession;
 if(!s||s.busy||s.pending||s.stage)return;
 if(!s.ready)return configure();
 const text=fd.get('ask').trim();
 if(!s.photo&&!text)throw Error('请先输入文字或选择照片');
 const req=s.chat?s.attachment:fd.has('ctx')?{categories:fd.getAll('ctx'),from:fd.get('from'),to:fd.get('to'),taskName:fd.getAll('ctx').includes('tasks')?fd.get('matchTitle').trim():''}:null;
 const ctx=req?prepareRead(req):null;
 s.failed=null;s.repairs=0;s.expanded=false;s.loaded=new Set();s.correction=null;
 s.answer='';s.displayed='';s.fragments=0;s.traceId=id();
 s.snapshot=dataRevision();
 s.turn={question:text||'请识别餐食并估算热量，生成一条饮食记录',photo:!!s.photo};
 s.requested=false;
 Object.assign(s,{started:Date.now(),steps:[],intent:planIntent(s),minimum:{},best:null,duplicates:0});
 if(s.photo)s.steps.push('附图请求');
 if(req)return readCard(s,req,ctx);
 sendRequest(s)
}
function sendRequest(s,context={allowed:new Set(),payload:{}}){
 const p=context.payload;
 s.allowed=context.allowed;s.summaryOnly=!!p.summaryOnly;
 const msg={request:s.turn.question,records:p};
 if(s.mode)msg.selectedDay=s.end;
 if(s.correction)msg.correction=s.correction;
 if(s.intent.quarters.length)msg.requiredQuarters=s.intent.quarters;
 if(s.chat){
  if(!s.correction&&!s.expanded)s.retryAttachment=s.attachment;
  msg.history=chatHistory(s.chat);
  if(s.chat.memory)msg.memory=s.chat.memory;
  if(s.requested)msg.tool='readRecords';
  msg.tools=agentTools(s,msg);
  $('#askText').value='';$('#askText').oninput();
  handlers.detachRecords();
  renderConversation()
 }
 const image=s.correction||s.expanded?'':s.photo;
 $('#askText').blur();
 if(s.chat)$('#photoBox').replaceChildren();
 s.id=id();s.stream='';s.displayed='';$('#changes').replaceChildren();setSending(s,true);
 if(!s.correction&&!s.expanded)$('#agentStatus').replaceChildren();
 showProgress(s.correction?'正在修正计划 · '+s.repairs+'/2':s.expanded?'已加载相关能力，正在生成计划':image?'正在识别照片…':'正在分析…');
 audit(s,'等待响应');
 scrollResult(s);
 try{Rixu.askAI(s.id,s.provider,s.chat?agentPrompt():instructions(),JSON.stringify(msg),image)}
 catch(e){agentReply(s.id,'error','发送失败，请重试')}
}
function failRequest(s,message,upstream=false){
 // 只展示经过解析的正文，绝不回显 JSON、工具参数或原始响应。
 const partial=s.displayed||s.answer;
 const lines=s.turn&&s.started?audit(s,s.steps.at(-1)?.startsWith('校验')?'未写入':'请求中止'):[];
 if(s.chat&&s.turn)s.failed={question:s.turn.question};
 if(upstream&&s.chat&&s.retryAttachment)setAttachment(s.retryAttachment);
 if(s.chat&&s.photo)displayPhoto(s,s.photo);
 if(s.chat&&s.turn){$('#askText').value=s.turn.question;$('#askText').oninput()}
 s.correction=null;s.pending=null;s.turn=null;s.stage=null;s.allowed=null;s.snapshot=null;
 $('#changes').replaceChildren();
 const status=$('#agentStatus');
 status.innerHTML=partial?answerHTML(partial)+'<small class="aiProgress">以上为未完成的回复，未写入记录</small>':'';
 if(upstream){
  const [title,detail]=message.includes('｜')?message.split('｜'):['暂时无法完成',message];
  status.insertAdjacentHTML('beforeend',`<div class="aiFailure"><strong>${esc(title)}</strong><p>${esc(detail)}</p><div>
   ${btn('aiConfig','AI 设置','settings','textbtn')}${btn('retryAI',s.photo?'重新发送照片':'重试','repeat','textbtn')}</div></div>`)
 }else status.insertAdjacentHTML('beforeend','<p>'+esc(message)+'</p>');
 if(lines.length)status.insertAdjacentHTML('beforeend',stepHTML(lines));
 if(s.chat)renderConversation();
 setSending(s,false);scrollResult(s);
 status.querySelector('.aiFailure')?.scrollIntoView({block:'nearest'})
}
function finishAnswer(s,answer,outcome=''){
 const turn=s.turn;
 turn.steps=audit(s,outcome||'完成答复');
 if(s.chat){
  $('#agentStatus').textContent='';
  s.photo='';rememberTurn(s,answer,outcome)
 }else{
  displayAnswer(s.answer||answer);s.turn=null;
  if(turn.receipt){
   $('#askText').value='';s.photo='';$('#photoBox').replaceChildren();
   for(const el of modal.querySelectorAll('[name=ctx]'))el.checked=false;
   $('#editor').onchange?.()
  }
  $('#agentStatus').insertAdjacentHTML('beforeend',receiptHTML({...turn,outcome})+(outcome?stepHTML(turn.steps):''))
 }
 s.snapshot=null;s.allowed=null;s.stage=null;
 $('#changes').replaceChildren();setSending(s,false);scrollResult(s)
}
function displayPhoto(s,value){
 s.photo=value;
 const photo=document.createElement('img');photo.src=value;photo.alt='将发送的照片';
 $('#photoBox').innerHTML=ib('removePhoto','close','移除照片');$('#photoBox').prepend(photo)
}
function agentReply(key,kind,value){
 const s=agentSession;
 if(!s||key!==s.id||!modal.open||!$('#agentStatus'))return;
 if(kind==='image'){
  if(s.busy||s.pending||s.stage)return;
  return displayPhoto(s,value)
 }
 if(!s.busy){
  if(kind==='error'&&!s.pending&&!s.stage)toast(value);
  return
 }
 if(kind==='planning'){s.steps.push('生成操作');showProgress('正在生成计划…');return}
 if(kind==='delta'&&value&&++s.fragments===1){
  s.steps.push('首段 '+Math.max(0,Date.now()-s.started)+' ms');
  audit(s,'接收中')
 }
 if(kind==='delta'&&s.chat){
  const feed=$('#chatFeed'),follow=feed.scrollHeight-feed.scrollTop-feed.clientHeight<80;
  s.stream+=value;s.displayed=s.stream;displayAnswer(s.stream);
  if(follow)feed.scrollTop=feed.scrollHeight;
  return
 }
 if(kind==='delta')return streamText(s,value);
 if(kind==='error'){s.steps.push(s.fragments?'流式中断':'未收到正文');return failRequest(s,value,true)}
 let nativePlan=false,packet;
 try{
  packet=JSON.parse(value);
  let result=packet;
  s.duplicates=0;s.refOffset=0;
  if(kind!=='validate'){
   s.steps.push('响应结束');
   observePacket(s,packet);
   s.answer=typeof packet.answer==='string'&&packet.answer.trim()||s.displayed
  }
  if(s.chat&&Array.isArray(result.calls)){
   nativePlan=true;
   result=parseCalls(s,packet);
   if(result.expand){
    s.expanded=true;
    for(const name of result.expand)s.loaded.add(name);
    if(s.turn.scope||s.photo)throw Error('已加载能力，请重新确认附件后再发送');
    return sendRequest(s)
   }
   if(result.actions.length&&kind!=='validate'){
    showProgress('正在校验 '+result.actions.length+' 项变更');
    return setTimeout(()=>agentReply(key,'validate',value),80)
   }
  }
  onlyKeys(result,s.chat?['answer','actions','read']:['answer','actions']);
  if(!Array.isArray(result.actions))throw Error('请重试，回复缺少操作列表。');
  const answer=typeof result.answer==='string'?result.answer.trim():'';
  if(result.read){
   if(s.photo)throw Error("请单独附带记录后再发送，照片不会自动重传");
   if(!s.chat||s.requested||s.turn.scope||result.actions.length)throw Error('请分开查询与写入，或手动附带需要的记录');
   s.requested=true;
   return readCard(s,result.read,prepareRead(result.read),answer)
  }
  if(!result.actions.length){
   requireActions(s,answer);
   return finishAnswer(s,answer||s.displayed||'没有可用结果，请补充信息。')
  }
  if(s.summaryOnly)throw Error('汇总模式只支持分析，请缩短日期范围后再操作');
  checkCoverage(s,result.actions);
  previewDraft(s,result.actions);
  audit(s,'等待确认');
  setSending(s,false);scrollResult(s)
 }catch(e){
  const reason=e instanceof SyntaxError?'工具参数必须为完整的 JSON 对象':e.message;
  const category=['季度','冲突','遗漏','没有收到操作','关联','授权','数值','格式'].find(k=>reason.includes(k));
  s.steps.push('校验：'+(category||'参数或结构异常'));
  if((nativePlan||!s.chat&&s.intent.write)&&!s.turn.scope&&!s.photo&&s.repairs<2&&s.snapshot===dataRevision())
   return repairPlan(s,packet,reason);
  if(nativePlan||s.intent.write||s.photo)return failRequest(s,'计划未通过校验｜'+
   (reason.startsWith('没有收到操作')?'助手只回复了文字，没有生成操作卡':reason)+'。本次没有写入。',true);
  if(e instanceof SyntaxError)return failRequest(s,'回复格式异常｜没有收到完整的回答，本次没有写入。请重试。',true);
  failRequest(s,e.message)
 }
}
function installAI(){
 installChat();
 modal.addEventListener('close',()=>{if(!modal.open){discardAI();document.body.append(statusToast);modal.replaceChildren()}});
 Object.assign(handlers,{
  retryAI:()=>$('#editor').requestSubmit(),
  aiConfig:configure,assistant:()=>showAgent(),
  managePrompts,
  aiExamples:()=>{
   const box=$('.aiExamples');box.hidden=!box.hidden;
   $('[data-act=aiExamples]').setAttribute('aria-expanded',String(!box.hidden));
   if(!box.hidden)drawPrompts()
  },
  example:k=>{
   if($('#askText').readOnly)return;
   const input=$('#askText'),text=promptList()[Number(k)].example;
   const next=input.value+(input.value&&!input.value.endsWith('\n')?'\n':'')+text;
   if(next.length>input.maxLength)return toast('内容超出 4500 字，请先缩短输入');
   input.value=next;input.focus({preventScroll:true});input.setSelectionRange(next.length,next.length);
   input.scrollTop=input.scrollHeight;input.dispatchEvent(new Event('input',{bubbles:true}))
  },
  attach:()=>{if(!agentSession.ready)return configure();if(!agentSession.busy&&!agentSession.pending)Rixu.pickPhoto(agentSession.id)},

  removePhoto:()=>{agentSession.photo='';$('#photoBox').replaceChildren()},
  photoMeal:()=>showAgent('识别这餐的食物和份量，估算总千卡，生成一条饮食记录。','meal'),
  sportAI:()=>showAgent('请记录运动并估算消耗：','sport'),
  healthInsight:()=>showAgent('分析这段时间已记录的饮食、运动与睡眠趋势，区分记录缺失和实际变化，不做医疗诊断。','insight'),
  allowRead:()=>{
   const s=agentSession;
   if(!s?.pending||s.busy||!modal.open)return;
   if(s.snapshot!==dataRevision())return failRequest(s,'本机数据已变化，请重新选择');
   const {context,req}=s.pending;s.pending=null;
   const m=context.payload.expenseTotals;
   s.turn.scope=scopeLabel(req)+(m?' · '+m.count+' 笔 ¥'+m.totalAmount:'');
   if(!s.chat)$('#contextPanel').open=false;
   sendRequest(s,context)
  },
  denyRead:()=>{
   const s=agentSession;
   if(s?.pending)failRequest(s,'已取消，没有发送本机记录')
  },
  editDraft:k=>editDraft(Number(k)),
  cancelWrite:()=>{
   const s=agentSession;
   if(s?.stage)finishAnswer(s,'','已取消，未写入')
  },
  applyAgent:()=>{
   const s=agentSession;
   if(!s?.stage||s.busy||saving)return;
   if(s.snapshot!==dataRevision())return failRequest(s,'记录已变化，请重新发送');
   const stage=s.stage;
   return change(d=>applyAIPlan(d,stage.d),'已保存到磨磨唧记',()=>{
    if(page==='board')filter='todo';
    if(s!==agentSession)return;
    s.turn.receipt=stage.preview.map(({heading,detail,period})=>({heading,period,detail:detail.length>800?detail.slice(0,800)+'…':detail}));
    finishAnswer(s,planSummary(stage.actions),'已确认写入 '+stage.preview.length+' 项')
   },true,()=>{
    s.steps.push('本机保存失败');
    showProgress('保存失败，未写入。请核对后重试。');
    audit(s,'写入失败')
   })
  }
 })
}

function promptList(){
 // 原睡眠指令继续兼容，默认入口归入记录健康。保留用户自己编排的标签。
 if(data.promptTags)return data.promptTags;
 const list=Object.values(skills).filter(s=>s.example).map(({label,example})=>({label,example}));
 list.splice(1,0,{label:'周期任务',example:'把阅读任务从本次起改为每周一、三、五，原结束日期不变'});
 return list
}
let chipObserver;
function drawPrompts(){
 chipObserver?.disconnect();
 const box=$('.aiExamples'),list=promptList();
 if(!list.length){box.innerHTML=btn('managePrompts','添加常用标签','plus','textbtn');return}
 const rows=[[],[]];
 list.forEach((tag,i)=>rows[i%2].push(btn('example',esc(tag.label),'','promptChip',i)));
 box.innerHTML=rows.filter(row=>row.length).map(row=>'<div class="chipLane"><div class="chipRail"><div>'+row.join('')+'</div></div></div>').join('');
 const fit=()=>box.querySelectorAll('.chipLane').forEach((lane,i)=>{
  const rail=lane.firstChild,group=rail.firstChild,w=group.offsetWidth;
  if(!w)return;
  const run=w-7>lane.clientWidth;
  if(run&&!rail.lastChild.matches('[aria-hidden]')){
   const clone=group.cloneNode(true);
   clone.setAttribute('aria-hidden','true');
   clone.querySelectorAll('button').forEach(b=>b.tabIndex=-1);
   rail.append(clone)
  }
  if(!run&&rail.childElementCount>1)rail.lastChild.remove();
  rail.style.setProperty('--speed',w/(i?16:19)+'s');
  rail.classList.toggle('rolling',run)
 });
 fit();
 if(window.ResizeObserver){chipObserver=new ResizeObserver(fit);chipObserver.observe(box)}
}
function managePrompts(){
 if(agentSession?.busy||agentSession?.stage||agentSession?.pending)return toast('请先处理当前 AI 结果，再管理标签');
 const sheet=document.createElement('dialog');
 sheet.id='tagManager';document.body.append(sheet);sheet.onclose=()=>sheet.remove();
 const list=promptList().slice();
 function saveTags(next){
  const updated={...data,promptTags:next};
  try{
   persist(updated);data=updated;sheet.close();drawPrompts()
  }catch(e){sheet.querySelector('output').textContent=e.message}
 }
 function paint(i=null){
  const edit=i!==null,t=list[i];
  sheet.innerHTML=`<form><div class="between dialoghead"><h2>${edit?t?'编辑标签':'添加标签':'管理标签'}</h2><button type="button" class="ib" aria-label="关闭" data-exit>${ic('close')}</button></div>
  ${edit?`<div class="fields"><label>标签名称<input name="label" required maxlength="24" placeholder="例：午餐" value="${esc(t?.label)}"></label><label>插入内容<textarea name="example" required rows="5" maxlength="4500" placeholder="点标签后，自动追加到输入框末尾">${esc(t?.example)}</textarea></label></div>`:
  list.map((v,k)=>`<div class="tagExample"><button type="button" data-edit="${k}"><b>${esc(v.label)}</b><small>${esc(v.example)}</small></button><button type="button" class="ib" data-edit="${k}" aria-label="编辑 ${esc(v.label)}">${ic('pen')}</button></div>`).join('')}
  <output role="status"></output><footer>${edit?`${t?'<button class="danger" type="button" data-drop>删除</button>':''}<button type="button" class="outline" data-return>取消</button><button class="primary" type="submit">保存</button>`:`<button type="button" class="primary" data-edit="-1">${ic('plus')}添加标签</button>`}</footer></form>`;
  sheet.scrollTop=0;
  const form=sheet.firstChild;
  form.querySelector('[data-exit]').onclick=()=>sheet.close();
  form.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>paint(Number(b.dataset.edit)));
  if(!edit)return;
  form.querySelector('[data-return]').onclick=()=>paint();
  const drop=form.querySelector('[data-drop]');
  if(drop)drop.onclick=()=>{
   drop.textContent='确认删除';drop.onclick=()=>saveTags(list.filter((_,k)=>k!==i))
  };
  form.onsubmit=e=>{
   e.preventDefault();
   const item={label:form.elements.label.value.trim(),example:form.elements.example.value.trim()};
   if(!item.label||!item.example||list.some((v,k)=>k!==i&&v.label===item.label)){
    form.querySelector('output').textContent='请填入内容，标签名称不可留空或重复';return
   }
   const next=list.slice();
   if(t)next[i]=item;else next.unshift(item);
   saveTags(next)
  }
 }
 paint();sheet.showModal()
}
