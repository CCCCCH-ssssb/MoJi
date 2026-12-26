'use strict';
function periodNotice(){
 if(!['board','goal','review'].includes(page))return '';
 const now=today(),month=mon(now),last=monthEnd(month);
 const m=now===last?month:+now.slice(-2)<=3?mon(offset(month+'-01',-1)):'';
 if(!m)return '';
 const a=data.reviewAlerts,n=+m.slice(-2),keys=[a.month&&m,a.quarter&&n%3===0&&quarterOf(m),a.year&&n===12&&m.slice(0,4)].filter(k=>k&&!data.notes[k]?.trim());
 return keys.length?'<div class="endNotice">'+ic('bell',17)+'<span>待复盘</span>'+keys.map(k=>btn('reviewNow',isQuarter(k)?k.slice(-2):k.length===4?k+' 年':n+' 月','','smallbtn',k)).join('')+'</div>':''
}
function healthValid(d,unique,date){
 return Array.isArray(d.health)&&d.health.every(h=>h&&unique(h.id)&&['food','exercise'].includes(h.kind)&&typeof h.title==='string'&&h.title.trim()&&h.title.length<=120&&typeof h.memo==='string'&&typeof h.estimated==='boolean'&&typeof h.at==='string'&&/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(h.at)&&date(h.at.slice(0,10))&&Number.isFinite(h.kcal)&&h.kcal>=0&&h.kcal<=50000&&Number.isInteger(h.minutes)&&h.minutes>=0&&h.minutes<=1440)
}
let healthDay='',healthRange=7;
const kcal=(rows,kind)=>Math.round(rows.filter(h=>h.kind===kind).reduce((sum,h)=>sum+h.kcal,0)*10)/10;
function healthList(rows){
 return rows.slice().sort((a,b)=>b.at.localeCompare(a.at)).map(h=>`<button type="button" class="healthRow" data-act="healthEdit" data-id="${h.id}"><i class="${h.kind}">${ic(h.kind==='food'?'leaf':'heart')}</i><span>${esc(h.title)}<small>${h.at.slice(5).replace('T',' ')} · ${h.kind==='food'?'饮食':'运动'}${h.minutes?' · '+h.minutes+' 分钟':''}</small></span><b>${h.unknownEnergy?'未填热量':(h.estimated?'约 ':'')+h.kcal+' 千卡'}</b></button>`).join('')||empty('暂无饮食或运动记录','heart')
}
function energyGraph(end,n,detail=false){
 const start=offset(end,1-n),kind=detail?trend.ref:'',focusEnergy=detail?trend.focus:'';
 const pool=data.health.filter(h=>h.at.slice(0,10)>=start&&h.at.slice(0,10)<=end&&(!kind||kind===h.kind));
 const bins=Math.min(n,30),width=Math.ceil(n/bins);
 const bars=Array.from({length:Math.ceil(n/width)},(_,i)=>({from:offset(start,width*i),to:offset(start,Math.min(n,width*(i+1))-1),food:0,exercise:0}));
 for(const r of pool){
  const index=Math.round((dt(r.at.slice(0,10))-dt(start))/86400000);
  bars[Math.floor(index/width)][r.kind]+=r.kcal
 }
 const keys=kind?[kind]:['food','exercise'],high=Math.max(1,...bars.flatMap(r=>keys.map(k=>r[k])));
 const gap=Math.ceil(bars.length/7);
 return `${detail?'':`<div class="between"><h2>能量趋势</h2><div class="seg">${[7,30].map(v=>btn('healthRange',v+' 天','',n===v?'chosen':'',String(v))).join('')}</div></div>`}
 <div class="healthkey">${keys.map(k=>`<span class="${k}">${k==='food'?'饮食':'运动'} ${kcal(pool,k)} 千卡</span>`).join('')}${width>1?'<small>'+width+' 天 / 组</small>':''}</div>
 <div class="hbars">${bars.map(({from,to,...values},i)=>`<button type="button" ${detail?'data-act="trendFocus"':'disabled tabindex="-1" aria-hidden="true"'} data-id="${from}:${to}" class="${detail&&focusEnergy===from+':'+to?'lit':''}" aria-label="${from} 起 ${keys.map(k=>(k==='food'?'饮食':'运动')+round2(values[k])).join(' ')}"><span>${keys.map(k=>`<i class="${k}" style="height:${100*values[k]/high}%"></i>`).join('')}</span><small>${i%gap===0?(n<=30?+from.slice(-2):from.slice(5).replace('-','/')):''}</small></button>`).join('')}${detail?'':ib('energyDetail','right','查看能量趋势与明细','','energyCover')}</div>
 ${btn(detail?'energyAI':'healthInsight','分析这段记录','spark','analysisBtn')}`
}
function energyPage(){
 const {end:energyEnd,days:energyDays,focus:focusEnergy,ref:energyKind}=trend;
 const start=trendFrom();
 const rows=data.health.filter(h=>h.at.slice(0,10)>=start&&h.at.slice(0,10)<=energyEnd&&(!energyKind||energyKind===h.kind)),ex=rows.filter(r=>r.kind==='exercise');
 const [from,to]=focusEnergy.split(':'),title=energyKind==='food'?'饮食':energyKind==='exercise'?'运动':'能量';
 fullPage(title+'趋势',`${trendNav()}
 <section class="detailPlot">${energyGraph(energyEnd,energyDays,true)}</section>
 <div class="between"><h2>${from?windowLabel(from,to):'本期'}明细</h2>${focusEnergy?btn('trendFocus','查看全部','','textbtn'):'<small>'+(energyKind==='food'?rows.length+' 条饮食':'运动 '+ex.length+' 次 · '+ex.reduce((s,r)=>s+r.minutes,0)+' 分钟')+'</small>'}</div><div>${healthList(rows.filter(r=>!from||r.at.slice(0,10)>=from&&r.at.slice(0,10)<=to))}</div>`,null,null,null,'denseDetail energyPage');

}
function healthPage(){
 healthDay=healthDay||today();
 const rows=data.health.filter(h=>h.at.startsWith(healthDay)),ex=rows.filter(r=>r.kind==='exercise');
 return `<div class="wellHero"><button data-act="energyDetail" data-id="food"><span>饮食摄入 ${ic('right',13)}</span><strong>${kcal(rows,'food')} <small>千卡</small></strong></button><button data-act="energyDetail" data-id="exercise"><span>运动 ${ex.length} 次 · ${ex.reduce((s,r)=>s+r.minutes,0)} 分钟 ${ic('right',13)}</span><strong>${kcal(rows,'exercise')} <small>千卡</small></strong></button>
 <div class="wellBtns">${btn('photoMeal','识别餐食','camera','')+btn('sportAI','描述运动','spark','')}</div></div>
 <div class="stack">${sleepCard()}${habitPanel()}<section class="card">${energyGraph(healthDay,healthRange)}</section>
 ${rows.length?'<section class="card"><h2>'+dateName(healthDay)+' 明细</h2>'+healthList(rows)+'</section>':''}</div>`
}
Object.assign(handlers,{
 energyDetail:kind=>openTrend('energy',healthDay,healthRange,kind||''),
 energyAI:()=>showAgent('分析这段时间的'+(trend.ref==='food'?'饮食':trend.ref==='exercise'?'运动':'饮食、运动和睡眠')+'趋势。','insight',trend.end,trend.days)
});
// 新增时可以切换三种记录。编辑已有饮食或运动时只允许在同类数据之间转换。
function healthForm(h,kind='exercise',day=healthDay,sport='auto'){
 day=day||today();
 const sleep=data.sleep.find(s=>s.date===day);
 const types=[['exercise','运动'],['food','饮食'],['sleep','睡眠']];
 const tabs=h?select('类型','kind',types.slice(0,2),h.kind):
  '<div class="healthTabs" role="radiogroup" aria-label="记录类型">'+types.map(([value,name])=>
   `<label><input type="radio" name="kind" value="${value}" ${value===kind?'checked':''}><span>${name}</span></label>`
  ).join('')+'</div>';
 const remove=h?btn('healthDelete','删除','','danger',h.id):sleep?btn('delSleep','删除','','danger',day):'';
 popup(h?'编辑健康记录':'记录健康',tabs+
 '<fieldset id="activityFields">'+select('运动类别','sport',[['auto','按名称识别'],['aerobic','有氧'],['strength','力量 / 无氧'],['swim','游泳'],['other','其他']],h?.sport||(sport==='exercise'?'auto':sport))+
 field('内容','title',h?.title??({swim:'游泳',strength:'力量训练',aerobic:'有氧运动'})[sport],'text','required maxlength="120" placeholder="例如：鸡肉饭、爬坡"')+
 '<div class="pair">'+field('热量（千卡）','energy',h?.kcal??'','number','min="0" max="50000" required step="0.1" inputmode="decimal"')+
 field('运动时长（分钟）','minutes',h?.minutes||'','number','min="0" max="1440" step="1"')+'</div>'+
 field('时间','at',h?.at||(day||today())+'T'+dateTime().slice(-5),'datetime-local','required')+
 '<label class="switch">估算值<input type="checkbox" name="estimated" '+(h?.estimated?'checked':'')+'></label>'+area('备注','memo',h?.memo||'','份量、强度等')+'</fieldset>'+
 (h?'':'<fieldset id="sleepFields">'+sleepFields(day,sleep)+'</fieldset>'),f=>{
 if(f.kind==='sleep')return saveSleep(day,f);
 const item={id:h?.id||id(),kind:f.kind,unknownEnergy:!f.energy,sport:f.kind==='exercise'?f.sport:'',title:validateTitle(f.title),kcal:+f.energy,at:f.at,minutes:f.kind==='food'?0:+f.minutes,estimated:!!f.estimated,memo:f.memo};
 return change(d=>{if(h)Object.assign(d.health.find(r=>r.id===h.id),item);else d.health.push(item)},'健康记录已保存',()=>{if(!h&&day===healthDay)healthDay=item.at.slice(0,10)})
 },'保存',remove);
 const form=$('#editor').elements,activity=$('#activityFields'),night=$('#sleepFields');
 const drafts={},fields=['title','energy','memo','at'];
 let current=h?.kind||kind;
 // 切换时保留各自草稿。停用隐藏的字段，避免无关必填项拦截提交。
 function switchKind(){
  const next=form.kind.value,food=next==='food',asleep=next==='sleep';
  if(!h&&current!==next&&current!=='sleep'){
   drafts[current]=Object.fromEntries(fields.map(k=>[k,form[k].value]));
   drafts[current].estimated=form.estimated.checked
  }
  if(!h&&current!==next&&!asleep){
   for(const k of fields)form[k].value=drafts[next]?.[k]??(k==='at'?day+'T'+dateTime().slice(-5):'');
   form.estimated.checked=!!drafts[next]?.estimated
  }
  current=next;
  activity.hidden=activity.disabled=asleep;
  if(night)night.hidden=night.disabled=!asleep;
  if(!h&&sleep)$('[data-act=delSleep]').hidden=!asleep;
  form.sport.parentElement.hidden=form.minutes.parentElement.hidden=form.minutes.disabled=food;
  form.energy.required=food;
  form.energy.placeholder=food?'':'未知可留空';
  form.title.placeholder=food?'例如：鸡肉饭':'例如：爬坡、游泳';
  form.energy.closest('.pair').classList.toggle('foodOnly',food)
 }
 $('#editor').onchange=e=>{if(e.target.name==='kind')switchKind()};
 switchKind()
}
Object.assign(handlers,{
 reviewNow:k=>openAlert('review:'+k),
 healthRange:n=>{healthRange=+n;render()},healthToday:()=>{healthDay=today();render()},
 healthStep:v=>{healthDay=offset(healthDay,+v);render()},
 healthJump:()=>popup('选择日期',field('日期','date',healthDay,'date','required min="1900-01-01" max="2200-12-31"'),f=>{healthDay=f.date;modal.close();render()},'跳转',btn('healthNow','今天','','textbtn')),
 healthNow:()=>{modal.close();handlers.healthToday()},
 healthEdit:k=>healthForm(data.health.find(h=>h.id===k)),
 healthDelete:k=>popup('删除健康记录','<p>确认删除这条记录？</p>',()=>change(d=>d.health=d.health.filter(h=>h.id!==k),'已删除'),'确认删除')
});
