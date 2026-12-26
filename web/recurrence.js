// 周期任务仍逐次保存。规则只描述如何排期，不替代每次独立的状态、提醒和目标。
const repeatOptions=[['once','不重复'],['daily','每天'],['interval','每隔 X 天'],['weekday','工作日（周一至周五）'],['weekly','每周同一天'],['custom','指定星期'],['monthly','按月重复']];
const repeatScopes=[['one','仅本次'],['future','本次及以后'],['all','全部未完成任务']];
const dayDistance=(a,b)=>Math.round((dt(b)-dt(a))/86400000);
const monthDistance=(a,b)=>(dt(b).getFullYear()-dt(a).getFullYear())*12+dt(b).getMonth()-dt(a).getMonth();

function validRepeat(rule,date){
 if(!rule||!date(rule.anchor)||!date(rule.end)||!repeatOptions.some(([k])=>k===rule.repeat&&k!=='once'))return false;
 if(rule.repeat==='monthly')return Number.isInteger(rule.months)&&rule.months>=1&&rule.months<=12;
 if(rule.repeat==='interval')return Number.isInteger(rule.gap)&&rule.gap>=0&&rule.gap<=365;
 if(rule.repeat==='custom')return Array.isArray(rule.days)&&rule.days.length>0&&rule.days.every(n=>Number.isInteger(n)&&n>=0&&n<7);
 return true
}

// 月份不足时取月末，下一月仍按原始日期排，避免 1 月 31 日经过 2 月变成 28 日。
function repeatMatches(rule,date){
 const {repeat,anchor}=rule;
 switch(repeat){
  case 'daily':return true;
  case 'weekday':return weekday(date)<5;
  case 'weekly':return weekday(date)===weekday(anchor);
  case 'custom':return rule.days.includes(weekday(date));
  case 'interval':return dayDistance(anchor,date)%(rule.gap+1)===0;
  case 'monthly':return monthDistance(anchor,date)%rule.months===0&&
   +date.slice(-2)===Math.min(+anchor.slice(-2),+monthEnd(mon(date)).slice(-2));
  default:return false
 }
}
function repeatDates(rule,start){
 if(!rule.end||rule.end<start||rule.end>offset(start,365))throw Error('请设置从起始日算起一年以内的结束日期');
 const dates=[];
 for(let date=start;date<=rule.end;date=offset(date,1)){
  if(repeatMatches(rule,date))dates.push(date)
 }
 return dates
}

// 旧备份只有分组编号。完整复现原日期才采用推断规则，否则原样保留每一次。
function existingRule(group){
 const dates=group.map(t=>t.date),anchor=dates[0],end=dates.at(-1);
 const keep={repeat:'keep',anchor,end};
 if(dates.length<2||end>offset(anchor,365))return keep;
 const gap=dayDistance(anchor,dates[1])-1,months=monthDistance(anchor,dates[1]);
 const days=[...new Set(dates.map(weekday))].sort();
 const candidates=[{repeat:'daily'},{repeat:'weekly'}];
 if(months>0)candidates.push({repeat:'monthly',months});
 if(days.length===5)candidates.push({repeat:'weekday'});
 if(gap>0)candidates.push({repeat:'interval',gap});
 if(dates.length>days.length)candidates.push({repeat:'custom',days});
 for(const candidate of candidates){
  const rule={...candidate,anchor,end};
  if(repeatDates(rule,anchor).join()===dates.join())return rule
 }
 return keep
}
function taskSchedule(t,items){
 if(!t?.series)return {group:[],rule:{repeat:'once'}};
 const group=items.filter(x=>x.series===t.series).sort(sortT);
 // 已结束的记录保留历史规则，继续安排时取最近一次生效的规则。
 const latest=group.filter(x=>pending(x)&&x.rule).at(-1);
 return {group,rule:latest?.rule||group.at(-1).rule||existingRule(group)}
}

// 移动任务时同步平移截止时间和下级日期。新增的每一次都拥有独立的子树。
function scheduledCopy(t,date,goals,fresh=false,groups=new Map()){
 const shift=dayDistance(t.date,date);
 const goal=goals.find(g=>g.id===t.goal&&inPeriod(date,g.period));
 const row={...t,date,goal:goal?.id||''};
 if(shift&&t.due)row.due=offset(t.due.slice(0,10),shift)+t.due.slice(10);
 if(fresh){
  Object.assign(row,{id:id(),done:false,finished:'',failedAt:'',reason:''});
  if(t.series){
   if(!groups.has(t.series))groups.set(t.series,id());
   row.series=groups.get(t.series)
  }
 }
 if(fresh||shift){
  if(t.rule)row.rule={...t.rule,anchor:offset(t.rule.anchor,shift),end:offset(t.rule.end,shift)};
  row.subs=t.subs.map(s=>scheduledCopy(s,offset(s.date,shift),goals,fresh,groups))
 }
 return row
}

