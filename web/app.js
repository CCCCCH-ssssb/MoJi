'use strict';
const $=s=>document.querySelector(s), app=$('#app'), modal=$('#modal');
const paths={
 list:'M9 6h12M9 12h12M9 18h12M2 5l1.5 1.5L6 4M2 11l1.5 1.5L6 10M2 17l1.5 1.5L6 16',
 branch:'M5 4v10q0 2 2 2h6M5 8h10M13 16h8m-4-4v8',
 wallet:'M19 8V5a1 1 0 0 0-1-1H6a3 3 0 0 0 0 6h15v10H6a3 3 0 0 1-3-3V7M21 13h-5v4h5',
 bell:'M4 17h16l-2-3V9a6 6 0 0 0-12 0v5l-2 3M10 20q2 2 4 0M12 3V2',mail:'M3 5h18v14H3zM3 5l9 8 9-8',
 calendar:'M5 5h14a2 2 0 0 1 2 2v13H3V7a2 2 0 0 1 2-2ZM3 10h18M7 3v4M17 3v4M8 15l3 2 5-4',
 target:'M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5M12 12l8-8M16 8V4l4-3v3h3l-3 4Z',
 book:'M12 6Q6 3 2 5v14q5-2 10 1 5-3 10-1V5q-4-2-10 1v14',
 settings:'M4 6h16M4 12h16M4 18h16M8 4v4M16 10v4M10 16v4',
 plus:'M12 5v14M5 12h14',left:'M15 6l-6 6 6 6',right:'M9 6l6 6-6 6',close:'M6 6l12 12M18 6 6 18',check:'M5 12l5 5L20 7',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
 edit:'M14 6l4 4M4 20l4-1L20 7l-3-3L5 16Z',repeat:'M4 11V8a3 3 0 0 1 3-3h12M16 2l3 3-3 3M20 13v3a3 3 0 0 1-3 3H5m3 3-3-3 3-3',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 leaf:'M4 20Q2 4 20 3q2 18-13 15M4 21l11-11',down:'M6 9l6 6 6-6',
 flag:'M5 21V4q4-3 8 0t7 0v10q-4 3-7 0t-8 0',sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 chart:'M4 20V9M12 20V4M20 20v-7',box:'M4 4h16v16H4zM8 12l3 3 5-6',user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
 pen:'M4 20h16M6 16v-3L17 2l3 3L9 16z',more:'M5 12h.1M12 12h.1M19 12h.1',
};
const ic=(k,n=20)=>`<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${k==='more'?3.5:1.8}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0'), dateStr=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-'), dt=s=>new Date(s+'T12:00:00'), today=()=>dateTime().slice(0,10), mon=d=>d.slice(0,7), offset=(s,n)=>{let d=dt(s);d.setDate(d.getDate()+n);return dateStr(d)},moved=(s,n)=>{let d=dt(s);d.setDate(1);d.setMonth(d.getMonth()+n);return dateStr(d)},weekday=s=>(dt(s).getDay()+6)%7, startWeek=s=>offset(s,-weekday(s)), zhDays='一二三四五六日', dateName=s=>+s.slice(5,7)+'月'+ +s.slice(-2)+'日',monthName=m=>m.slice(0,4)+'年 '+ +m.slice(5,7)+'月', id=()=>Array.from(crypto.getRandomValues(new Uint32Array(3)),n=>n.toString(36)).join(''),monthEnd=m=>offset(moved(m+'-01',1),-1);
const blank=()=>({schemaVersion:2,promptTags:undefined,habits:[],logs:[],sleep:[],health:[],books:[],pages:[],categories:defaultTags(),reviewAlerts:defaultAlerts(),name:'CH',tasks:[],goals:[],notes:{},expenses:[],types:[...moneyTypes]}), colors=['#27846d','#e09a49','#8881c5','#5288b5','#ce7975','#78994d'];
let data=blank(),selected=today(),mini=mon(selected),page='board',filter='todo',scope='month',view='week',saving=false,panelMonth=mon(selected),signed=false,toastTimer;
const statusToast=$('#toast');
function toast(msg){const el=statusToast;(modal.open?modal:document.body).append(el);el.textContent=msg;el.classList.add('on');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('on'),2700)}
function btn(action,label,icon='',cls='',arg=''){return `<button type="button" class="${cls}" data-act="${action}" data-id="${esc(arg)}">${icon?ic(icon,18):''}${label}</button>`}
function ib(action,icon,title,arg='',cls=''){return `<button type="button" aria-label="${esc(title)}" title="${esc(title)}" class="ib ${cls}" data-act="${action}" data-id="${esc(arg)}">${ic(icon,19)}</button>`}
function tasksAt(s){return data.tasks.filter(t=>t.date===s)}
function stats(items){const done=items.filter(t=>t.done).length;return [done,items.length,items.length?Math.min(done===items.length?100:99,Math.round(100*done/items.length)):0]}
function meter(n,c='var(--pine)'){return `<div class="meter"><i style="width:${Math.min(n,100)}%;background:${c}"></i></div>`}
const aggregates=g=>['children','sum'].includes(g.mode);
function progress(g){
 if(g.mode==='number'&&g.source)return sourcedProgress(g);
 if(g.mode==='sum'){
  const total=data.goals.filter(h=>h.parent===g.id).reduce((v,h)=>v+Math.round(progress(h)[0]*100),0)/100;
  return [total,g.target,Math.min(100,Math.floor(total/g.target*100))];
 }
 if(g.mode==='tasks')return stats(data.tasks.filter(t=>t.goal===g.id&&inPeriod(t.date,g.period)));
 if(g.mode==='children')return stats(data.goals.filter(h=>h.parent===g.id).map(h=>{let [v,t]=progress(h);return {done:t>0&&v>=t}}));
 return [g.value,g.target,Math.min(100,Math.floor(g.value/g.target*100))];
}
function monthGrid(m,full=false){
 const first=startWeek(m+'-01'),days=Array.from({length:42},(_,i)=>offset(first,i));
 return `<div class="monthgrid ${full?'full':''}">${[...zhDays].map(d=>'<span>'+d+'</span>').join('')}${days.map(d=>{
 const list=tasksAt(d), [done,n]=stats(list);
 return `<button class="${mon(d)!==m?'muted ':''}${d===selected?'picked ':''}${d===today()?'now':''}" data-act="date" data-id="${d}" aria-label="${d}，${n}项"><b>${+d.slice(-2)}</b>${n?'<i class="'+(done===n?'finished':'')+'"></i>':''}${full&&n?'<small>'+done+'/'+n+'</small>':''}</button>`}).join('')}</div>`
}
function sidebar(){return `<aside><div class="brand"><img src="touch.png" width="38" height="38">磨磨唧记</div><nav>${nav()}</nav>
<div class="minical"><div class="between"><b>${monthName(mini)}</b><div>${ib('mini','left','上个月','-1')}${ib('mini','right','下个月','1')}</div></div>${monthGrid(mini)}</div>
<div class="profile">${btn('settings','<span class="avatar">'+esc([...data.name].slice(0,2).join(''))+'</span><span>'+esc(data.name)+'<small>'+'手机本地版'+'</small></span>','','profile-name')}${ib('settings','settings','设置与备份')}</div></aside>`}
function banner(){
 const [done,n,pct]=stats(tasksAt(selected)),date=dt(selected),sub=selected===today()?'今天':selected===offset(today(),1)?'明天':selected===offset(today(),-1)?'昨天':date.getFullYear()+'年';
 return `<button type="button" class="banner taskHero" data-act="page" data-id="day" aria-label="打开日历"><span class="viewpill">${ic("calendar",16)} 日历 ${ic("right",13)}</span><div class="eyebrow">${ic('sun',17)} ${sub} · 星期${zhDays[weekday(selected)]}</div><span class="date-title">${dateName(selected)}</span>
 <div class="dayprogress"><span>${n?'已完成 <strong>'+done+' / '+n+'</strong> 项任务':'暂未安排任务'}</span><b>${pct}%</b></div>${meter(pct)}</button>`
}
function tagColor(tag){return data.categories.find(c=>c.name===tag)?.color||colors[0]}
const sortT=(a,b)=>(a.date+(a.time||'00:00')).localeCompare(b.date+(b.time||'00:00'));
function empty(t,k='leaf'){return `<div class="empty">${ic(k,29)}<p>${t}</p></div>`}
function goalRow(g,compact=false){
 const [v,t,p]=progress(g),unit=['number','sum'].includes(g.mode)?g.unit:'项',color=colors[g.c],parent=data.goals.find(a=>a.id===g.parent);
 return `<div data-goal="${g.id}" class="goalrow" style="--accent:${color}"><button data-act="editGoal" data-id="${g.id}" class="goalbody"><div class="between"><strong><i></i>${esc(g.title)}</strong><b>${p}%</b></div>${meter(p,color)}<div class="meta">${v} / ${t} ${esc(unit)}${g.source?' · 自动统计':parent?' · '+esc(parent.title):g.mode==='sum'?' · 月度累计':g.mode==='children'?' · 月度目标':g.mode==='tasks'?' · 关联任务':''}</div></button>${compact?'':g.source?ib('sourceView','right','查看来源',g.id):g.mode==='number'?ib('increase','plus','记录进度',g.id,'roundplus'):ib('linked','right','查看关联内容',g.id)}</div>`
}
function monthlyStrip(){
 const m=mon(selected),list=data.goals.filter(g=>g.period===m),n=list.length;
 const done=list.filter(g=>progress(g)[2]===100).length;
 return `<button class="monthlyStrip" data-act="toGoals">${ic('target',19)}<b>${+m.slice(-2)} 月目标</b>${n?meter(list.reduce((s,g)=>s+progress(g)[2],0)/n):'<span></span>'}<small>${n?'达成 '+done+' / '+n:'制定目标'}</small>${ic('right',16)}</button>`
}
function periods(){
 const label=scope==='quarter'?periodKey().replace('-',' '):prettyPeriod(periodKey());
 return `<div class="between period ${['goal','review'].includes(page)?'reviewperiod':''}"><div class="group">${ib('period','left','上一个周期','-1')}<button class="periodlabel" data-act="choosePeriod">${label}</button>${ib('period','right','下一个周期','1')}</div><div class="seg">${btn('scope',['goal','review'].includes(page)?'月':'月度','',scope==='month'?'chosen':'','month')}${['goal','review'].includes(page)?btn('scope','季','',scope==='quarter'?'chosen':'','quarter'):''}${btn('scope',['goal','review'].includes(page)?'年':'年度','',scope==='year'?'chosen':'','year')}</div></div>`
}
const periodKey=()=>scope==='month'?panelMonth:scope==='quarter'?quarterOf(panelMonth):panelMonth.slice(0,4);
function summaries(){
 const k=periodKey(),a=data.tasks.filter(t=>inPeriod(t.date,k)),[done,n,p]=stats(a),g=data.goals.filter(g=>g.period===k),achieved=g.filter(a=>progress(a)[2]===100).length;
 return `<section class="overview">${[['任务完成率',p+'%'],['完成任务',done+' / '+n],['达成目标',achieved+' / '+g.length]].map(([k,v])=>`<div><span>${k}</span><strong>${v}</strong></div>`).join('')}</section>`
}
function goalsPage(){
 const gs=data.goals.filter(g=>g.period===periodKey());
 return periods()+summaries()+`<section class="card goals big"><div class="between"><h2>${scope==='month'?'月度':scope==='quarter'?'季度':'年度'}目标</h2></div>${gs.map(g=>goalRow(g)).join('')||empty('添加一个你想在这'+(scope==='month'?'个月':scope==='quarter'?'个季度':'一年')+'完成的目标','target')}</section>`+(scope==='year'?yearMap():'')
}
function yearMap(){
 return `<section class="card yearmap"><h2>每月进展</h2><div class="months">${Array.from({length:12},(_,i)=>{const k=panelMonth.slice(0,5)+pad(i+1),g=data.goals.filter(g=>g.period===k),[v,n,p]=stats(data.tasks.filter(t=>mon(t.date)===k));return `<button data-act="openMonth" data-id="${k}"><b>${i+1} 月</b><span>目标 ${g.filter(g=>progress(g)[2]===100).length}/${g.length}</span>${meter(p)}<small>任务 ${v}/${n}</small></button>`}).join('')}</div></section>`
}
function reviewPage(){
 const k=periodKey(),notes=Object.keys(data.notes).filter(d=>inPeriod(d,k)&&d!==k).sort().reverse(),all=data.tasks.filter(t=>inPeriod(t.date,k)).sort(sortT);
 const grouped=Object.create(null);all.forEach(t=>(grouped[t.tag]??=[]).push(t));
 return periods()+summaries()+`<div class="columns"><div class="stack"><section class="card journal"><div class="between"><h2>${scope==='year'?'年度':scope==='quarter'?'季度':'月度'}复盘</h2><div class="group">${ib('alerts','bell','复盘提醒')}${ib('note','pen','编辑复盘',k)}</div></div><button class="journal-body" data-act="note" data-id="${k}">${esc(data.notes[k]||'写下这段时间的收获、遗憾和下一步计划…')}</button></section>
 ${reviewHabits(k)}${goalReflections(k)}<section class="card journal"><h2>历史手记</h2>${notes.map(s=>`<button class="entry" data-act="note" data-id="${s}"><b>${s}</b><span>${esc(data.notes[s])}</span></button>`).join('')||empty('日程页写下的小记会显示在这里','book')}</section></div>
 <div class="stack"><section class="card categories"><div class="between"><h2>分类完成情况</h2></div>${Object.entries(grouped).map(([tag,a])=>{const [d,n,p]=stats(a);return '<div class="category"><div class="between"><span>'+esc(tag)+'</span><b>'+d+' / '+n+'</b></div>'+meter(p,tagColor(tag))+'</div>'}).join('')||empty('本期暂无任务','chart')}</section>
 ${all.some(t=>t.failedAt)?'<section class="card categories"><h2>失败记录</h2>'+all.filter(t=>t.failedAt).map(t=>taskRow(t,true)).join('')+'</section>':''}
 <section class="card categories"><div class="between"><h2>待办任务</h2></div>${all.some(pending)?all.filter(pending).map(t=>taskRow(t,true)).join(''):empty('本期没有待办任务')}</section></div></div>`+(scope==='year'?yearMap():'')
}
function fullPage(title,body,submit,save,extra,kind=''){
 popup(title,body,submit,save,extra,'fullPage '+kind)
}
function dismiss(){
 if(typeof exitTrend==='function'&&exitTrend())return;
 if(modal.dataset.dirty==='1'&&!confirm('放弃尚未保存的笔记更改？'))return;
 if(unlockedTitles&&!modal.classList.contains('privateRows'))return privateRows();
 modal.close();if(privateOpen)conceal()
}
modal?.addEventListener?.('cancel',e=>{e.preventDefault();dismiss()});
modal?.addEventListener?.('close',()=>{if(!modal.open){app.inert=false;document.activeElement?.blur?.()}});
function popup(title,body,submit,save='保存',extra='',screen=''){
 if(screen&&!screen.includes('denseDetail')&&typeof trend!=='undefined')trend=null;
 if(typeof discardAI==='function')discardAI();
 if(modal.open)modal.close();modal.dataset.dirty='';modal.className=screen;app.inert=!!screen;
 modal.classList.toggle('confirmRed',save==='确认删除');
 modal.scrollTop=0;document.body.append(statusToast);statusToast.classList.remove('on');modal.innerHTML=`<form id="editor"><div class="between dialoghead"><h2>${title}</h2>${ib('close','close','关闭')}</div><div class="fields">${body}</div>${submit?'<footer>'+extra+btn('close','取消','','outline')+'<button class="primary" type="submit">'+save+'</button></footer>':''}</form>`;if(screen){
  const head=$('.dialoghead');
  head.innerHTML=ib('close','left','返回')+'<h2>'+title+'</h2><span class="headEnd"></span>';
  if(screen.includes('writer')){
   const footer=$('#editor footer'),ok=footer.querySelector('[type=submit]');
   ok.innerHTML=ic('check',24);ok.setAttribute('aria-label','保存');
   $('.headEnd').append(...footer.querySelectorAll('.danger'),ok);footer.remove()
  }
  modal.show()
 }else modal.showModal();
 if(!modal.querySelector('[data-act=periodNow],[data-act=jumpToday],[data-act=healthNow]')){
  modal.querySelectorAll('input[type=date],input[type=month],input[type=datetime-local],input[type=number][name=period]').forEach(input=>{
   if(input.readOnly)return;
   const label=input.closest('label');if(!label||label.firstChild.nodeType!==3)return;
   const caption=document.createElement('span');caption.className='fieldCaption';
   const title=input.type==='month'?'本月':input.type==='number'?'今年':'今天';
   caption.innerHTML='<span>'+esc(label.firstChild.textContent)+'</span>'+btn('fillToday',title,'','dateReset',input.name);
   label.firstChild.replaceWith(caption)
  })
 }
 $('#editor').onsubmit=async ev=>{ev.preventDefault();if(!saving&&submit){const fd=new FormData(ev.currentTarget);try{await submit(Object.fromEntries(fd.entries()),fd)}catch(e){toast(e.message)}}};
}
function field(label,name,value='',type='text',opts=''){return `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${opts}></label>`}
function area(label,name,value,placeholder=''){return `<label>${label}<textarea name="${name}" maxlength="12000" placeholder="${esc(placeholder)}">${esc(value)}</textarea></label>`}
function select(label,name,items,value){return `<label>${label}<select name="${name}">${items.map(([v,l])=>'<option value="'+esc(v)+'" '+(v===value?'selected':'')+'>'+esc(l)+'</option>').join('')}</select></label>`}
function validateTitle(v){if(!v.trim())throw Error('请填写名称');return v.trim()}
function goalForm(g=null,kind=scope){
 const year=g?g.period.length===4:kind==='year',quarter=g?isQuarter(g.period):kind==='quarter',period=g?.period||(year?panelMonth.slice(0,4):quarter?quarterOf(panelMonth):panelMonth);
 const modes=[['tasks','按关联任务完成比例'],['number','数值 · 手动或自动统计'],...(year?[['children','按达成的月度目标比例'],['sum','累加月度实际数值']]:[])];
 const parents=m=>[['','不关联'],...data.goals.filter(x=>x.period===m.slice(0,4)).map(x=>[x.id,x.title])];
 popup(g?'编辑目标':year?'新建年度目标':quarter?'新建季度目标':'新建月度目标',field('目标名称','title',g?.title,'text','required maxlength="100" placeholder="想达成什么？" autofocus')+
 (quarter?field('季度','period',period,'text','readonly'):field(year?'年份':'月份','period',period,year?'number':'month',g?'readonly':year?'required min="1900" max="2200"':'required min="1900-01" max="2200-12"'))+
 (!year&&!quarter?select('所属年度目标','parent',parents(period),g?.parent||'')+'<p class="hint">年度目标采用月度汇总时，进度会自动更新。</p>':'')+
 select('进度方式','mode',modes,g?.mode||'tasks')+'<div id="numbers">'+select("数据来源","source",goalSources(),g?.source||"")+'<div class="pair">'+field('目标值','target',g?.target||10,'number','min="0.01" step="0.01" max="1000000000"')+field('当前值','value',g?.value||0,'number','min="0" step="0.01" max="1000000000"')+'</div>'+field('单位','unit',g?.unit||'次','text','maxlength="12"')+'</div><p class="hint" id="modehint"></p>'+
 '<div><span class="label">颜色</span><div class="swatches">'+colors.map((c,i)=>'<label><input type="radio" name="c" value="'+i+'" '+(i===(g?.c??0)?'checked':'')+'><span style="background:'+c+'">'+ic('check',16)+'</span></label>').join('')+'</div></div>'+area('说明','memo',g?.memo||'','可选，例如完成标准'),async f=>{
 const next={id:g?.id||id(),title:validateTitle(f.title),period:f.period,source:f.mode==='number'?f.source:'',parent:f.parent||'',target:Number(f.target)||10,value:Number(f.value)||0,mode:f.mode,unit:f.unit||'次',c:Number(f.c),memo:f.memo};
 if(next.parent&&data.goals.some(h=>h.id===next.parent&&h.mode==='sum'&&h.unit!==next.unit))throw Error('请使用与年度目标一致的单位');
 if(next.mode==='sum'&&data.goals.some(h=>h.parent===next.id&&(h.mode!=='number'||h.unit!==next.unit)))throw Error('请先把关联月度目标全部设为手动数值，且单位与年度目标一致');
 if(g&&aggregates(next)&&data.tasks.some(t=>t.goal===g.id))throw Error('请先解除直接关联的任务，再切换为按月汇总');
 await change(d=>{if(g)Object.assign(d.goals.find(x=>x.id===g.id),next);else d.goals.push(next)},'目标已保存',()=>{panelMonth=year?next.period+panelMonth.slice(4):quarter?mon(periodBounds(next.period)[0]):next.period;scope=year?'year':quarter?'quarter':'month';page='goal'});
 },'保存',g?btn('delGoal','删除','','danger',g.id):'');
 const form=$('#editor').elements;
 const show=()=>{
  const parent=data.goals.find(h=>h.id===form.parent?.value);
  const grouped=parent?.mode==='sum';
  if(grouped){form.mode.value='number';form.unit.value=parent.unit;if(form.source.value&&sourceUnit(form.source.value)!==parent.unit)form.source.value=''}
  form.mode.options[0].disabled=grouped;
  form.unit.readOnly=grouped;
  const mode=form.mode.value,numeric=mode==='number'||mode==='sum';
  $('#numbers').hidden=!numeric;
  form.unit.disabled=form.target.disabled=!numeric;
  form.source.parentElement.hidden=mode!=='number';
  const auto=mode==='number'&&form.source.value;
  form.value.parentElement.hidden=form.value.disabled=mode!=='number'||!!auto;
  form.unit.readOnly=grouped||!!auto;
  if(auto)form.unit.value=sourceUnit(auto);

  form.target.required=numeric;
  form.unit.required=numeric;
  $('#modehint').textContent=grouped?'按年度目标的单位记录，当前值会计入全年累计。':{
   tasks:'已勾选任务数 ÷ 关联任务数。没有关联任务时为 0%。',
   children:'达成的月度目标数 ÷ 全部关联月度目标数。',
   sum:'累加关联月度目标的当前值，再除以年度目标值。单位须一致，超额部分也计入全年。',
   number:auto?'自动统计本期实际记录，修改原始记录会同步更新。':'用「＋」累加进度，也可以直接修改当前值。'
  }[mode];
 };
 if(!year&&!quarter){
  form.period.onchange=()=>{form.parent.innerHTML=parents(form.period.value).map(([k,l])=>'<option value="'+k+'">'+esc(l)+'</option>').join('');show()};
  form.parent.onchange=show;
 }
 form.source.onchange=form.mode.onchange=show;show();
}

function noteForm(k){
 popup(prettyPeriod(k)+(k.length===10?' · 小记':' · 复盘'),area('内容','content',data.notes[k]||'','这段时间有什么收获？接下来想改变什么？')+'<p class="hint">保存空白内容可移除这条手记。</p>',f=>change(d=>{if(f.content.trim())d.notes[k]=f.content.trim();else delete d.notes[k]},'手记已更新'));$('textarea').focus();
}
function search(){
 popup('搜索任务',field('按名称、分类或备注搜索','q','','search','autofocus placeholder="输入关键词"')+'<div id="results"></div>');
 const q=$('input[name=q]');q.oninput=()=>{const x=q.value.toLowerCase().trim();$('#results').innerHTML=data.tasks.filter(t=>[t.title,t.tag,t.memo,t.reason,t.date,...t.subs.map(s=>s.title)].join(' ').toLowerCase().includes(x)).sort(sortT).reverse().map(t=>taskRow(t,true)).join('')||empty('没有找到任务','search')};q.oninput()
}
function valid(d){
 const str=x=>typeof x==='string', s=x=>str(x)&&/^[a-zA-Z0-9_-]{1,80}$/.test(x),date=x=>str(x)&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&dateStr(dt(x))===x,pk=x=>str(x)&&[4,7].includes(x.length)&&date(x+(x.length===4?'-01-01':'-01'));
 if(!d||!str(d.name)||!Array.isArray(d.tasks)||!Array.isArray(d.goals)||!d.notes||Object.getPrototypeOf(d.notes)!==Object.prototype)return false;
 const ids=new Set(),unique=k=>s(k)&&!ids.has(k)&&ids.add(k);
 return habitValid(d,unique,date)&&configValid(d)&&validSleep(d.sleep,date)&&booksValid(d,unique,date)&&healthValid(d,unique,date)&&extraValid(d,unique,date)&&d.goals.every(g=>g&&unique(g.id)&&(pk(g.period)||isQuarter(g.period))&&str(g.title)&&str(g.memo)&&str(g.parent)&&str(g.unit)&&Number.isFinite(g.target)&&g.target>0&&Number.isFinite(g.value)&&g.value>=0&&Number.isInteger(g.c)&&!!colors[g.c]&&['tasks','number','children','sum'].includes(g.mode)&&(!aggregates(g)||g.period.length===4)&&(!g.parent||g.period.length===7&&!isQuarter(g.period)&&d.goals.some(a=>a.id===g.parent&&a.period===g.period.slice(0,4)&&(a.mode!=='sum'||g.mode==='number'&&a.unit===g.unit))))&&d.tasks.every(t=>t&&unique(t.id)&&date(t.date)&&[t.title,t.time,t.tag,t.memo,t.goal,t.series].every(str)&&(!t.time||/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time))&&typeof t.done==='boolean'&&(!t.goal||d.goals.some(g=>g.id===t.goal&&!aggregates(g)&&inPeriod(t.date,g.period))))&&Object.entries(d.notes).every(([k,v])=>(date(k)||pk(k)||isQuarter(k))&&str(v));
}
function pick(d){selected=d;mini=mon(d);panelMonth=mini}
const handlers={
 goToday:()=>{pick(today());page='day';render()},
 date:k=>{pick(k);page='day';filter='todo';scrollToTime=eventsOn(k)[0]?.t.time||'09:00'},today:()=>{pick(today());filter='todo';scrollToTime=eventsOn(today())[0]?.t.time||'09:00'},mini:k=>{mini=mon(moved(mini+'-01',+k))},
 step:k=>{pick(view==='week'?offset(selected,7*+k):moved(selected,+k))},view:k=>view=k,filter:k=>filter=k,
 period:k=>panelMonth=mon(moved(panelMonth+'-01',+k*(scope==='year'?12:scope==='quarter'?3:1))),scope:k=>scope=k,openMonth:k=>{scope='month';panelMonth=k},toGoals:()=>{panelMonth=mon(selected);scope='month';page='goal';window.scrollTo(0,0)},
 jump:()=>popup('跳转日期',field('日期','date',selected,'date','required min="1900-01-01" max="2200-12-31"'),f=>{pick(f.date);modal.close();render()},'跳转',btn('jumpToday','今天','','textbtn')),
 jumpToday:()=>{modal.close();handlers.today();render()},
 choosePeriod:()=>{
  const y=panelMonth.slice(0,4),nowLabel={month:'本月',quarter:'本季度',year:'今年'}[scope];
  const entry=scope==='month'?field('月份','m',panelMonth,'month','required min="1900-01" max="2200-12"'):
   field('年份','y',y,'number','required min="1900" max="2200" inputmode="numeric"')+
   (scope==='quarter'?select('季度','q',[1,2,3,4].map(n=>[String(n),'第 '+n+' 季度']),quarterOf(panelMonth).slice(-1)):'');
  popup('选择周期',entry,f=>{
   panelMonth=f.m||f.y+'-'+(f.q?pad((+f.q-1)*3+1):panelMonth.slice(-2));
   modal.close();render()
  },'跳转',btn('periodNow',nowLabel,'','textbtn'))
 },
 periodNow:()=>{panelMonth=mon(today());modal.close();render()},
 fillToday:name=>{
  const input=$('#editor').elements.namedItem(name);
  if(!input||input.disabled||input.readOnly)return;
  input.value=input.type==='datetime-local'?today()+'T'+(input.value.slice(11,16)||dateTime().slice(-5)):
   input.type==='month'?mon(today()):input.type==='number'?today().slice(0,4):today();
  input.dispatchEvent(new Event('change',{bubbles:true}))
 },
 editTask:k=>taskForm(data.tasks.find(t=>t.id===k)),

 delTask:k=>{const t=data.tasks.find(t=>t.id===k);popup('删除任务','<p>将删除「'+esc(t.title)+'」。</p>'+(t.series?select('删除范围','range',[['one','仅本次'],['future','本次及之后的同组任务（含已完成）']],'one'):''),f=>change(d=>{d.tasks=d.tasks.filter(x=>x.id!==k&&!(f.range==='future'&&x.series===t.series&&x.date>=t.date))},'任务已删除'),'确认删除')},
 addGoal:k=>goalForm(null,k||scope),editGoal:k=>goalForm(data.goals.find(g=>g.id===k)),
 delGoal:k=>popup('删除目标','<p>已有任务和下级目标会保留，仅解除关联。</p>',()=>change(d=>{d.goals=d.goals.filter(g=>g.id!==k);d.goals.forEach(g=>{if(g.parent===k)g.parent=''});d.tasks.forEach(t=>{if(t.goal===k)t.goal=''})},'目标已删除'),'确认删除'),
 increase:k=>{const g=data.goals.find(g=>g.id===k);popup('记录进度','<p>'+esc(g.title)+' · '+g.value+' / '+g.target+' '+esc(g.unit)+'</p>'+field('本次增加','inc',1,'number','required min="0.01" max="1000000000" step="0.01" autofocus'),f=>change(d=>{d.goals.find(g=>g.id===k).value=+(g.value+Number(f.inc)).toFixed(2)},'进度已更新'))},
 linked:k=>{const g=data.goals.find(g=>g.id===k),children=aggregates(g);popup(esc(g.title),children?(data.goals.filter(h=>h.parent===k).map(h=>goalRow(h,true)).join('')||empty('创建月度目标时选择此年度目标'))+btn('child','关联新月度目标','plus','addline',k):(data.tasks.filter(t=>t.goal===k).sort(sortT).map(t=>taskRow(t,true)).join('')||empty('暂无关联任务'))+btn('linkTask','添加关联任务','plus','addline',k))},
 child:k=>{goalForm(null,'month');const ref=$('#editor').elements.parent;ref.value=k;ref.onchange()},
 linkTask:k=>{const g=data.goals.find(h=>h.id===k);taskForm(null,k,{date:inPeriod(today(),g.period)?today():periodBounds(g.period)[0]})},
 note:noteForm,search,settings,close:dismiss,

};
document.addEventListener('click',async e=>{const el=e.target.closest('button[data-act]');if(!el||saving)return;const k=el.dataset.act;try{await handlers[k](el.dataset.id);if(['page','date','today','mini','step','view','filter','period','scope','openMonth','toGoals'].includes(k))render()}catch(err){toast(err.message)}});
async function change(mut,msg,after,keep=false){
 if(saving)return;saving=true;
 try{
 const next=JSON.parse(JSON.stringify(data));mut(next);if(!valid(next))throw Error('请检查日期、数值或目标关联');
 persist(next);
 data=next;if(!keep)modal.close();if(after)after();if(!keep&&typeof resumeTrend==='function')resumeTrend();render();
 if(keep&&modal.open){if(modal.querySelector('[data-act=slot]'))return agenda(selected);const q=$('input[name=q]');if(q)q.oninput();else{const task=modal.querySelector('.taskbody');if(task){const t=data.tasks.find(t=>t.id===task.dataset.id);if(t?.goal)handlers.linked(t.goal)}}}
 if(msg)toast(msg)
 }catch(e){toast('未保存：'+e.message)}finally{saving=false}
}
