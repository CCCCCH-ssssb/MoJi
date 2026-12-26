'use strict';
let agentSession=null;
function discardAI(){chipObserver?.disconnect();agentSession=null}
function getConfig(){
 return native?JSON.parse(Rixu.aiSettings()):{active:'DeepSeek',DeepSeek:{model:'deepseek-flash'},OpenAI:{model:'gpt-4.1-mini'}}
}
function configure(){
 const cfg=getConfig();
 popup('AI 设置',select('服务商','provider',[['DeepSeek','DeepSeek'],['OpenAI','OpenAI']],cfg.active)+
 field('模型','model',cfg[cfg.active].model,'text','required maxlength="100" autocapitalize="off" spellcheck="false"')+
 field('API Key','secret','','password','maxlength="1024" autocomplete="new-password" spellcheck="false"')+
 '<p id="secretHint" class="hint"></p><p class="hint">仅在你点发送后，才会把输入、所选照片和勾选的记录发给对应服务商。用量计入你自己的 API 账户。图片识别需要视觉模型。密钥只保存在本机，不随备份导出。</p>'+
 '<label class="switch" id="forgetBox">移除此服务的密钥<input type="checkbox" name="forget"></label>',f=>{
  if(!native)throw Error('请在安卓安装版配置');
  if(!cfg[f.provider].ready&&!f.secret.trim())throw Error('请输入 API Key');
  if(!Rixu.setAI(f.provider,f.model.trim(),f.secret.trim(),!!f.forget))throw Error('无法保存，请检查模型名称、密钥和本机密钥库');
  $('#editor').elements.secret.value='';modal.close();toast(f.forget?'密钥已移除':'已切换至 '+f.provider)
 });
 const f=$('#editor').elements;
 f.provider.onchange=()=>{
  const v=cfg[f.provider.value];f.model.value=v.model;f.secret.value='';f.forget.checked=false;
  $('#forgetBox').hidden=!v.ready;$('#secretHint').textContent=v.ready?'已加密保存。留空沿用当前密钥。':'请使用对应服务商的 API 密钥。'
 };f.provider.onchange()
}
function contextFor(categories,from,to,taskName=''){
 if(!categories.length)return {payload:{},allowed:new Set()};
 if(!from||!to||from>to)throw Error('请核对所选日期范围');
 const range=v=>v.slice(0,10)>=from&&v.slice(0,10)<=to;
 const payload={from,to},allowed=new Set();
 for(const k of categories){
  if(k==='habits'){payload.habits=data.habits.filter(h=>h.start<=to&&(!h.end||h.end>=from)).map(h=>({title:h.title,withNote:!!h.withNote,cycle:h.cycle,unit:h.unit,source:h.source,rule:h.rule,target:timeBased(h)?fmtValue(h,h.target):h.target,upper:h.upper,records:habitRows(h).filter(r=>range(r.date)).map(r=>({date:r.date,memo:r.memo,value:timeBased(h)?fmtValue(h,r.value):r.value}))}));continue}
  if(k==='health')payload.sleep=data.sleep.filter(s=>range(s.date));
  if(k==='pages'){payload.pages=data.pages.filter(p=>!p.locked&&range(p.updated)).map(p=>({...p,bookName:bookBy(p.book).name}));for(const p of payload.pages)allowed.add(p.id);continue}
  if(k==='notes'){
   payload.notes=Object.fromEntries(Object.entries(data.notes).filter(([p])=>p.length===10?range(p):isQuarter(p)?quarterOf(from)<=p&&p<=quarterOf(to):from.slice(0,p.length)<=p&&p<=to.slice(0,p.length)));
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
  if(payload.pages||payload.notes||payload.habits||JSON.stringify(summary).length>42000)throw Error('所选内容较多，请缩短日期范围或少选几类');
  return {payload:summary,allowed}
 }
 return {payload,allowed}
}
function showAgent(initial='',mode='',detailEnd='',days=healthRange){
 const cfg=getConfig(),provider=cfg.active,ready=cfg[provider].ready;
 const healthMode=['meal','sport','insight'].includes(mode);
 const end=healthMode?detailEnd||healthDay||today():today(),from=offset(end,1-(mode==='insight'?days:7));
 fullPage('磨磨唧记 AI',`<div class="aiTools"><button type="button" class="providerKey" data-act="aiConfig">${ic('settings',16)}<span>${ready?esc(cfg[provider].model):provider+' · 配置密钥'}</span></button>
 <div class="chipTools"><button type="button" data-act="aiExamples" aria-expanded="true" class="textbtn">能力与示例${ic('down',15)}</button>${ib('managePrompts','settings','管理标签')}</div></div>
 <div class="aiExamples"></div>
 <div class="promptBox"><textarea id="askText" name="ask" maxlength="4500" placeholder="说说你想记录或了解什么…">${esc(initial)}</textarea><div id="photoBox"></div>
 <div class="between photoOnly">${btn('attach','照片','camera','textbtn')}</div></div>
 <details id="contextPanel" ${mode==='insight'?'open':''}><summary>附带记录 <span id="amountSent">默认不发送历史</span></summary>
 <div class="ctxChecks">${[['tasks','任务'],['expenses','开销'],['health','健康与睡眠'],['goals','目标'],['notes','手记'],['pages','普通笔记'],['habits','习惯']].map(([k,n])=>`<label><input type="checkbox" name="ctx" value="${k}" ${mode==='insight'&&k==='health'?'checked':''}>${n}</label>`).join('')}</div>
 <div class="pair">${field('从','from',from,'date')}${field('到','to',end,'date')}</div>
 <label id="taskMatch" hidden>筛选任务名称（可选）<input name="matchTitle" type="text" maxlength="120" placeholder="含同组任务，请选足日期范围"></label>
 <p class="hint">修改周期时，日期需覆盖要改的待办。任务含子任务、备注和分类，目标含所选期间的上级年度目标。加密笔记始终排除。</p><details><summary>查看将发送的记录</summary><pre id="ctxPreview"></pre></details></details>
 <p class="hint">${ready?'发送到 '+provider+'：输入、选中的照片与勾选记录。AI 估值仅供参考，写入前需确认。':'请先在用户中心配置 API Key。'}</p>
 <div id="agentStatus" aria-live="polite"></div><div id="changes"></div>`,(_,fd)=>askAgent(fd),ready?'发送':'去配置','','agentPage');
 agentSession={id:id(),provider,ready,photo:'',busy:false,mode,end};
 const form=$('#editor'),ctx=()=>contextFor(new FormData(form).getAll('ctx'),form.elements.from.value,form.elements.to.value,form.elements.matchTitle.value.trim());
 const update=()=>{
  $('#taskMatch').hidden=!form.querySelector('[value=tasks]:checked');
  try{const c=ctx();$('#ctxPreview').textContent=JSON.stringify(c.payload,null,2);
   $('#amountSent').textContent=c.payload.summaryOnly?'仅发送分类月汇总':c.payload.from?(c.allowed.size+(c.payload.sleep?.length||0)+Object.keys(c.payload.notes||{}).length)+' 条':'不发送历史'
  }catch(e){$('#amountSent').textContent='请调整范围';$('#ctxPreview').textContent=e.message}
 };
 form.onchange=form.elements.matchTitle.oninput=update;update();drawPrompts();
 if(ready&&mode==='meal')handlers.attach()
}
function askAgent(fd){
 const s=agentSession;
 if(!s||s.busy)return;
 if(!s.ready)return configure();
 const text=fd.get('ask').trim();
 if(!s.photo&&!text)throw Error('请先输入文字或选择照片');
 const c=contextFor(fd.getAll('ctx'),fd.get('from'),fd.get('to'),fd.get('matchTitle').trim());
 s.allowed=c.allowed;s.summaryOnly=!!c.payload.summaryOnly;s.snapshot=JSON.stringify(data);s.busy=true;s.stage=null;
 const context={request:text||'请识别餐食并估算热量，生成一条饮食记录',records:c.payload};
 if(s.mode)context.selectedDay=s.end;
 s.id=id();$('#agentStatus').textContent='正在分析…';$('#changes').replaceChildren();
 $('#editor button[type=submit]').disabled=true;
 Rixu.askAI(s.id,s.provider,instructions(),JSON.stringify(context),s.photo)
}
function agentReply(key,kind,value){
 const s=agentSession;
 if(!s||key!==s.id||!modal.open||!$('#agentStatus'))return;
 const status=$('#agentStatus');

 if(kind==='image'){
  s.photo=value;
  const photo=document.createElement('img');photo.src=value;photo.alt='将发送的照片';
  $('#photoBox').innerHTML=ib('removePhoto','close','移除照片');$('#photoBox').prepend(photo);return
 }
 s.busy=false;$('#editor button[type=submit]').disabled=false;
 if(kind==='error'){status.textContent=value;status.scrollIntoView({block:'center'});return}
 try{
  const result=JSON.parse(value);onlyKeys(result,['answer','actions']);
  if(!Array.isArray(result.actions))throw Error('请重试，回复缺少操作列表。');
  if(s.summaryOnly&&result.actions.length)throw Error('汇总模式只支持分析，请缩短日期范围后再操作');
  const staged=stageActions(result.actions,s.allowed);
  status.textContent=typeof result.answer==='string'?result.answer:'';
  if(!staged.preview.length){if(!status.textContent)status.textContent='没有可用结果，请补充信息。';status.scrollIntoView({block:'center'});return}
  s.stage=staged;
  $('#changes').innerHTML='<h2>确认以下变更</h2>'+staged.preview.map(x=>`<div class="proposal ${x.remove?'red':''}"><b>${esc(x.heading)}</b><p>${esc(x.detail)}</p></div>`).join('')+
    btn('applyAgent',staged.preview.some(x=>x.remove)?'确认变更（含删除）':'确认写入 '+staged.preview.length+' 项','check','primary')+
    '<p class="hint">有误可修改上面的描述并重新发送。关闭则不保存。</p>'
 }catch(e){s.stage=null;status.textContent=e instanceof SyntaxError?'未收到有效 JSON，请补充描述并重试。':e.message}
 status.scrollIntoView({block:'center'})
}
function installAI(){
 modal.addEventListener('close',()=>{if(!modal.open){discardAI();document.body.append(statusToast);modal.replaceChildren()}});
 Object.assign(handlers,{
  aiConfig:configure,assistant:()=>showAgent(),
  managePrompts,
  aiExamples:()=>{
   const box=$('.aiExamples');box.hidden=!box.hidden;
   $('[data-act=aiExamples]').setAttribute('aria-expanded',String(!box.hidden));
   if(!box.hidden)drawPrompts()
  },
  example:k=>{
   const input=$('#askText'),text=promptList()[Number(k)].example;
   const next=input.value+(input.value&&!input.value.endsWith('\n')?'\n':'')+text;
   if(next.length>input.maxLength)return toast('内容超出 4500 字，请先缩短输入');
   input.value=next;input.focus({preventScroll:true});input.setSelectionRange(next.length,next.length);
   input.scrollTop=input.scrollHeight;input.dispatchEvent(new Event('input',{bubbles:true}))
  },
  attach:()=>{if(!agentSession.ready)return configure();if(!agentSession.busy)Rixu.pickPhoto(agentSession.id)},

  removePhoto:()=>{agentSession.photo='';$('#photoBox').replaceChildren()},
  photoMeal:()=>showAgent('识别这餐的食物和份量，估算总千卡，生成一条饮食记录。','meal'),
  sportAI:()=>showAgent('请记录运动并估算消耗：','sport'),
  healthInsight:()=>showAgent('分析这段时间已记录的饮食、运动与睡眠趋势，区分记录缺失和实际变化，不做医疗诊断。','insight'),
  applyAgent:()=>{
   const s=agentSession;
   if(!s?.stage||s.busy)return;
   if(s.snapshot!==JSON.stringify(data))throw Error('记录已变化，请重新发送');
   return change(d=>Object.assign(d,s.stage.d),'已保存到磨磨唧记',()=>{discardAI();if(page==='board')filter='todo'})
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
 if(agentSession?.busy||agentSession?.stage)return toast('请先处理当前 AI 结果，再管理标签');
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