// 只同步用户在本次表单里改动的字段，保留旧系列各月不同的标题、目标与备注。
function editOccurrence(source,t,v,date,goals){
 if(!source)return scheduledCopy(v,date,goals,true);
 const row=scheduledCopy(source,date,goals);
 if(source.id===t.id)Object.assign(row,{done:v.done,finished:v.finished,failedAt:v.failedAt,reason:v.reason});
 for(const key of ['title','tag','time','duration','memo','remind','channel','lead']){
  if(v[key]!==t[key])row[key]=v[key]
 }
 if(JSON.stringify(v.labels)!==JSON.stringify(t.labels))row.labels=v.labels;
 if(v.due!==t.due)row.due=v.due?offset(v.due.slice(0,10),dayDistance(v.date,date))+v.due.slice(10):'';
 if(v.goal!==t.goal&&(!v.goal||goals.some(g=>g.id===v.goal&&inPeriod(date,g.period))))row.goal=v.goal;
 if(!row.time)row.duration=0;
 if(row.remind==='start'&&!row.time||row.remind==='due'&&!row.due)row.remind='';
 const additions=v.subs.slice(t.subs.length);
 if(additions.length)row.subs=row.subs.concat(additions.map(s=>scheduledCopy(s,date,goals,true)));
 return row
}

function formRule(f,days,original,start){
 const rule={repeat:f.repeat,anchor:start,end:f.end};
 if(f.repeat==='interval')rule.gap=Number(f.gap);
 if(f.repeat==='monthly')rule.months=Number(f.months);
 if(f.repeat==='custom')rule.days=days;
 if(f.repeat===original.repeat){
  rule.anchor=original.anchor;
  if(f.repeat==='keep')rule.end=original.end
 }
 return rule
}
function samePattern(a,b){
 return a.repeat===b.repeat&&a.gap===b.gap&&a.months===b.months&&String(a.days)===String(b.days)
}

// 先算出变更清单，用户确认后由 change 一次写入，整个过程不改动原数据。
function planSchedule(t,v,f,days,{group,rule:original},goals=data.goals){
 const single=()=>({remove:[],rows:[{...v,id:t?.id||id(),series:t?.series||''}]});
 if(!t?.series&&f.repeat==='once')return single();
 if(!t?.series&&!pending(v))throw Error('请先将本次恢复为待办，再设置重复');
 const targets=group.filter(x=>pending(x)&&(f.range==='all'||x.date>=t.date));
 const start=f.range==='all'&&targets.length&&t.date===v.date?targets[0].date:v.date;
 const rule=formRule(f,days,original,start);
 if(rule.repeat==='custom'&&!days.length)throw Error('请至少选择一个星期');
 const same=samePattern(rule,original);
 if(f.range==='one'){
  if(!same||rule.end!==original.end)throw Error('修改重复规则时，请选择本次及以后或全部未完成任务');
  const plan=single();
  // 旧版单次改期后，仍能按原频率继续延长，避免把例外日期当成新规则。
  if(t.date!==v.date&&original.repeat!=='keep')plan.rows[0].rule=original;
  return plan
 }
 if(t?.series&&(v.done!==t.done||v.failedAt!==t.failedAt||v.reason!==t.reason))throw Error('任务状态仅适用于本次，请单独保存状态');
 if(f.repeat==='once'){
  const rows=pending(t)?[{...v,series:'',rule:undefined}]:[];
  return {rows,remove:targets.filter(x=>x.id!==t.id)}
 }
 const movedDate=t&&t.date!==v.date;
 if(movedDate&&f.range==='all'&&targets[0]?.date!==t.date)throw Error('要移动整组日期，请从首个待办任务开始修改');
 if(movedDate&&rule.repeat==='keep')throw Error('沿用原安排时，请选择仅本次来移动日期');
 const rebuild=!same||movedDate;
 if(rebuild)rule.anchor=start;
 const blocked=new Set(group.filter(x=>!pending(x)||f.range!=='all'&&x.date<t.date).map(x=>x.date));
 let dates;
 if(!rebuild&&rule.end===original.end){
  dates=targets.map(x=>x.date)
 }else if(!rebuild){
  // 只延长期限时，仅补末尾，用户跳过、删除或单独移动的日期不重新生成。
  dates=targets.filter(x=>x.date<=rule.end).map(x=>x.date);
  const extra=repeatDates(rule,start).filter(d=>d>original.end&&!blocked.has(d)&&!dates.includes(d));
  dates.push(...extra)
 }else{
  dates=repeatDates(rule,start).filter(d=>!blocked.has(d))
 }
 if(!dates.length)throw Error('所选范围内没有待办日期，请检查星期和日期');
 const series=t?.series||id(),pool=t?.series?targets:t?[t]:[];
 // 同日优先保留原编号，改期的任务再按顺序复用，避免覆盖同日的独立修改。
 const spare=pool.slice();
 const sources=dates.map(date=>{
  const i=spare.findIndex(x=>x.date===date);
  return i<0?null:spare.splice(i,1)[0]
 });
 const rows=dates.map((date,i)=>{
  const source=sources[i]||spare.shift();
  const row=editOccurrence(source,t,v,date,goals);
  row.series=series;
  if(rule.repeat!=='keep'&&(rebuild||rule.end!==original.end||!source?.rule))row.rule=rule;
  return row
 });
 return {rows,remove:spare}
}

