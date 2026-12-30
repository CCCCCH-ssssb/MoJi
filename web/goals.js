'use strict';
const aggregates=g=>['children','sum'].includes(g.mode);
const numericGoal=g=>['number','sum'].includes(g.mode);
const directGoals=g=>data.goals.filter(h=>h.parent===g.id);
const directTasks=g=>data.tasks.filter(t=>t.goal===g.id);

// 严格按月、季、年逐级放宽周期，单一父节点天然避免循环和重复汇总。
function canParent(period,parent){
 if(period.length===4)return false;
 return parent===period.slice(0,4)||!isQuarter(period)&&parent===quarterOf(period)
}
// 同一习惯通过下级汇入后，不再允许直接挂到它的上级。
function repeatedHabit(goals){
 const byId=new Map(goals.map(g=>[g.id,g]));
 for(const g of goals){
  const ids=[...(g.habitIds||[])];
  if(g.source?.includes(':'))ids.push(g.source.split(':')[1]);
  if(!ids.length)continue;
  let parent=byId.get(g.parent);
  while(parent&&parent.mode!=='number'){
   if(ids.some(k=>parent.habitIds?.includes(k)))return true;
   parent=byId.get(parent.parent)
  }
 }
 return false
}
function validGoals(d,unique,pk){
 const byId=new Map(d.goals.map(g=>[g.id,g]));
 return d.goals.every(g=>{
  if(!unique(g.id)||![g.title,g.memo,g.period,g.unit,g.parent].every(x=>typeof x==='string'))return false;
  if(!pk(g.period)&&!isQuarter(g.period)||!Number.isInteger(g.c)||!colors[g.c])return false;
  if(!Number.isFinite(g.target)||g.target<=0||!Number.isFinite(g.value)||g.value<0)return false;
  if(!['tasks','number','children','sum'].includes(g.mode)||aggregates(g)&&g.period.length!==4&&!isQuarter(g.period))return false;
  const parent=byId.get(g.parent);
  if(g.parent&&(!parent||!canParent(g.period,parent.period)))return false;
  if(parent?.mode==='sum'&&(!numericGoal(g)||parent.unit!==g.unit))return false;
  const ids=g.habitIds??[];
  return Array.isArray(ids)&&new Set(ids).size===ids.length&&ids.every(k=>g.mode==='tasks'&&d.habits.some(h=>h.id===k))
 })&&!repeatedHabit(d.goals)
}
// 按周期末归属，跨月的一周只结算一次。暂停的整段周期不进入分母。
function habitContribution(h,g){
 const [start,end]=periodBounds(g.period);
 const from=spanFor(h,start)[0],to=h.end&&h.end<end?h.end:end;
 const periods=historyOf(h,from,to).filter(r=>{
  const last=spanFor(h,r.date)[1],due=h.end&&h.end<last?h.end:last;
  return due>=start&&due<=end
 });
 const hits=periods.filter(r=>r.ok).length;
 return {hits,count:periods.length,ratio:periods.length?hits/periods.length:0}
}
function goalResult(value,target){
 const fraction=target?Math.min(1,value/target):0;
 const percent=fraction>=1?100:Math.min(99,Math.round(100*fraction));
 return [value,target,percent]
}
function progress(g){
 if(g.mode==='number')return g.source?sourcedProgress(g):goalResult(g.value,g.target);
 const children=directGoals(g).map(progress);
 if(g.mode==='sum')return goalResult(round2(children.reduce((n,[v])=>n+v,0)),g.target);
 if(g.mode==='children')return stats(children.map(([, ,percent])=>({done:percent===100})));
 const tasks=directTasks(g);
 const habits=(g.habitIds||[]).map(k=>habitContribution(habitBy(k),g)).filter(r=>r.count);
 // 传递未取整的分数，防止多级四舍五入令未达成的目标提前变为 100%。
 const score=tasks.filter(t=>t.done).length+habits.reduce((n,r)=>n+r.ratio,0)+
  children.reduce((n,[v,t])=>n+(t?Math.min(1,v/t):0),0);
 return goalResult(score,tasks.length+habits.length+children.length)
}
function taskGoalOptions(date){
 return [['','不关联目标'],...data.goals.filter(g=>!aggregates(g))
  .sort((a,b)=>Number(inPeriod(date,b.period))-Number(inPeriod(date,a.period))||b.period.localeCompare(a.period))
  .map(g=>[g.id,g.period+' · '+g.title])]
}
function taskGoalHint(key,parent){
 const g=data.goals.find(g=>g.id===key);
 if(!g)return '可跨年关联综合或数值目标，当前周期优先。';
 if(parent)return '子任务保留关联标记，只有主任务计入目标。';
 return g.mode==='number'?'数值目标独立计量，关联仅作标记。':'作为一项主任务计入综合进度。'
}
function linkTaskGoal(key){
 const {task,parent}=findTask(data.tasks,key);
 popup('关联目标','<p>'+esc(task.title)+'</p>'+select('目标','goal',taskGoalOptions(task.date),task.goal)+'<p id="goalhint" class="hint"></p>',
  f=>change(d=>taskBy(key,d).goal=f.goal,'关联已更新'));
 const input=$('#editor').elements.goal;
 input.onchange=()=>$('#goalhint').textContent=taskGoalHint(input.value,parent);
 input.onchange()
}
function linkHabitGoals(key){
 const h=habitBy(key);
 const goals=data.goals.filter(g=>{
  const [a,b]=periodBounds(g.period);
  return g.mode==='tasks'&&(g.habitIds?.includes(key)||h.start<=b&&(!h.end||h.end>=a))
 });
 popup('关联目标','<p>'+esc(h.title)+'</p><p class="hint">综合目标按习惯达标周期数占比计算，跨期按周期末归属。累计次数或时长可在数值目标中选取数据来源。</p>'+
  (goals.map(g=>`<label class="switch"><span>${g.period} · ${esc(g.title)}</span><input type="checkbox" name="goals" value="${g.id}" ${g.habitIds?.includes(key)?'checked':''}></label>`).join('')||empty('暂无同期综合目标','target')),
  goals.length?(_,fd)=>change(d=>{
   const selected=new Set(fd.getAll('goals'));
   for(const g of d.goals){
    if(selected.has(g.id)){
     if(!g.habitIds?.includes(key))(g.habitIds??=[]).push(key)
    }else if(g.habitIds)g.habitIds=g.habitIds.filter(k=>k!==key)
   }
   if(repeatedHabit(d.goals))throw Error('该习惯已通过下级目标汇入，请取消重复的上级关联');
  },'关联已更新'):null)
}
function habitSource(g){
 return g.source?.includes(':')?habitBy(g.source.split(':')[1]):null
}
function inheritedHabits(g){
 if(g.mode==='number')return [];
 return directGoals(g).flatMap(child=>{
  const n=(child.habitIds?.length||0)+(habitSource(child)?1:0);
  return [...(n?[{child,n}]:[]),...inheritedHabits(child)]
 })
}
function goalHabitBadge(g){
 const source=habitSource(g),direct=g.habitIds?.length||0;
 const indirect=inheritedHabits(g).reduce((sum,x)=>sum+x.n,0);
 const text=source?'来自 · '+source.title:direct?'关联习惯 · '+direct:aggregates(g)?'':'＋ 关联习惯';
 const tags=[text,indirect?'下级贡献 · '+indirect:''].filter(Boolean);
 return tags.length?btn('manageHabits',esc(tags.join('  /  ')),'','goalHabitBadge',g.id):''
}
function manageGoalHabits(key){
 const g=data.goals.find(x=>x.id===key);
 const [start,end]=periodBounds(g.period);
 const indirect=inheritedHabits(g).map(({child,n})=>
  btn('manageHabits',`<span>${child.period} · ${esc(child.title)}<small>下级贡献 · ${n} 个习惯</small></span>${ic('right')}`,'','habitReview',child.id)).join('');
 const intro=`<p class="hint">${g.period} · ${esc(g.title)}</p>`;
 if(aggregates(g))return popup('下级习惯',intro+indirect);
 const available=h=>h.start<=end&&(!h.end||h.end>=start);
 if(g.mode==='number'){
  const [amount]=progress(g);
  const options=goalSources().filter(([k])=>!k.includes(':')||k===g.source||available(habitBy(k.split(':')[1])));
  popup('统计来源',intro+select('选择来源','source',options,g.source||'')+
   `<p class="hint">本期 ${amount} / ${g.target} ${esc(g.unit)}。切换为手动会保留当前进度，更换来源将重新统计。打卡记录不受影响。</p>`,
   f=>change(d=>{
    const item=d.goals.find(x=>x.id===key);
    if(!f.source)item.value=amount;
    else item.unit=sourceUnit(f.source);
    item.source=f.source;
    if(repeatedHabit(d.goals))throw Error('该习惯已关联上级目标');
    if(d.goals.some(p=>p.id===g.parent&&p.mode==='sum'&&p.unit!==item.unit))throw Error('请选择与上级目标单位一致的来源')
   },'统计方式已更新',()=>manageGoalHabits(key)));
  return
 }
 const selected=new Set(g.habitIds||[]);
 const rows=data.habits.filter(h=>available(h)||selected.has(h.id)).sort((a,b)=>selected.has(b.id)-selected.has(a.id)).map(h=>{
  const {hits,count}=habitContribution(h,g);
  return `<label class="switch"><span>${esc(h.title)}<small class="habitCaption">${cycles[h.cycle]} ${esc(habitTarget(h))} · 达标 ${hits} / ${count}</small></span>
   <input type="checkbox" name="links" value="${esc(h.id)}" ${selected.has(h.id)?'checked':''}></label>`
 }).join('');
 popup('关联习惯',intro+(rows||empty('暂无同期习惯','target'))+
  '<p class="hint">按本期达标比例计入进度。取消勾选只解除当前目标的关联。</p>'+indirect,
  rows?(_,fd)=>change(d=>{
   d.goals.find(x=>x.id===key).habitIds=fd.getAll('links');
   if(repeatedHabit(d.goals))throw Error('习惯已通过上下级目标计入，不能重复关联')
  },'关联已更新',()=>manageGoalHabits(key)):null)
}
function showGoalLinks(key){
 const g=data.goals.find(x=>x.id===key);
 const children=directGoals(g),tasks=directTasks(g);
 const habits=(g.habitIds||[]).map(k=>{
  const h=habitBy(k),r=habitContribution(h,g);
  return btn('manageHabits',`<span>${esc(h.title)}<small>习惯 · ${cycles[h.cycle]}</small></span><b>${r.count?r.hits+' / '+r.count:'暂无周期'}</b>`,'','habitReview',key)
 }).join('');
 const addMonth=g.period.length===4||isQuarter(g.period);
 popup(esc(g.title),'<p class="hint">'+(g.mode==='sum'?'累计下级目标的实际数值':g.mode==='children'?'统计完全达成的下级目标':'每个直属主任务、习惯和下级目标各占一份')+'</p>'+
  btn('manageHabits','管理关联习惯','pen','addline',key)+children.map(h=>goalRow(h,true)).join('')+habits+tasks.sort(sortT).map(t=>taskRow(t,true)).join('')+
  (g.mode==='tasks'?btn('linkTask','添加关联任务','plus','addline',key):'')+
  (addMonth?btn('child','添加月度目标','plus','addline',key+':month'):'')+
  (g.period.length===4?btn('child','添加季度目标','plus','addline',key+':quarter'):''))
}

