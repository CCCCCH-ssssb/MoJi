// 按名称保存自选颜色，分类改名、排序或删减后仍能识别原来的颜色。
function expenseColor(type){
 if(Object.hasOwn(data.typeColors,type))return data.typeColors[type];
 const i=type?data.types.indexOf(type):data.types.length;
 return colors[i]||hueColor((i*137+37)%360)
}
// 调色板用色相、饱和度、明度定位，持久化仍使用六位十六进制颜色。
function hueColor(hue,saturation=.71,value=.67){
 const channel=n=>{
  const k=(n+hue/60)%6;
  const v=value*(1-saturation*Math.max(0,Math.min(k,4-k,1)));
  return Math.round(255*v).toString(16).padStart(2,'0')
 };
 return '#'+channel(5)+channel(3)+channel(1)
}
function colorButton(type){
 const color=expenseColor(type);
 return `<button type="button" class="colorDot" aria-expanded="false" aria-label="调整${esc(type||'新分类')}颜色" style="--dot:${color}" value="${color}"></button>`
}
// 同一时间只展开一个面板。颜色只写到当前表单，取消时不会修改已有记录。
function bindColors(){
 const editor=$('#editor');
 const close=()=>{
  editor.querySelector('.colorDot[aria-expanded=true]')?.setAttribute('aria-expanded','false');
  editor.querySelector('.colorPicker')?.remove()
 };
 editor.querySelectorAll('.colorDot').forEach(button=>{
  button.onclick=()=>{
   const open=button.getAttribute('aria-expanded')==='true';
   close();
   if(open)return;
   button.setAttribute('aria-expanded','true');
   const panel=document.createElement('div');
   panel.className='colorPicker';
   panel.innerHTML=`<div class="tonePad" aria-label="拖动调整颜色浓淡"><i></i></div>
    <div class="toneTools"><input type="range" aria-label="连续色相" min="0" max="360" step="any"><button type="button" class="textbtn">完成</button></div>`;
   button.closest('.typeedit').append(panel);
   const area=panel.querySelector('.tonePad'),slider=panel.querySelector('input');
   const [r,g,b]=button.value.slice(1).match(/../g).map(v=>parseInt(v,16));
   const max=Math.max(r,g,b),diff=max-Math.min(r,g,b);
   const sector=max===r?g-b:max===g?b-r+2*diff:r-g+4*diff;
   let saturation=max?diff/max:0,value=max/255;
   slider.value=diff?(sector/diff*60+360)%360:0;
   function paint(){
    const hue=Number(slider.value);
    panel.style.setProperty('--hue',hueColor(hue,1,1));
    area.firstChild.style.left=saturation*100+'%';
    area.firstChild.style.top=(1-value)*100+'%';
    button.value=hueColor(hue,saturation,value);
    button.style.setProperty('--dot',button.value)
   }
   function pickTone(e){
    const rect=area.getBoundingClientRect();
    saturation=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width));
    value=1-Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height));
    paint()
   }
   area.onpointerdown=e=>{area.setPointerCapture(e.pointerId);pickTone(e)};
   area.onpointermove=e=>{if(area.hasPointerCapture(e.pointerId))pickTone(e)};
   slider.oninput=paint;
   panel.querySelector('button').onclick=close;
   paint();
   panel.scrollIntoView({block:'nearest'})
  }
 });
 editor.addEventListener('focusin',e=>{if(!e.target.closest('.colorDot,.colorPicker'))close()})
}
const yuan=n=>'¥'+(n/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const total=rows=>rows.reduce((n,e)=>n+e.cents,0);
function expensesPage(){
 const k=periodKey(),all=data.expenses.filter(e=>e.at.startsWith(k)).sort((a,b)=>b.at.localeCompare(a.at));
 if(!data.types.includes(billType))billType='';
 const sum=total(all),list=all.filter(e=>!billType||e.type===billType);
 const cats=data.types.map(x=>({type:x,color:expenseColor(x),amount:total(all.filter(e=>e.type===x))})).filter(c=>c.amount).sort((a,b)=>b.amount-a.amount);
 const breakdown=cats.map(c=>`<button class="costcat ${billType===c.type?'sel':''}" data-act="billFilter" data-id="${esc(c.type)}"><div class="between"><span><b style="color:${c.color}">${esc(c.type)}</b> <small>${+(100*c.amount/sum).toFixed(1)}%</small></span><b>${yuan(c.amount)}</b></div>${meter(100*c.amount/sum,c.color)}</button>`).join('');
 const records=billRows(list);
 return `<div class="banner ledger"><button type="button" class="ledgerCover" data-act="plot" aria-label="打开支出趋势"></button><div class="between ledgerTop"><span>${scope==='month'?'月':'年'}支出 · ${all.length} 笔</span><div class="seg">${['month','year'].map((k,i)=>btn('scope',i?'年':'月','',scope===k?'chosen':'',k)).join('')}</div></div><strong>${yuan(sum)}</strong><div class="group ledgerBtns">${btn('plot','支出趋势','chart','textbtn')}${btn('billTypes','管理分类','settings','textbtn')}</div></div>
 <div class="columns expensecols"><section class="card"><div class="between"><h2>分类统计</h2>${billType?btn('billFilter','查看全部','','textbtn'):''}</div>${breakdown||empty('记一笔，看看钱花在哪里','chart')}</section>
 <section class="card"><div class="between"><h2 style="color:${billType?expenseColor(billType):'inherit'}">${esc(billType||'开销明细')}</h2><b>${billType?yuan(total(list)):''}</b></div>${records||empty('本期暂无开销','wallet')}</section></div>`
}
function amountToCents(raw){
 if(!/^\d{1,10}(\.\d{1,2})?$/.test(raw))throw Error('金额请保留至多两位小数');
 const [a,b='']=raw.split('.'),n=Number(a)*100+Number(b.padEnd(2,'0'));
 if(!n||n>1e11)throw Error('请输入有效的正数金额');return n
}
function expenseForm(e=null){
 popup(e?'编辑开销':'记一笔',field('金额（元）','amount',e?(e.cents/100).toFixed(2):'','text','required inputmode="decimal" placeholder="0.00" autofocus')+
 select('开销类型','type',[...data.types.map(x=>[x,x]),['','＋ 新建分类']],e?.type||billType||data.types[0])+'<div class="typeedit"><div class="typeRow">'+colorButton('')+'<input type="text" aria-label="新分类名称" name="newType" placeholder="新分类名称" maxlength="24"></div></div>'+
 field('时间','at',e?.at||dateTime(),'datetime-local','required')+field('备注','memo',e?.memo,'text','maxlength="240" placeholder="可选"'),f=>{
 const type=f.type||validateTitle(f.newType),v={id:e?.id||id(),cents:amountToCents(f.amount.trim()),type,at:f.at,memo:f.memo.trim()};
 const color=$('.colorDot').value;
 return change(d=>{
  if(!d.types.includes(type)){
   d.types.push(type);
   d.typeColors={...d.typeColors,[type]:color}
  }
  if(e)d.expenses[d.expenses.findIndex(a=>a.id===e.id)]=v;
  else d.expenses.push(v)
 },'已记录 '+yuan(v.cents),()=>{if(!trend){panelMonth=mon(v.at);billType=''}})
 },'保存',e?btn('delBill','删除','','danger',e.id):'');
 const form=$('#editor').elements;
 bindColors();
 form.type.onchange=()=>{form.newType.closest('.typeedit').hidden=!!form.type.value;form.newType.required=!form.type.value};form.type.onchange()
}
function typeForm(){
 const names=[...data.types,''];
 const fields=names.map((type,i)=>`<div class="typeedit"><div class="typeRow">
  ${colorButton(type)}<input type="text" aria-label="分类 ${i+1}" placeholder="新增分类" value="${esc(type)}" maxlength="24" ${type?'required':''}>
  ${type&&!data.expenses.some(e=>e.type===type)?ib('removeType','close','移除 '+type,String(i)):''}
 </div></div>`).join('');
 popup('管理分类','<div class="typeList"><p class="hint">点色块调色，点名称修改</p>'+fields+'</div>',()=>{
  const mapping=new Map(),colorsByName=new Map();
  modal.querySelectorAll('.typeedit').forEach((row,i)=>{
   if(row.hidden)return;
   const name=row.querySelector('[type=text]').value.trim();
   if(!name&&!names[i])return;
   if(!name||colorsByName.has(name))throw Error('分类名称不能为空或重复');
   mapping.set(names[i],name);
   colorsByName.set(name,row.querySelector('.colorDot').value)
  });
  if(!mapping.size)throw Error('至少保留一种分类');
  return change(d=>{
   d.types=[...colorsByName.keys()];
   d.typeColors=Object.fromEntries(colorsByName);
   d.expenses.forEach(e=>e.type=mapping.get(e.type))
  },'分类已保存',()=>billType='')
 });
 bindColors()
}

function billRows(list){
 const grouped=new Map();
 for(const e of list){const d=e.at.slice(0,10);if(!grouped.has(d))grouped.set(d,[]);grouped.get(d).push(e)}
 return Array.from(grouped,([day,rows])=>`<div class="billday"><div class="between"><b>${when(day)} · 周${zhDays[weekday(day)]}</b><span>${yuan(total(rows))}</span></div>
 ${rows.map(e=>`<button class="expense" data-act="editBill" data-id="${e.id}"><span class="coin" style="--accent:${expenseColor(e.type)}">${esc([...e.type][0])}</span><span>${esc(e.memo||e.type)}<small><span style="color:${expenseColor(e.type)}">${esc(e.type)}</span> · ${e.at.slice(11)}</small></span><b>${yuan(e.cents)}</b>${ic('right',16)}</button>`).join('')}</div>`).join('');
}

function spendingBars(rows,bins,types){
 const lookup=new Map(types.map((t,i)=>[t,i]));
 for(const b of bins){b.amount=0;b.parts=new Map()}
 for(const row of rows){
  const d=row.at.slice(0,10),b=bins.find(b=>d>=b.from&&d<=b.to);
  if(!b)continue;
  const i=lookup.get(row.type);
  b.parts.set(i,(b.parts.get(i)||0)+row.cents);b.amount+=row.cents
 }
 return bins.map(b=>({...b,parts:Array.from(b.parts).sort(([i],[j])=>i-j)}))
}
function showExpenses(){
 const {end,days,focus,tag}=trend,start=trendFrom();
 const all=data.expenses.filter(e=>e.at.slice(0,10)>=start&&e.at.slice(0,10)<=end).sort((a,b)=>b.at.localeCompare(a.at));
 const rows=all.filter(e=>!tag||e.type===tag);
 const annual=trend.preset===365&&!trend.custom;
 const intervals=annual?Array.from({length:12},(_,i)=>{
  const month=end.slice(0,4)+'-'+pad(i+1);
  return {from:month+'-01',to:monthEnd(month)}
 }):trendBins(days>180?12:31);
 const bins=spendingBars(rows,intervals,data.types);
 const peak=Math.max(1,...bins.map(b=>b.amount)),gap=Math.ceil(bins.length/6);
 const picked=bins.find(b=>b.from===focus),inBar=e=>!picked||e.at.slice(0,10)>=picked.from&&e.at.slice(0,10)<=picked.to;
 const list=rows.filter(inBar);
 const keys=data.types.map((t,i)=>({t,i,sum:total(all.filter(e=>inBar(e)&&e.type===t))})).filter(r=>r.sum||r.t===tag).sort((a,b)=>b.sum-a.sum);
 fullPage('支出趋势',trendNav()+`<section class="detailPlot" id="plot">
 <div class="between"><div><small>${picked?windowLabel(picked.from,picked.to):'区间支出'} · ${list.length} 笔</small><h1>${yuan(total(list))}</h1></div>${picked||tag?btn('resetPlot','看全部','','textbtn'):days>31&&!annual?'<small>'+Math.ceil(days/(days>180?12:31))+' 天 / 组</small>':''}</div>
 <div class="bars ${days>=20?'month':''}">${bins.map((b,i)=>`<button type="button" data-act="trendFocus" data-id="${b.from}" aria-label="${b.from} 至 ${b.to} ${yuan(b.amount)}" class="bar ${picked&&picked!==b?'mutebar':''} ${picked===b?'marked':''}"><span class="col">${b.parts.map(([idx,value])=>`<i style="height:${100*value/peak}%;background:${expenseColor(data.types[idx])}"></i>`).join('')}</span><small>${annual?i+1:i%gap===0||days<=7?days<=31?+b.from.slice(-2):b.from.slice(5).replace('-','/'):''}</small></button>`).join('')}</div>
 <div class="legendRow">${keys.map(({t,i,sum})=>btn('plotTag',`<i style="background:${expenseColor(t)}"></i><b style="color:${expenseColor(t)}">${esc(t)}</b> ${yuan(sum)}`,'',tag===t?'picked':'',i)).join('')}</div></section>
 <div class="between"><h2>支出明细</h2><small>${list.length} 笔</small></div><div>${billRows(list)||empty('暂无开销记录','wallet')}</div>`,null,null,null,'denseDetail spendingPage')
}
Object.assign(handlers,{
 plot:()=>{
  const now=today(),k=periodKey(),to=now.startsWith(k)?now:scope==='year'?k+'-12-31':monthEnd(k);
  openTrend('money',to,scope==='year'?365:30)
 },
 plotTag:i=>{trend.tag=trend.tag===data.types[i]?'':data.types[i];paintTrend(true)},
 resetPlot:()=>{trend.focus=trend.tag='';paintTrend(true)}
});
