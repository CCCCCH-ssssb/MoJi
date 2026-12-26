'use strict';
const restState=()=>native&&Rixu.restState?Rixu.restState():-1;
const restDuration=(start,end)=>(Date.parse(end+'+08:00')-Date.parse(start+'+08:00'))/60000;
function validSleep(list,date){
 const time=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d$/.test(v)&&date(v.slice(0,10));
 return Array.isArray(list)&&list.every(s=>s&&time(s.start)&&time(s.end)&&s.date===s.end.slice(0,10)&&typeof s.auto==='boolean'&&
  s.minutes===restDuration(s.start,s.end)&&s.minutes>0&&s.minutes<=1440)&&new Set(list.map(s=>s.date)).size===list.length
}
function refreshSleep(){
 if($('#restOptions'))$('#restOptions').innerHTML=restOptions();
 if(restState()===2)Rixu.scanRest()
}
function sleepResult(rows){
 if(!signed||restState()!==2||saving||modal.open||document.activeElement?.matches('input,textarea'))return;
 const changes=rows.filter(r=>{
  const old=data.sleep.find(s=>s.date===r.date);
  return !old||old.auto&&r.minutes>old.minutes
 });
 if(changes.length)change(d=>{d.sleep=d.sleep.filter(s=>!changes.some(r=>r.date===s.date)).concat(changes)},'',null,true).catch(e=>toast(e.message))
}
function restOptions(){
 const n=restState();
 return `<p>${['仅支持手动记录','自动估算已关闭','请在使用情况访问权限中允许「磨磨唧记」','自动估算已开启'][n+1]}</p>
 <p class="hint">打开磨磨唧记时，读取最近 4 天内系统可提供的息屏和解锁事件。取 19:00 至次日 07:00 之间开始、04:00 至 19:00 前结束的最长时段（2–18 小时）。仅亮屏不截断，手动修改优先。只保存每日结果。</p>
 ${n===0||n===1?btn('restOn',n?'前往授权':'开启自动估算','','primary'):''}${n>0?btn('restOff','关闭自动估算','','outline'):''}`
}
function sleepDuration(minutes){
 return Math.floor(minutes/60)+' 小时'+(minutes%60?' '+minutes%60+' 分':'')
}
function featuredSleep(){
 if(healthDay!==today())return data.sleep.find(s=>s.date===healthDay);
 return data.sleep.reduce((best,s)=>s.date<=healthDay&&(!best||s.date>best.date)?s:best,null)
}
function sleepWeek(end,days){
 const rows=new Map(data.sleep.map(s=>[s.date,s]));
 return Array.from({length:days},(_,i)=>{
  const date=offset(end,i+1-days);
  return {date,row:rows.get(date)}
 })
}
function sleepCard(){
 const row=featuredSleep(),day=row?.date||healthDay,older=day!==healthDay;
 const week=sleepWeek(healthDay,7);
 return `<section class="card night"><div class="between"><h2>${btn('sleepTrend','睡眠 '+ic('right',14),'moon','sleepHeading')}</h2>${btn('sleepSettings','自动估算','settings','textbtn'+(restState()===2?'':' mutedAuto'))}</div>
 <div class="between"><div class="sleepLine"><button class="sleepValue" data-act="sleepEdit" data-id="${day}"><b>${row?sleepDuration(row.minutes):'记录睡眠'}${row?'<em>'+dateName(day)+'</em>':''}</b>
 <small>${row?row.start.slice(-5)+' – '+row.end.slice(-5):'按起床日归档'} ${ic('edit',13)}</small></button>${older?ib('sleepEdit','calendarPlus','补录今天睡眠',healthDay,'sleepAdd'):''}</div>
 <button class="nightBars" type="button" aria-label="查看睡眠趋势与明细" data-act="sleepTrend">${week.map(({date,row:s})=>`<span class="${date===day?'latest':''}"><i style="height:${s?Math.min(40,s.minutes/20):2}px"></i>${+date.slice(-2)}</span>`).join('')}</button></div>
</section>`
}
function trendBody(){
 const {end,days,focus}=trend,from=trendFrom();
 const rows=data.sleep.filter(s=>s.date>=from&&s.date<=end).sort((a,b)=>b.date.localeCompare(a.date));
 const average=list=>list.length?Math.round(list.reduce((v,s)=>v+s.minutes,0)/list.length):0;
 const bins=trendBins().map(b=>{const items=rows.filter(s=>s.date>=b.from&&s.date<=b.to);return {...b,items,avg:average(items)}});
 const max=Math.max(540,...bins.map(b=>b.avg)),picked=bins.find(b=>b.from===focus);
 const detail=s=>`<button type="button" class="nightRow" data-act="sleepEdit" data-id="${s.date}"><span>${when(s.date)}<small>${s.start.slice(-5)} – ${s.end.slice(-5)} · ${s.auto?'估算':'手动'}</small></span><b>${sleepDuration(s.minutes)}</b>${ic('right',16)}</button>`;
 return trendNav()+`<div class="restStats"><small>平均睡眠 · 已记录 ${rows.length} / ${days} 天${days>30?' · '+Math.ceil(days/30)+' 天 / 组':''}</small><strong>${rows.length?sleepDuration(average(rows)):'暂无记录'}</strong>
 <div class="restGraph">${bins.map((b,i)=>`<button type="button" data-act="trendFocus" data-id="${b.from}" class="${b===picked?'selected':''}" aria-label="${b.from} ${b.avg?sleepDuration(b.avg):'无记录'}"><i style="height:${b.avg?Math.round(100*b.avg/max):2}px"></i><small>${i%Math.ceil(bins.length/7)===0?days>30?b.from.slice(5).replace('-','/'):+b.from.slice(-2):''}</small></button>`).join('')}</div></div>
 <div class="between"><h2>${picked?windowLabel(picked.from,picked.to):'睡眠明细'}</h2>${picked?btn('trendFocus','查看全部','','textbtn'):''}</div>
 <div class="restFocus">${(picked?picked.items:rows).map(detail).join('')||(picked&&picked.from===picked.to?btn('sleepEdit',when(picked.from)+' · 补录睡眠','plus','textbtn',picked.from):'<p class="hint">暂无睡眠记录</p>')}</div>`
}
paths.calendarPlus='M4 5H20V13M12 20H4V5M4 10H20M8 3V7M16 3V7M14 18H22M18 14V22';
function showSleep(){fullPage('睡眠趋势','<div id="restChart">'+trendBody()+'</div>',null,null,null,'denseDetail sleepPage')}
// 睡眠按起床日归档，原记录与新增入口共用同一套校验和覆盖规则。
function sleepFields(day,row){
 return field('入睡','start',row?.start||offset(day,-1)+'T23:30','datetime-local','required')+
  field('醒来','end',row?.end||day+'T07:30','datetime-local','required')+
  '<p class="hint">'+(row?'正在编辑'+when(day)+'的睡眠。':'')+'按起床日期记录，每天一条。手动校正后不会被估算覆盖。</p>'
}
function saveSleep(day,f){
 const minutes=restDuration(f.start,f.end),date=f.end.slice(0,10);
 if(!(minutes>0&&minutes<=1440))throw Error('请检查起止时间，最长 24 小时');
 if(date!==day&&data.sleep.some(s=>s.date===date))throw Error('该起床日已有记录，请切换日期编辑');
 return change(d=>{
  d.sleep=d.sleep.filter(s=>s.date!==day);
  d.sleep.push({date,start:f.start,end:f.end,minutes,auto:false})
 },'睡眠已保存')
}
paths.moon='M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z';
Object.assign(handlers,{
 sleepSettings:()=>popup('睡眠估算','<div id="restOptions">'+restOptions()+'</div>'),
 restOn:()=>{Rixu.restEnable(true);modal.close();refreshSleep();render()},
 restOff:()=>{Rixu.restEnable(false);modal.close();render()},
 sleepTrend:()=>openTrend('sleep',healthDay),
 sleepEdit:key=>healthForm(null,'sleep',key||healthDay),
 delSleep:key=>popup('删除睡眠','<p>删除 '+when(key)+' 的睡眠记录？自动估算开启时可能重新生成。</p>',()=>change(d=>d.sleep=d.sleep.filter(s=>s.date!==key),'已删除'),'确认删除')
})