function applySchedule(items,{rows,remove}){
 const replacements=new Map(rows.map(x=>[x.id,x]));
 const removed=new Set(remove.map(x=>x.id));
 for(let i=items.length-1;i>=0;i--){
  const key=items[i].id;
  if(removed.has(key))items.splice(i,1);
  else if(replacements.has(key)){
   items[i]=replacements.get(key);
   replacements.delete(key)
  }
 }
 items.push(...replacements.values())
}

function scheduleFields({group,rule},date){
 const options=repeatOptions.slice();
 if(group.length)options[0]=['once','取消重复'];
 if(rule.repeat==='keep')options.unshift(['keep','沿用原安排']);
 const days=[...zhDays].map((d,i)=>`<label class="daypick"><input type="checkbox" name="days" value="${i}" ${rule.days?.includes(i)?'checked':''}><span>${d}</span></label>`).join('');
 return `<div class="repeatFields">
  ${select('重复','repeat',options,rule.repeat)}
  <div id="repeatbox" hidden>
   ${field('间隔天数','gap',rule.gap??1,'number','min="0" max="365" step="1" inputmode="numeric"')}
   ${select('重复间隔','months',Array.from({length:12},(_,i)=>[String(i+1),i?'每 '+(i+1)+' 个月':'每月']),String(rule.months||1))}
   <div id="days" hidden>${days}</div>
   ${field('重复至（含当天）','end',rule.end||offset(date,27),'date','max="2200-12-31"')}
  </div>
  ${group.length?select('修改范围','range',repeatScopes,'one'):''}
  <p class="hint" id="scheduleHint" aria-live="polite"></p>
 </div>`
}

function bindSchedule(editor,t,{group,rule}){
 const form=editor.elements,box=$('#repeatbox'),range=form.range;
 const hint=$('#scheduleHint');
 function preview(){
  const repeat=form.repeat.value,active=!['once','keep'].includes(repeat);
  box.hidden=form.end.disabled=!active;
  form.end.required=active;
  for(const [input,type] of [[form.gap,'interval'],[form.months,'monthly']]){
   input.parentElement.hidden=input.disabled=repeat!==type;
   input.required=!input.disabled
  }
  $('#days').hidden=repeat!=='custom';
  const fd=new FormData(editor),f=Object.fromEntries(fd),days=fd.getAll('days').map(Number);
  if(!f.date)return;
  if(range){
   const changed=!samePattern(formRule(f,days,rule,f.date),rule)||active&&f.end!==rule.end;
   if(changed&&range.value==='one')range.value='future';
   range.options[0].disabled=changed
  }
  const all=range?.value==='all',start=all&&t.date===f.date?group.find(pending)?.date||f.date:f.date;
  const scope=range&&range.value!=='one'?'已完成和失败的记录保留。':'';
  if(!active){
   hint.textContent=repeat==='keep'?'保留各次原有日期。选择新的重复方式可重新排期。'+scope:
    range?(pending(t)?'本次保留为普通任务。':'')+'移除范围内其余待办。'+scope:'';
   return
  }
  if(!f.end||f.end<start||f.end>offset(start,365)){hint.textContent='请选择起始日起一年内的结束日期。';return}
  if(repeat==='custom'&&!days.length){hint.textContent='请选择重复的星期。';return}
  const next=formRule(f,days,rule,start);
  if(!samePattern(next,rule)||t&&t.date!==f.date)next.anchor=start;
  const unchanged=group.length&&samePattern(next,rule)&&next.end===rule.end&&f.date===t.date;
  const dates=unchanged?group.filter(x=>pending(x)&&x.date>=start).map(x=>x.date):repeatDates(next,start);
  const examples=dates.slice(0,3).map(dateName);
  const label=repeat==='weekly'?'每周'+zhDays[weekday(next.anchor)]:repeat==='monthly'?+next.anchor.slice(-2)+' 日，短月取月末':'';
  hint.textContent=[label,examples.join('、')||'范围内没有安排'].filter(Boolean).join(' · ')+(scope?'。'+scope:'')
 }
 editor.querySelector('.repeatFields').onchange=preview;
 form.gap.oninput=preview;
 form.date.addEventListener('change',()=>{
  if(!group.length&&form.date.value)form.end.value=offset(form.date.value,27);
  preview()
 });
 preview()
}
