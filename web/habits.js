'use strict';
const cycles={day:'每天',week:'每周',month:'每月',year:'每年'};
const sports={exercise:'全部运动',aerobic:'有氧',strength:'力量 / 无氧',swim:'游泳'};
const habitTypes={check:'打卡 · 每日一次',count:'累计 · 次数或时长',value:'测量 · 最新数值',clock:'限时打卡 · 每日截止'};
const timeBased=h=>h.source==='clock'||h.source==='sleep';
const isSport=k=>Object.hasOwn(sports,k);
const typeFor=h=>h.source==='sleep'?'clock':isSport(h.source)?'count':h.source;
// A pre-dawn deadline (e.g. 01:30) also accepts check-ins the evening before.
function clockOK(value,target){return target<360?value>=720||value<=target:value<=target}
const habitBy=k=>data.habits.find(h=>h.id===k);
const isManual=h=>['check','count','value','clock'].includes(h.source);
const activeDay=(h,d)=>d>=h.start&&(!h.end||d<=h.end)&&!h.pauses.some(p=>p.from<=d&&(!p.to||d<p.to));
const round2=x=>Math.round(x*100)/100;
const nightClock=s=>(toMin(s)+720)%1440;
const dayTime=n=>hm((n+720)%1440);
function periodBounds(k){
 if(isQuarter(k)){const start=k.slice(0,4)+'-'+pad(+k.at(-1)*3-2)+'-01';return [start,offset(moved(start,3),-1)]}
 return k.length===4?[k+'-01-01',k+'-12-31']:[k+'-01',monthEnd(k)]
}
function spanFor(h,d){
 if(h.cycle==='day')return [d,d];
 if(h.cycle==='week'){const a=startWeek(d);return [a,offset(a,6)]}
 return periodBounds(h.cycle==='year'?d.slice(0,4):mon(d))
}
function habitValid(d,unique,date){
 return Array.isArray(d.habits)&&Array.isArray(d.logs)&&d.habits.every(h=>h&&unique(h.id)&&typeof h.title==='string'&&h.title.trim()&&typeof h.unit==='string'&&(Object.hasOwn(habitTypes,h.source)||isSport(h.source)||h.source==='sleep')&&(!timeBased(h)||Number.isInteger(h.target)&&h.target<1440&&h.cycle==='day')&&Object.hasOwn(cycles,h.cycle)&&['min','max','range'].includes(h.rule)&&Number.isFinite(h.target)&&h.target>=0&&(h.rule!=='range'||Number.isFinite(h.upper)&&h.upper>=h.target)&&date(h.start)&&(!h.end||date(h.end)&&h.end>=h.start)&&(!h.remind||/^([01]\d|2[0-3]):[0-5]\d$/.test(h.remind))&&Array.isArray(h.pauses)&&h.pauses.every(p=>date(p.from)&&(!p.to||date(p.to)&&p.from<=p.to)))&&
 d.logs.every(r=>r&&unique(r.id)&&date(r.date)&&Number.isFinite(r.value)&&(r.memo==null||typeof r.memo==='string')&&d.habits.some(h=>h.id===r.habit&&r.value>=0&&isManual(h)&&(h.source!=='clock'||Number.isInteger(r.value)&&r.value<1440)))&&
 d.goals.every(g=>!g.source||g.mode==='number'&&(Object.hasOwn(sports,g.source)||d.habits.some(h=>['ok:'+h.id,'sum:'+h.id].includes(g.source))))
}
function sportType(r){
 if(r.sport&&r.sport!=='auto')return r.sport;
 if(/游泳|蛙泳|自由泳|蝶泳|仰泳/.test(r.title))return 'swim';
 if(/力量|举铁|撸铁|卧推|无氧|深蹲|硬拉|俯卧撑|哑铃|杠铃|引体/.test(r.title))return 'strength';
 return /有氧|跑|快走|骑行|爬坡|跳绳|单车|椭圆机|爬山/.test(r.title)?'aerobic':'other'
}
function exerciseRows(source){
 return data.health.filter(r=>r.kind==='exercise'&&(source==='exercise'||sportType(r)===source||source==='aerobic'&&sportType(r)==='swim'))
}
function habitRows(h){
 const a=isManual(h)?data.logs.filter(r=>r.habit===h.id):h.source==='sleep'?data.sleep.map(s=>({date:s.date,value:nightClock(s.start.slice(-5)),id:s.date})):exerciseRows(h.source).map(r=>({id:r.id,date:r.at.slice(0,10),value:1,title:r.title}));
 return a.filter(r=>activeDay(h,r.date)).sort((a,b)=>a.date.localeCompare(b.date))
}
// 累计量会继续增加。下限可以提前达标，上限和区间只能提前超限。
// 截止日仍可记录，次日按已有记录结算，未记录和明确记录 0 保持区分。
function habitStat(h,a,b,rows=habitRows(h),asOf=today()){
 const count=h.source==='count';
 const cutoff=count&&a<=asOf&&b>asOf?asOf:b;
 const list=rows.filter(r=>r.date>=a&&r.date<=cutoff);
 const value=!list.length?null:['sleep','clock','value'].includes(h.source)?list.at(-1).value:round2(list.reduce((s,r)=>s+r.value,0));
 const bounded=count&&h.rule!=='min';
 const over=bounded&&value!==null&&value>(h.rule==='max'?h.target:h.upper);
 // 回顾页面可能只展示半周或半月，结算仍按完整周期和习惯结束日中较早的一天。
 const end=count?spanFor(h,a)[1]:b;
 const due=h.end&&h.end<end?h.end:end;
 const pending=count&&value!==null&&!over&&asOf<=due&&(bounded||value<h.target||a>asOf);
 const ok=value!==null&&!pending&&(h.source==='clock'?clockOK(value,h.target):h.rule==='min'?value>=h.target:h.rule==='max'?value<=h.target:value>=h.target&&value<=h.upper);
 return {value,ok,list,over,pending}
}
// 详情和今日列表使用同一份状态，避免把未结束的周期标为失败。
function habitResult(h,s){
 if(s.over)return '已超限';
 if(s.ok)return '已达标';
 if(s.value===null)return '待记录';
 if(s.pending)return h.rule!=='max'&&s.value<h.target?'累计中':'待结算';
 return '未达标'
}
// 目标和复盘共用周期归属，跨月的一周只在其截止日所在区间结算一次。
function periodsDue(h,start,end){
 const from=spanFor(h,start)[0];
 return historyOf(h,from,end).filter(r=>{
  const last=spanFor(h,r.date)[1],due=h.end&&h.end<last?h.end:last;
  return due>=start&&due<=end
 })
}
function historyOf(h,from,to){
 const rows=habitRows(h),out=[],asOf=today();
 let d=h.start>from?h.start:from;
 const stop=h.end&&h.end<to?h.end:to;
 while(d<=stop){
  const end=spanFor(h,d)[1],b=end<stop?end:stop;
  if(activeDay(h,d))out.push({date:d,...habitStat(h,d,b,rows,asOf)});
  else {const p=h.pauses.find(p=>p.from<=d&&(!p.to||d<p.to));if(!p?.to)break;if(p.to<=b){d=p.to;continue}}
  d=offset(b,1)
 }
 return out
}
function goalSources(){
 return [['','手动记录'],...Object.entries(sports).map(([k,t])=>[k,t+'次数']),...data.habits.flatMap(h=>[
  ['ok:'+h.id,h.title+' · 达标周期数'],...(['count','check'].includes(h.source)?[['sum:'+h.id,h.title+' · 累计数值']]:[])])]
}
function sourceUnit(k){const [mode,id]=k.split(':');return mode==='ok'?cycles[habitBy(id).cycle].slice(1):mode==='sum'?habitBy(id).unit:'次'}
function sourcedProgress(g){
 const [a,b]=periodBounds(g.period),[mode,id]=g.source.split(':'),h=habitBy(id);
 const total=!h?exerciseRows(mode).filter(r=>inPeriod(r.at,g.period)).length:mode==='sum'?round2(habitRows(h).filter(r=>r.date>=a&&r.date<=b).reduce((s,r)=>s+r.value,0)):habitContribution(h,g).hits;
 return goalResult(total,g.target)
}
function reviewHabits(k){
 const [a,b]=periodBounds(k),end=b<today()?b:today();
 const rows=data.habits.map(h=>{
  const seq=periodsDue(h,a,b).filter(s=>s.date<=end);if(!seq.length)return '';
  const hits=seq.filter(s=>s.ok).length,n=seq.filter(s=>s.value!==null).length;
  const waiting=seq.filter(s=>s.pending).length;
  const detail=cycles[h.cycle]+' · 未记录 '+(seq.length-n)+(waiting?' · 待结算 '+waiting:'');
  const score=n>waiting?'达标 '+hits+' / '+(n-waiting):waiting?'待结算':'未记录';
  return btn('habitDetail','<span>'+esc(h.title)+'<small>'+detail+'</small></span><b>'+score+'</b>','','habitReview',h.id+':'+end)
 }).join('');
 return rows?'<section class="card"><h2>习惯回顾</h2>'+rows+'</section>':''
}
function goalReflections(k){
 const rows=data.goals.filter(g=>g.period===k).map(g=>btn('reflect','<span>'+esc(g.title)+'<small>'+esc(g.reflection||'写下这项目标的复盘')+'</small></span><b>'+progress(g)[2]+'%</b>','','habitReview',g.id)).join('');
 return rows?'<section class="card"><h2>目标回顾</h2>'+rows+'</section>':''
}

