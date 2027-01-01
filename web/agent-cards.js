'use strict';
function actionPeriods(actions){
 const links=new Map();
 for(const g of actions.filter(a=>a.skill==='goal')){
  for(const key of g.habitIds||[])links.set(key,g.period);
  if(g.source?.includes(':'))links.set(g.source.split(':')[1],g.period)
 }
 return actions.map(a=>a.period||(a.ref?links.get('@'+a.ref):'')||'')
}
function planSummary(actions){
 const counts=new Map();
 for(const a of actions){
  const label=(a.remove?'删除':a.id?'更新':'')+skills[a.skill].label;
  counts.set(label,(counts.get(label)||0)+1)
 }
 // No record contents, generated IDs or aliases are sent in the next request.
 const periods=actions.filter(a=>a.skill==='goal'&&/^\d{4}(-Q[1-4]|-\d{2})?$/.test(a.period)).map(g=>g.period+
  (g.habitIds?.length?'（关联 '+g.habitIds.length+' 个习惯）':g.source?'（自动统计）':''));
 return [...counts].map(([k,n])=>k+' × '+n).concat(periods).join(' · ')
}
function planRows(rows,editable){
 const groups=new Map();
 rows.forEach((row,i)=>{
  const period=row.period||'';
  if(!groups.has(period))groups.set(period,[]);
  groups.get(period).push(`<div class="${editable?'proposal':'receiptRow'} ${row.remove?'red':''}">
   <div class="between"><b>${esc(row.heading)}</b>${editable&&!row.remove?btn('editDraft','编辑','pen','textbtn',String(i)):''}</div>
   <p>${esc(row.detail)}</p></div>`)
 });
 return [...groups].map(([k,list])=>(k?'<h3>'+esc(k)+'</h3>':'')+list.join('')).join('')
}
function receiptHTML(t){
 if(!t.outcome)return '';
 if(!t.receipt)return `<small class="writeResult">${esc(t.outcome)}</small>`;
 return `<details class="receipt"><summary class="writeResult">${esc(t.outcome)}</summary>${planRows(t.receipt,false)}</details>`
}
function previewDraft(s,actions){
 const stage=stageActions(actions,s.allowed),periods=actionPeriods(actions);
 stage.preview.forEach((x,i)=>x.period=periods[i]);
 s.stage={...stage,actions};
 s.steps.push('校验通过 · 预览 '+actions.length+' 项');
 displayAnswer(s.answer);
 $('#changes').innerHTML='<b class="draftHeading">待确认 · '+actions.length+' 项</b>'+planRows(stage.preview,true)+stepHTML(s.steps)+
  '<div class="chatActions">'+btn('cancelWrite','取消','','outline')+
  btn('applyAgent',stage.preview.some(x=>x.remove)?'确认变更（含删除）':'确认写入 '+stage.preview.length+' 项','check','primary')+'</div>'
}
const draftNames={
 title:'名称',type:'分类',amount:'金额（元）',at:'时间',memo:'备注',date:'日期',start:'开始',end:'结束',
 time:'时间',duration:'时长（分钟）',tag:'分类',labels:'标签（空格分隔）',due:'截止',reason:'原因',lead:'提前分钟',
 maxRepeats:'最多延后次数',target:'目标值',upper:'上限',rule:'达标方式',unit:'单位',cycle:'周期',remind:'提醒',
 name:'名称',period:'周期',bookName:'笔记本',body:'笔记正文',text:'正文',value:'数值',add:'增加值',reflection:'复盘',
 kcal:'热量（千卡）',minutes:'分钟',color:'颜色',seconds:'响铃秒数',month:'月末',quarter:'季末',year:'年末',
 paused:'暂停',withNote:'需要附言',estimated:'估算',channel:'提醒方式',c:'色号',status:'状态',gap:'间隔天数',months:'间隔月数'
};
const draftChoices={
 rule:{min:'至少',max:'至多',range:'区间'},cycle:{day:"每天",week:"每周",month:"每月",year:"每年"},channel:{message:'消息',ring:'响铃',email:'邮件'},
 status:{todo:'待办',done:'完成',failed:'失败'}
};
function draftField(k,v,a){
 const label=draftNames[k];
 if(k==="remind"&&a.skill==="task")return select("提醒","remind",[["","无"],["start","开始时"],["due","截止时"]],v);
 if(draftChoices[k])return `<label>${label}<select name="${k}">${Object.entries(draftChoices[k]).map(([key,t])=>
  `<option value="${key}" ${v===key?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
 if(typeof v==='boolean')return `<label><input type="checkbox" name="${k}" ${v?'checked':''}> ${label}</label>`;
 if(['body','text','memo','reason','reflection'].includes(k))return `<label>${label}<textarea name="${k}" rows="3">${esc(v)}</textarea></label>`;
 const type=typeof v==='number'||k==='amount'?'number':k==='date'?'date':
  ['due','at','start','end'].includes(k)?String(v).includes('T')?'datetime-local':'date':
  k==='time'||k==='remind'&&a.skill==='routine'?'time':'text';
 return field(label,k,k==='labels'?v.join(' '):v,type,type==='number'?'step="any"':'')
}
function draftForm(fields,values,a){
 const pairs={cycle:'rule',target:'unit',start:'end',date:'time',amount:'type',kcal:'minutes'};
 const remaining=new Set(fields);
 const input=k=>draftField(k,values[k],a);
 const rows=[];
 for(const [key,other] of Object.entries(pairs)){
  if(!remaining.has(key)||!remaining.has(other)||String(values[key]).includes('T'))continue;
  remaining.delete(key);remaining.delete(other);
  rows.push('<div class="pair">'+input(key)+input(other)+'</div>')
 }
 if(remaining.delete('title'))rows.unshift(input('title'));
 return rows.join('')+[...remaining].map(input).join('')
}
function editDraft(index){
 const s=agentSession,a=s.stage.actions[index];
 if(!a||a.remove)return;
 const base=publicPlan(),old=a.id&&(a.skill==='task'?taskBy(a.id,base):base[skills[a.skill].table]?.find(x=>x.id===a.id));
 const values={...a};
 if(old)for(const k of ['title','type','memo','unit','date','time','body','target']){
  if(old[k]!=null&&skills[a.skill].fields.split(',').includes(k)&&!['sleep','clock'].includes(old.source))values[k]??=old[k]
 }
 if(old?.cents)values.amount??=old.cents/100;
 if(a.skill==='task'){
  values.date??=old?.date||today();values.time??=old?.time||'';
  values.tag??=old?.tag||mainTag()
 }
 if(a.skill==='routine'){
  values.remind??=old?.remind||'';
  if(!a.id){values.cycle??='day';values.rule??='min';values.target??=1;values.unit??='次'}
 }
 if(['goal','expense','task'].includes(a.skill))values.memo??='';
 const fields=Object.keys(values).filter(k=>Object.hasOwn(draftNames,k)&&values[k]!=null);
 const sheet=chatSheet('编辑 · '+skills[a.skill].label,`<form>${draftForm(fields,values,a)}
  <div class="chatActions"><button type="button" class="outline" data-cancel>取消</button><button class="primary">更新预览</button></div></form>`);
 sheet.querySelector('[data-cancel]').onclick=()=>sheet.close();
 sheet.querySelector('form').onsubmit=e=>{
  e.preventDefault();
  try{
   if(s.snapshot!==dataRevision())throw Error('本机数据已变化，请重新发送');
   const changed={...a};
   for(const k of fields){
    const el=e.target.elements.namedItem(k),v=el.value.trim();
    if(el.type==='number'&&(!v||!Number.isFinite(+v)))throw Error('请填写有效的'+draftNames[k]);
    const next=el.type==='checkbox'?el.checked:el.type==='number'?Number(v):k==='labels'?parseLabels(v):v;
    if(JSON.stringify(next)!==JSON.stringify(values[k]))changed[k]=next
   }
   const actions=s.stage.actions.slice();actions[index]=changed;
   checkCoverage(s,actions);
   previewDraft(s,actions);sheet.close();
   $('#changes').querySelectorAll('.proposal')[index]?.scrollIntoView({block:'nearest'})
  }catch(err){sheet.querySelector('output').textContent=err.message}
 }
}