function goalForm(g=null,kind=scope,parentId=''){
 if(kind==='all')kind='year';
 const year=g?g.period.length===4:kind==='year',quarter=g?isQuarter(g.period):kind==='quarter';
 const period=g?.period||(year?panelMonth.slice(0,4):quarter?quarterOf(panelMonth):panelMonth);
 const modes=[['tasks','综合 · 主任务、习惯与下级目标'],['number','数值 · 手动或自动统计']];
 if(year||quarter)modes.push(['children','按下级目标达成率'],['sum','累加下级目标实际数值']);
 const parents=m=>[['','不关联'],...data.goals.filter(x=>canParent(m,x.period)).map(x=>[x.id,x.period+' · '+x.title])];
 popup(g?'编辑目标':year?'新建年度目标':quarter?'新建季度目标':'新建月度目标',field('目标名称','title',g?.title,'text','required maxlength="100" placeholder="想达成什么？" autofocus')+
 (quarter?select('季度','period',[1,2,3,4].map(n=>[period.slice(0,4)+'-Q'+n,period.slice(0,4)+' 年 · 第 '+n+' 季度']).filter(([k])=>!g||k===period),period):field(year?'年份':'月份','period',period,year?'number':'month',g?'readonly':year?'required min="1900" max="2200"':'required min="1900-01" max="2200-12"'))+
 (!year?select(quarter?'所属年度目标':'上级目标 · 季度或年度','parent',parents(period),g?.parent||parentId)+'<p class="hint" id="parentHint"></p>':'')+
 select('进度方式','mode',modes,g?.mode||'tasks')+'<div id="numbers">'+select("数据来源","source",goalSources(),g?.source||"")+'<div class="pair">'+field('目标值','target',g?.target||10,'number','min="0.01" step="0.01" max="1000000000"')+field('当前值','value',g?.source?progress(g)[0]:g?.value||0,'number','min="0" step="0.01" max="1000000000"')+'</div>'+field('单位','unit',g?.unit||'次','text','maxlength="12"')+'</div><p class="hint" id="modehint"></p>'+
 '<div><span class="label">颜色</span><div class="swatches">'+colors.map((c,i)=>'<label><input type="radio" name="c" value="'+i+'" '+(i===(g?.c??0)?'checked':'')+'><span style="background:'+c+'">'+ic('check',16)+'</span></label>').join('')+'</div></div>'+area('说明','memo',g?.memo||'','可选，例如完成标准'),async f=>{
 const next={...g,id:g?.id||id(),title:validateTitle(f.title),period:f.period,source:f.mode==='number'?f.source:'',parent:f.parent||'',target:Number(f.target)||10,value:Number(f.value??g?.value)||0,mode:f.mode,unit:f.unit||'次',c:Number(f.c),memo:f.memo};
 const children=directGoals(next);
 if(repeatedHabit([...data.goals.filter(h=>h.id!==next.id),next]))throw Error('请先解除上下级目标重复关联的习惯');
 if(next.mode==='sum'&&children.some(h=>!numericGoal(h)||h.unit!==next.unit))throw Error('请先将下级目标设为同单位的数值或累计目标');
 if(next.mode!=='tasks'&&next.habitIds?.length)throw Error('请先在关联内容中移除习惯');
 if(aggregates(next)&&[...taskTree(data.tasks)].some(({task})=>task.goal===next.id))throw Error('请先解除直接关联的任务');
 await change(d=>{
  if(g)Object.assign(d.goals.find(x=>x.id===g.id),next);
  else d.goals.push(next)
 },'目标已保存',()=>{
  // 季度未切换时保留正在浏览的月份。
  if(year)panelMonth=next.period+panelMonth.slice(4);
  else if(!quarter)panelMonth=next.period;
  else if(quarterOf(panelMonth)!==next.period)panelMonth=mon(periodBounds(next.period)[0]);
  if(scope==='all')closedPeriods.delete(next.period);
  else scope=year?'year':quarter?'quarter':'month';
  page='goal'
 });
 },'保存',g?btn('delGoal','删除','','danger',g.id):'');
 const form=$('#editor').elements;
 const show=()=>{
  const parent=data.goals.find(h=>h.id===form.parent?.value);
  const grouped=parent?.mode==='sum';
  for(const option of form.mode.options)option.disabled=grouped&&!['number','sum'].includes(option.value);
  if(grouped){
   if(!['number','sum'].includes(form.mode.value))form.mode.value='number';
   form.unit.value=parent.unit;
   if(form.source.value&&sourceUnit(form.source.value)!==parent.unit)form.source.value=''
  }
  if(!year){
   const annual=data.goals.find(x=>x.id===parent?.parent);
   $('#parentHint').textContent=parent?(parent.mode==='number'?'上级按独立数值统计，关联仅用于归类。':annual?'通过本季度汇入「'+annual.title+'」。':'只计入所选上级目标一次。'):''
  }
  const mode=form.mode.value,numeric=mode==='number'||mode==='sum';
  $('#numbers').hidden=!numeric;
  form.unit.disabled=form.target.disabled=!numeric;
  form.source.parentElement.hidden=form.source.disabled=mode!=='number';
  for(const option of form.source.options)option.disabled=!!(grouped&&option.value&&sourceUnit(option.value)!==parent.unit);
  const auto=mode==='number'&&form.source.value;
  form.value.parentElement.hidden=form.value.disabled=mode!=='number'||!!auto;
  form.unit.readOnly=grouped||!!auto;
  if(auto)form.unit.value=sourceUnit(auto);

  form.target.required=numeric;
  form.unit.required=numeric;
  $('#modehint').textContent={
   tasks:'直属主任务、习惯与下级目标各占一份，按进度取平均。子任务不计入。',
   children:'完全达成的下级目标数 ÷ 直属下级目标数。',
   sum:'只累加直属下级目标的实际值，单位须一致，超额部分也计入。',
   number:auto?'自动统计本期实际记录，修改原始记录会同步更新。':'用「＋」累加进度，也可以直接修改当前值。'
  }[mode];
 };
 if(!year){
  form.period.onchange=()=>{const old=form.parent.value;form.parent.innerHTML=parents(form.period.value).map(([k,l])=>'<option value="'+k+'" '+(k===old?'selected':'')+'>'+esc(l)+'</option>').join('');show()};
  form.parent.onchange=show;
 }
 form.source.onchange=form.mode.onchange=show;show();
}