const numberOpts='required min="0" max="100000000" step="0.01" inputmode="decimal"';
function habitForm(h){
 const start=h?.start||healthDay||today();
 popup(h?'编辑习惯':'新建习惯',
 field('习惯名称','title',h?.title||'','text','maxlength="60" required placeholder="例如：每周有氧"')+
 select('记录方式','source',Object.entries(habitTypes),h?typeFor(h):'check')+
 select('数据来源','feed',[['manual','手动记录'],...(h&&isSport(h.source)?[[h.source,'原运动同步 · '+sports[h.source]]]:[]),['sleep','从睡眠同步 · 入睡时间']],h&&!isManual(h)?h.source:'manual')+
 '<div class="pair">'+select('频率','cycle',Object.entries(cycles),h?.cycle||'day')+select('达标条件','rule',[['min','至少'],['max','不超过'],['range','介于']],h?.rule||'min')+'</div>'+
 field('每日截止时间','bed',h?.source==='sleep'?dayTime(h.target):h?.source==='clock'?hm(h.target):'01:30','time')+
 '<div class="pair">'+field('目标值','target',h?.target??1,'number',numberOpts)+field('上限','upper',h?.upper??'','number',numberOpts)+field('单位','unit',h?.unit||'次','text','required maxlength="10"')+'</div>'+
 '<p class="hint" id="habitHelp"></p><div class="pair">'+field('开始','start',start,'date','required')+field('结束（可选）','end',h?.end||'','date')+'</div>'+
 '<label class="switch" id="noteOption">打卡时写一句话<input type="checkbox" name="withNote" '+(h?.withNote?'checked':'')+'></label>'+
 field('尚未达标时每天提醒（可选）','remind',h?.remind||'','time'),f=>{
  const src=f.feed&&f.feed!=='manual'?f.feed:f.source,clock=['sleep','clock'].includes(src),manual=['value','count'].includes(src);
  const item={id:h?.id||id(),title:validateTitle(f.title),withNote:src==='check'&&!!f.withNote,source:src,cycle:clock?'day':f.cycle,rule:clock?'max':manual?f.rule:'min',target:clock?(src==='clock'?toMin(f.bed):nightClock(f.bed)):+f.target,upper:Number(f.upper||0),unit:clock?'':manual?validateTitle(f.unit):'次',start:f.start,end:f.end,pauses:h?.pauses||[],remind:f.remind};
  if(item.rule==='range'&&item.upper<item.target)throw Error('上限应不小于目标值');
  if(item.source==='check'&&(!Number.isInteger(item.target)||item.cycle==='day'&&item.target!==1))throw Error('单次打卡按整数天计算，每天多次请用累计');
  if(item.rule==='min'&&item.target<=0)throw Error('请填写大于 0 的目标值');
  if(f.end&&f.end<f.start)throw Error('请检查起止日期');
  if(h&&data.goals.some(g=>g.source==='sum:'+h.id&&h.unit!==item.unit||g.source==='ok:'+h.id&&h.cycle!==item.cycle))throw Error('请先解除依赖原单位或周期的目标');
  return change(d=>{if(h)Object.assign(d.habits.find(r=>r.id===h.id),item);else d.habits.push(item)},'习惯已保存')
 },'保存',h?btn('delHabit','删除','','danger',h.id):'');
 const e=$('#editor').elements;
 const show=()=>{
  const src=e.source.value,clock=src==='clock',allowFeed=clock||!!h&&isSport(h.source);
  e.feed.disabled=e.feed.parentElement.hidden=!allowFeed;
  for(const option of e.feed.options){
   option.hidden=option.value!=='manual'&&!(clock?option.value==='sleep':src==='count'&&isSport(option.value));
   option.disabled=option.hidden||!!h&&!option.selected
  }
  const auto=allowFeed&&e.feed.value!=='manual',manual=!auto&&['value','count'].includes(src);
  for(const [key,hidden] of Object.entries({bed:!clock,target:clock,cycle:clock,rule:!manual,unit:!manual,upper:!manual||e.rule.value!=='range'})){
   const input=e.namedItem(key);input.parentElement.hidden=input.disabled=hidden
  }
  e.bed.required=clock;$('#noteOption').hidden=src!=='check';
  const countHelp='点 ＋ 或 − 调整 1，点数值可自定义增减。'+
   (e.rule.value==='min'?'达到目标即达标。':'周期结束后结算，超过上限即超限。未记录不计为 0。');
  $('#habitHelp').textContent=auto?(clock?'读取睡眠记录，按起床日归档。':'自动同步运动次数。游泳也计入有氧。'):({check:'每天最多一次，可在详情撤销。',count:countHelp,value:'适合体重、体脂等。周期内多次测量，以最后一次判断达标。',clock:toMin(e.bed.value)<360?'按截止日归档，前一天 12:00 起至截止时刻均达标。':'每天按实际打卡时间判断，超过截止时间仍会保留记录。'})[src]
 };
 if(h)for(const o of e.source.options)o.disabled=!o.selected;
 e.source.onchange=()=>{e.feed.value='manual';show()};e.bed.onchange=e.feed.onchange=e.rule.onchange=show;show()
}
function habitNew(){
 popup('添加记录',btn('addHabit','新建习惯','check','addline')+btn('addHealth','记录健康','heart','addline'))
}
function fmtValue(h,v){return v===null?'未记录':h.source==='sleep'?dayTime(v):h.source==='clock'?hm(v):v+' '+esc(h.unit)}
function habitTarget(h){
 return timeBased(h)?fmtValue(h,h.target)+' 前':({min:'≥ ',max:'≤ ',range:''})[h.rule]+(h.rule==='range'?h.target+'–'+h.upper+' ':h.target+' ')+esc(h.unit)
}
function track(h,s){
 if(h.source==='count'&&h.rule!=='min'){
  const limit=h.rule==='max'?h.target:h.upper;
  const width=s.over?100:limit?Math.min(100,100*s.value/limit):0;
  return `<i class="segments limit${s.over?' excess':''}"><i><i style="width:${width}%"></i></i></i>`
 }
 const n=h.rule==='min'?Math.min(8,Math.ceil(h.target)):1;
 const fraction=s.ok?1:h.rule==='min'?Math.min(1,(s.value||0)/h.target):0;
 return '<i class="segments'+(s.value!==null&&!s.ok&&h.rule!=='min'?' above':'')+'">'+Array.from({length:n},(_,i)=>`<i><i style="width:${Math.max(0,Math.min(1,fraction*n-i))*100}%"></i></i>`).join('')+'</i>'
}
function quickDayFor(h){
 return (page==='habits'||healthDay===today())&&h.source==='clock'&&h.target<360&&toMin(dateTime().slice(-5))>=720?offset(today(),1):page==='habits'?today():healthDay
}
let habitFilter='all';
function habitStatus(h){
 if(h.end&&h.end<today())return 'ended';
 if(h.pauses.some(p=>!p.to))return 'paused';
 return h.start>today()?'future':'active'
}
function habitManager(){
 const filters=[['all','全部'],['active','进行中'],['future','待开始'],['paused','暂停'],['ended','结束']];
 const list=data.habits.filter(h=>habitFilter==='all'||habitStatus(h)===habitFilter);
 const rows=list.map(h=>{
  const state=habitStatus(h),running=state==='active',paused=state==='paused';
  const status=filters.find(([k])=>k===state)[1];
  const stat=running?habitStat(h,...spanFor(h,quickDayFor(h))):null;
  const summary=stat?fmtValue(h,stat.value):status;
  return `<div class="manageRow">
   ${btn('habitDetail',`<span>${esc(h.title)}<small>${cycles[h.cycle]} ${habitTarget(h)} · ${summary}</small></span>`,'','habitReview',h.id)}
   ${state!=='ended'?btn('pauseHabit',paused?'恢复':'暂停','','textbtn',h.id):''}
   ${ib('editHabit','pen','编辑 '+h.title,h.id)}</div>`
 }).join('');
 return `<section class="card"><div class="filters">${filters.map(([k,l])=>btn('habitFilter',l,'',habitFilter===k?'on':'',k)).join('')}</div>
  ${rows||empty('这里还没有习惯','heart')}</section>`
}
// 今日计数可直接增减，点数值填写任意数量。跨日或桌面刷新后重新读取当天余量。
function countRow(h,day,s){
 const key=h.id+':'+day;
 const todayValue=round2(s.list.filter(r=>r.date===day).reduce((sum,r)=>sum+r.value,0));
 const state=s.over||s.ok?habitResult(h,s):s.pending&&h.rule!=='min'?(h.cycle==='day'?'日终结算':'期末结算'):'';
 const title=cycles[h.cycle]+' '+habitTarget(h)+(state?' <em>· '+state+'</em>':'');
 const amount=fmtValue(h,s.value);
 const minus=todayValue>=1?ib('habitMinus','minus','减 1 · '+h.title,key,'hit subtract'):
  '<button type="button" class="ib hit subtract" disabled aria-label="当天不足 1">'+ic('minus',17)+'</button>';
 return `<div class="habitRow countRow">
  <button type="button" data-act="habitDetail" data-id="${esc(key)}"><span>${esc(h.title)}<small>${title}</small></span></button>
  ${minus}<button type="button" class="countAmount" data-act="habitAdjust" data-id="${esc(key)}" aria-label="自定义增减 · ${esc(h.title)}">
   <b class="${s.ok?'met':s.over?'red':''}">${amount}${track(h,s)}</b></button>
  ${ib('habitHit','plus','加 1 · '+h.title,h.id,'hit')}</div>`
}
function habitPanel(){
 const all=data.habits.filter(h=>activeDay(h,quickDayFor(h)));
 const finished=[];
 let exceeded=0;
 const rows=all.map(h=>{
  const day=quickDayFor(h),[a,b]=spanFor(h,day),s=habitStat(h,a,b),checked=h.source==='check'&&s.list.some(r=>r.date===day);
  if(h.source==='count'){
   const row=countRow(h,day,s);
   if(healthDay===today()&&(s.ok||s.over)){
    if(s.over)exceeded++;
    finished.push(row);
    return ''
   }
   return row
  }
  // 单次打卡、测量及限时记录仍沿用原来的每日收起规则。
  const loggedToday=s.list.some(r=>r.date===day);
  if(healthDay===today()&&((s.ok&&h.source!=='value')||!isSport(h.source)&&loggedToday))return '';
  const icon=checked?'check':h.source==='count'||h.source==='check'?'plus':h.source==='clock'?'clock':'pen';
  const label=checked?'撤销打卡':h.source==='count'?'加 1':h.source==='clock'?'现在打卡':'记录';
  return `<div class="habitRow"><button data-act="habitDetail" data-id="${h.id}:${day}"><span>${esc(h.title)}<small>${day!==healthDay?'明晨':cycles[h.cycle]} ${habitTarget(h)}</small></span><b class="${s.ok?'met':''}">${fmtValue(h,s.value)}${track(h,s)}</b></button>${ib('habitHit',icon,label+' · '+h.title,h.id,'hit'+(checked?' checked':''))}</div>`
 }).join('');
 const passed=finished.length-exceeded;
 const summary=[passed&&'已达标 '+passed+' 项',exceeded&&'已超限 '+exceeded+' 项'].filter(Boolean).join(' · ');
 const folded=finished.length?`<details class="finishedCounts"><summary>${summary}</summary>${finished.join('')}</details>`:'';
 const emptyState=data.habits.length?'<p class="hint">'+(all.length?'今天没有待打卡项':'当天没有待打卡的习惯')+'</p>':btn('addHabit','建立一个习惯','plus','addline');
 return `<section class="card hCard"><div class="between"><h2>${healthDay===today()?'今日':dateName(healthDay)}打卡</h2>${btn('habitAll','全部 '+data.habits.length,'settings','textbtn')}</div>${rows||(!folded?emptyState:'')}${folded}</section>`
}
const shortDay=d=>d.slice(5).replace('-','.');
const windowLabel=(a,b)=>a===b?a.replaceAll('-','.'):a.slice(0,4)===b.slice(0,4)?shortDay(a)+' – '+shortDay(b):a.slice(2).replaceAll('-','.')+' – '+b.slice(2).replaceAll('-','.');
// 从当天最后一笔起扣减，绝不借用本周其他日期的记录。
function subtractCount(key,amount=1){
 const [k,day]=key.split(':'),h=habitBy(k);
 if(!h||h.source!=='count'||!activeDay(h,day))throw Error('请重新选择习惯和日期');
 if(!(amount>0)||amount>habitStat(h,day,day).value)throw Error('请检查当天已记录的数量');
 return change(d=>{
  let left=amount;
  for(let i=d.logs.length-1;i>=0&&left>0;i--){
   const r=d.logs[i];if(r.habit!==k||r.date!==day||!r.value)continue;
   const cut=Math.min(r.value,left);r.value=round2(r.value-cut);left=round2(left-cut);
   if(!r.value)d.logs.splice(i,1)
  }
 },'已扣减 '+amount+' '+h.unit)
}
function habitHit(key,old,inline=false){
 const [k,date]=key.split(':'),h=habitBy(k),day=date||quickDayFor(h);
 if(h.source==='clock'&&!old)old=data.logs.find(r=>r.habit===k&&r.date===day);
 if(!activeDay(h,day))return toast('这天不在习惯的记录范围内');
 if(h.source==='sleep')return handlers.sleepEdit(day);
 if(!isManual(h))return healthForm(null,'exercise',day,h.source);
 const save=(value,memo='')=>change(d=>{
  if(old)Object.assign(d.logs.find(r=>r.id===old.id),{value,memo});
  else d.logs.push({habit:k,id:id(),date:day,value,memo})
 },'已记录 · '+dateName(day),date&&!trend&&!inline?()=>habitDetail(k+':'+day):null);
 if(h.source==='count'&&!date)return save(1);
 if(h.source==='count'&&!old){
  const current=habitStat(h,day,day).value;
  const allowZero=current===null&&h.rule!=='min';
  return popup(esc(h.title),'<small>'+dateName(day)+' · 当天 '+fmtValue(h,current)+'</small>'+
   '<div class="adjust"><label><input type="radio" name="op" value="plus" checked><span>＋ 增加</span></label><label><input type="radio" name="op" value="minus"><span>− 减少</span></label></div>'+
   field('数量（'+esc(h.unit)+'）','amount',1,'number',(allowZero?numberOpts:numberOpts.replace('min="0"','min="0.01"'))+' autofocus')+
   '<small>减少时从当天最近一笔开始扣减。'+(allowZero?'当天数量为零，可填 0 确认记录。':'')+'</small>',
   f=>f.op==='minus'?subtractCount(key,+f.amount):save(+f.amount))
 }
 if(h.source==='clock'){
  if(!date&&!old&&healthDay===today())return save(toMin(dateTime().slice(-5)));
  return popup(esc(h.title),field(dateName(day)+' · 打卡时间','moment',old?hm(old.value):dateTime().slice(-5),'time','required'),f=>save(toMin(f.moment)),'保存',old?btn('delLog','删除','','danger',old.id):'')
 }
 if(h.source==='check'){
  const hit=data.logs.find(r=>r.habit===k&&r.date===day);
  if(old||!hit&&h.withNote)return popup(esc(h.title),'<label>'+dateName(day)+' · 打卡内容<textarea name="memo" maxlength="500" '+(h.withNote?'required':'')+' autofocus placeholder="写下这次做了什么…">'+esc(old?.memo)+'</textarea></label>',f=>save(1,h.withNote?validateTitle(f.memo):f.memo.trim()),'保存',old?btn('delLog','删除','','danger',old.id):'');
  return hit?change(d=>d.logs=d.logs.filter(r=>r.id!==hit.id),'已撤销打卡'):save(1)
 }
 popup(esc(h.title),field(dateName(day)+' · '+esc(h.unit),'amount',old?.value??'','number',numberOpts+' autofocus'),f=>save(+f.amount),'保存',old?btn('delLog','删除','','danger',old.id):'')
}
Object.assign(handlers,{
 habitMinus:subtractCount,habitAdjust:key=>habitHit(key,null,true),
 addHabit:()=>habitForm(),editHabit:k=>habitForm(habitBy(k)),habitDetail,habitHit,
 addHealth:()=>healthForm(),
 logEdit:id=>{const r=data.logs.find(r=>r.id===id);habitHit(r.habit+':'+r.date,r)},
 delLog:id=>popup('删除打卡','确认删除这一条记录？',()=>change(d=>d.logs=d.logs.filter(r=>r.id!==id),'已删除'),'确认删除'),
 habitAll:()=>{habitFilter='all';page='habits';render();window.scrollTo(0,0)},
 habitFilter:k=>{habitFilter=k;render()},
 backHabits:()=>{page='health';render()},
 pauseHabit:k=>change(d=>{
  const h=d.habits.find(h=>h.id===k),p=h.pauses.find(p=>!p.to);
  if(p)p.to=today();else h.pauses.push({from:today(),to:''})
 },'已更新习惯'),
 delHabit:k=>{
  if(data.goals.some(g=>g.source?.endsWith(':'+k)||g.habitIds?.includes(k)))return toast('请先解除目标关联');
  popup('删除习惯','同时删除此习惯的手动打卡。运动、睡眠原始记录会保留。',()=>change(d=>{d.habits=d.habits.filter(h=>h.id!==k);d.logs=d.logs.filter(r=>r.habit!==k)},'已删除'),'确认删除')
 },
 reflect:k=>{const g=data.goals.find(g=>g.id===k);popup(esc(g.title),area('目标复盘', 'content',g.reflection||'','哪里有进展？接下来想怎么做？'),f=>change(d=>d.goals.find(g=>g.id===k).reflection=f.content,'复盘已保存'))},
 sourceView:k=>{const g=data.goals.find(g=>g.id===k),[a,b]=periodBounds(g.period),end=today()<a||today()>b?b:today();if(g.source.includes(':'))return habitDetail(g.source.split(':')[1]+':'+end);
 popup(esc(g.title),healthList(exerciseRows(g.source).filter(r=>inPeriod(r.at,g.period))))}
});
