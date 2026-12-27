'use strict';
function habitDetail(key){
 const [ref,date]=key.split(':'),h=habitBy(ref);if(!h)return;
 let day=date||(page==='habits'?quickDayFor(h):healthDay)||today();
 if(day<h.start)day=h.start;
 if(h.end&&day>h.end)day=h.end;
 openTrend('habit',day,30,ref)
}
// Use the same daily aggregation as the readout, independent of the scoring cycle.
function heatValues(h,rows){
 const groups=new Map(),values=new Map();
 for(const r of rows){
  if(!groups.has(r.date))groups.set(r.date,[]);
  groups.get(r.date).push(r)
 }
 for(const [date,group] of groups)values.set(date,habitStat(h,date,date,group).value);
 return values
}
function heatScale(h,values){
 if(h.source==='check')return {label:'未打卡 → 已打卡',color:()=> '#11674f',binary:true};
 const clock=timeBased(h),lower=h.rule==='max'||clock;
 const score=v=>h.source==='clock'&&h.target<360?(v+720)%1440:v;
 let lo=Infinity,hi=-Infinity;
 for(const value of values.values()){const x=score(value);lo=Math.min(lo,x);hi=Math.max(hi,x)}
 const label=clock?'晚 → 早':lower?'高 → 低':'低 → 高';
 return {label,color:v=>{
  const x=score(v);
  const f=hi===lo?1:lower?(hi-x)/(hi-lo):(x-lo)/(hi-lo);
  // Interpolate in sRGB rather than assigning discrete intensity levels.
  const stops=[[195,236,217],[84,184,145],[12,97,75]],i=f<.5?0:1;
  return 'rgb('+stops[i].map((n,k)=>(n+(stops[i+1][k]-n)*(2*f-i)).toFixed(3)).join(',')+')'
 }}
}
function heatGrid(h,rows){
 const {day,end,days}=trend,values=heatValues(h,rows),scale=heatScale(h,values);
 const start=trendFrom(),last=trend.heatEnd||end;
 const n=Math.min(730,spanDays(start,last)),first=offset(last,1-n);
 const compact=n<=35,lead=weekday(first),weeks=Math.ceil((n+lead)/7);
 const cells=[],labels=[];
 let lastLabel=-3;
 for(let i=0;i<n;i++){
  const date=offset(first,i),v=values.get(date),hit=v!==undefined,week=Math.floor((lead+i)/7);
  const label=date+' · '+(hit?h.source==='check'?'已打卡':fmtValue(h,v):'未记录');
  if(!compact&&(i===0||date.endsWith('-01'))&&week-lastLabel>=3&&week<weeks-1){
   labels.push(`<small style="grid-column:${week+1}">${+date.slice(5,7)}月</small>`);lastLabel=week
  }
  const color=hit?scale.color(v):'#e9eeeb';
  cells.push(`<button type="button" aria-label="${label}" title="${label}" aria-pressed="${date===day}" style="--heat:${color}" class="heatCell${hit&&scale.binary?' level4':''}" data-act="heatDay" data-id="${date}"></button>`)
 }
 const weekdays=[...'一二三四五六日'].map(x=>'<small>'+x+'</small>').join('');
 const legend=scale.binary?'未打卡<i></i>已打卡':scale.label.replace(' → ','<i></i>');
 return `<div class="between heatTitle"><h2>打卡热力图</h2><small>已记录 ${values.size} / ${days} 天</small></div>
 ${days>730?'<div class="between">'+(first>start?btn('heatStep','更早','','textbtn','-1'):'<span></span>')+'<small>'+windowLabel(first,last)+'</small>'+(last<end?btn('heatStep','更近','','textbtn','1'):'<span></span>')+'</div>':''}
 <div class="heatMap ${compact?'compactHeat':'weekHeat'}" style="--weeks:${weeks}">
 <div class="heatWeek">${weekdays}</div>
 <div class="heatViewport"><div class="heatCanvas"><div class="dayGrid">${'<i></i>'.repeat(lead)}${cells.join('')}</div>
 ${compact?'':'<div class="heatMonths">'+labels.join('')+'</div>'}</div></div></div>
 <div class="heatLegend ${scale.binary?'binary':''}"><small>${windowLabel(first,last)}</small><span>${legend}</span></div>`
}
function habitPage(){
 const {ref:k,day,end}=trend,h=habitBy(k),rows=habitRows(h);
 const [a,b]=spanFor(h,day),s=habitStat(h,a,b,rows),daily=habitStat(h,day,day,rows),paused=!!h.pauses.find(p=>!p.to);
 const start=trendFrom(),range=rows.filter(r=>r.date>=start&&r.date<=end);
 const target=cycles[h.cycle]+' '+habitTarget(h),period=h.cycle==='year'?a.slice(0,4)+' 年':h.cycle==='month'?monthName(mon(a)):windowLabel(a,b);
 const controls=ib('habitGoals','target','关联目标',k)+btn('pauseHabit',paused?'恢复':'暂停','','pauseBtn',k)+ib('editHabit','pen','编辑习惯',k,'editRule');
 const hitLabel=h.source==='check'?(daily.value?'撤销':'打卡'):h.source==='count'?'增减':h.source==='value'||isSport(h.source)?'记录':daily.value===null?'记录':'修改';
 fullPage(esc(h.title),trendNav()+`<div class="habitStat"><small>${target} · ${period}</small><strong>${fmtValue(h,s.value)}</strong><div class="periodScore">${s.ok?'已达标':s.value===null?'待记录':'未达标'}${track(h,s)}</div></div>
 ${heatGrid(h,range)}
 <div class="heatReadout"><span>${dateName(day)} · <b>${fmtValue(h,daily.value)}</b></span>${activeDay(h,day)?btn('habitHit',hitLabel,h.source==='count'?'plus':'pen','textbtn',k+':'+day):'<small>非记录期</small>'}</div>
 <div class="between"><h2>区间记录</h2><small>${range.length} 条</small></div><div>${range.reverse().map(r=>btn(isManual(h)?'logEdit':h.source==='sleep'?'sleepEdit':'healthEdit','<span>'+r.date+(r.title?' · '+esc(r.title):'')+(r.memo?'<small>'+esc(r.memo)+'</small>':'')+'</span><b>'+fmtValue(h,r.value)+'</b>','','habitReview',r.id)).join('')||'<small>这段时间还没有记录</small>'}</div>`,null,null,null,'habitPage denseDetail');
 $('.headEnd').innerHTML=controls;
 const viewport=$('.heatViewport');
 const map=viewport.closest('.weekHeat');
 if(map&&viewport.clientWidth){
  const width=viewport.clientWidth-6,weeks=Number(map.style.getPropertyValue('--weeks'));
  const columns=Math.min(weeks,Math.max(1,Math.floor(width/18)));
  map.style.setProperty('--size',Math.min(26,Math.floor(100*width/columns)/100)+'px')
 }
 viewport.scrollLeft=trend.heatLeft??viewport.scrollWidth;
 viewport.onscroll=()=>{if(viewport.isConnected&&trend?.ref===k)trend.heatLeft=viewport.scrollLeft}

}
Object.assign(handlers,{
 heatDay:date=>{trend.heatLeft=$('.heatViewport').scrollLeft;trend.day=date;paintTrend(true)},
 heatStep:step=>{trend.heatLeft=undefined;trend.day=trend.heatEnd=offset(trend.heatEnd||trend.end,730*+step);paintTrend(true)}
});
