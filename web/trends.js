'use strict';
// The report period is independent of the selected day and of a habit's scoring cycle.
let trend=null;
const spanDays=(from,to)=>1+Math.round((dt(to)-dt(from))/86400000);
function openTrend(kind,end,preset=7,ref=''){
 if(preset===365)end=end.slice(0,4)+'-12-31';
 trend={kind,end,days:preset===365?spanDays(end.slice(0,4)+'-01-01',end):preset,preset,custom:false,ref,day:end,focus:'',tag:'',scroll:0};
 paintTrend()
}
function exitTrend(){
 const panel=$('#rangeSheet');
 if(panel?.open){panel.close();return true}
 if(!trend)return false;
 if(!modal.classList.contains('denseDetail')){resumeTrend();return true}
 trend=null;return false
}
function resumeTrend(){
 if(!trend)return;
 if(trend.kind==='habit'&&!habitBy(trend.ref)){trend=null;return}
 paintTrend(true)
}
function paintTrend(restore=false){
 const t=trend;
 if(!restore)t.scroll=0;
 else if(modal.open&&modal.classList.contains('denseDetail'))t.scroll=modal.scrollTop;
 modal.onscroll=null;
 if(t.kind==='habit')habitPage();
 else if(t.kind==='sleep')showSleep();
 else if(t.kind==='money')showExpenses();
 else energyPage();
 modal.scrollTop=t.scroll;
 modal.onscroll=()=>{if(modal.open&&modal.classList.contains('denseDetail')&&trend===t)t.scroll=modal.scrollTop}
}
function trendFrom(){return offset(trend.end,1-trend.days)}
function trendNav(){
 const {end,preset,custom,kind}=trend;
 const a=trendFrom(),span=preset===365&&!custom?end.slice(0,4)+' 年':windowLabel(a,end);
 const options=kind==='money'?[7,30,365]:[7,30];
 return `<div class="thinPeriod reportNav"><div>${ib('trendStep','left','上一段','-1')}<button class="datePill ${custom?'isCustom':''}" data-act="trendDates" type="button" aria-label="选择起止日期 ${a} 至 ${end}">${a.slice(0,4)!==end.slice(0,4)?'<span>'+a.slice(2).replaceAll('-','.')+'<br>'+end.slice(2).replaceAll('-','.')+'</span>':span}${ic('down',13)}</button>${ib('trendStep','right','下一段','1')}</div>
 ${btn('trendToday','今天','','nowBtn')}<div class="seg">${options.map(n=>btn('trendPreset',n===365?'年':n+'天','',!custom&&preset===n?'chosen':'',n)).join('')}</div></div>`
}
function updateTrend(end,days,custom=false){
 if(!custom&&trend.preset===365){end=end.slice(0,4)+'-12-31';days=spanDays(end.slice(0,4)+'-01-01',end)}
 if(end>'2200-12-31'||end<'1900-01-01'||offset(end,1-days)<'1900-01-01'||end.length!==10)return toast('日期超出可选范围');
 Object.assign(trend,{end,days,day:end,custom,focus:'',heatEnd:'',heatLeft:undefined});paintTrend()
}
function trendDates(){
 const panel=document.createElement('dialog');
 panel.id='rangeSheet';
 const opts='required min="1900-01-01" max="2200-12-31"';
 panel.innerHTML=`<form><div class="between dialoghead"><h2>选择区间</h2><button type="button" class="ib" aria-label="关闭">${ic('close')}</button></div>
 <div class="fields">${field('开始日期','start',trendFrom(),'date',opts)}${field('结束日期','end',trend.end,'date',opts)}</div>
 <output role="status"></output><footer><button type="button" class="outline">取消</button><button type="submit" class="primary">查看</button></footer></form>`;
 document.body.append(panel);
 panel.onclose=()=>panel.remove();
 panel.querySelectorAll('[type=button]').forEach(b=>b.onclick=()=>panel.close());
 panel.querySelector('form').onsubmit=e=>{
  e.preventDefault();
  const {start,end}=Object.fromEntries(new FormData(e.currentTarget));
  if(start>end){panel.querySelector('output').textContent='结束日期不能早于开始日期';return}
  panel.close();updateTrend(end,spanDays(start,end),true)
 };
 panel.showModal()
}
function trendBins(limit=30){
 const {days}=trend,a=trendFrom(),size=Math.ceil(days/limit);
 return Array.from({length:Math.ceil(days/size)},(_,i)=>({from:offset(a,i*size),to:offset(a,Math.min(days-1,(i+1)*size))}))
}
Object.assign(handlers,{
 trendDates,
 trendToday:()=>updateTrend(today(),trend.preset),
 trendPreset:v=>{trend.preset=+v;updateTrend(trend.end,+v)},
 trendStep:v=>{
  const end=trend.preset===365&&!trend.custom?(+trend.end.slice(0,4)+Number(v))+'-12-31':offset(trend.end,trend.days*+v);
  updateTrend(end,trend.days,trend.custom)
 },
 trendFocus:v=>{trend.focus=trend.focus===v?'':v;paintTrend(true)}
});
