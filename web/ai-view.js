'use strict';
// The model controls text, never HTML, URLs or actions. Render complete markers only.
function answerHTML(text){
 if(typeof text!=='string')return '';
 const blocks=[];
 let group='',lines=[];
 function flush(){
  if(!lines.length)return;
  const body=group==='p'?lines.join('\n'):lines.map(line=>'<li>'+line+'</li>').join('');
  blocks.push('<'+group+'>'+body+'</'+group+'>');
  lines=[]
 }
 for(const line of text.split(/\r?\n/)){
  if(!line.trim()){if(group==='p')flush();continue}
  const list=/^\s*(?:([-*+])|\d+[.)、])\s+/.exec(line);
  const kind=list?(list[1]?'ul':'ol'):'p';
  if(kind!==group)flush();
  group=kind;
  const body=list?line.slice(list[0].length):line;
  lines.push(esc(body).replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>'))
 }
 flush();
 return blocks.length?'<div class="aiText">'+blocks.join('')+'</div>':''
}
function displayAnswer(value){
 $('#agentStatus').innerHTML=answerHTML(value)
}

// Size after restoring a draft, inserting a tag, typing and reflowing after rotation.
function fitComposer(){
 const input=$('#askText');
 const feed=$('#chatFeed');
 const resize=()=>{
  const follow=feed&&feed.scrollHeight-feed.clientHeight-feed.scrollTop<40;
  const top=input.scrollTop;
  input.style.height='0px';
  input.style.height=input.scrollHeight+'px';
  input.scrollTop=input.selectionEnd===input.value.length?input.scrollHeight:top;
  if(follow)feed.scrollTop=feed.scrollHeight
 };
 input.oninput=resize;
 resize();
 if(window.ResizeObserver){
  let width=input.clientWidth;
  const observer=new ResizeObserver(()=>{
   if(input.clientWidth!==width){width=input.clientWidth;resize()}
  });
  observer.observe(input);
  agentSession.sizer=observer
 }
}

// Build the permission card from the outgoing payload only, without a second database lookup.
function recordPreview(p){
 const rows=[];
 const join=(...parts)=>parts.filter(Boolean).join(' · ');
 const at=value=>value?.replace('T',' ');
 function row(title,info,value='',body=''){
  rows.push(`<div class="shareRow">
   <span>${esc(title)}${info?'<small>'+esc(info)+'</small>':''}</span>
   ${value?'<b>'+esc(value)+'</b>':''}
   ${body?'<p>'+esc(body)+'</p>':''}</div>`)
 }
 const channel={message:'消息',ring:'响铃',email:'邮件'};
 function task(t,depth=0){
  const state=t.done?'已完成':t.failedAt?'已失败':'待办';
  const times=t.occurrences?.map(x=>x.date).join('、')||t.date;
  const alarm=t.remind?join(channel[t.channel]||'消息',t.lead?'提前 '+t.lead+' 分钟':'准时',
    t.channel==='ring'?'最多延后 '+(t.maxRepeats??2)+' 次':''):'';
  row((depth?'↳ ':'')+t.title,join(times,t.time,t.duration&&t.duration+' 分钟',t.due&&'截止 '+at(t.due),
   t.tag,t.labels?.join('、'),alarm),state,join(t.memo,t.reason,t.finished&&'完成于 '+at(t.finished)));
  t.subs?.forEach(child=>task(child,depth+1))
 }
 for(const t of p.tasks||[]){
  if(p.summaryOnly)row(t.group,t.period+' · 共 '+t.count+' 项','完成 '+t.completed+' · 失败 '+t.failed);
  else task(t)
 }
 for(const r of p.expenses||[]){
  if(p.summaryOnly)row(r.group,r.period+' · '+r.count+' 笔','¥'+r.amount);
  else row(r.memo||r.type,join(at(r.at),r.memo&&r.type),'¥'+r.amount)
 }
 for(const r of p.health||[]){
  if(p.summaryOnly)row(r.group==='food'?'饮食':'运动',join(r.period,r.count+' 条',r.minutes&&r.minutes+' 分钟'),r.kcal+' 千卡');
  else row(r.title,join(at(r.at),r.kind==='food'?'饮食':'运动',r.minutes&&r.minutes+' 分钟'),
   r.unknownEnergy?'未填热量':(r.estimated?'约 ':'')+r.kcal+' 千卡',r.memo)
 }
 for(const r of p.sleep||[])row('睡眠',at(r.start)+' 至 '+at(r.end),Math.floor(r.minutes/60)+' 小时 '+r.minutes%60+' 分钟');
 for(const g of p.goals||[]){
  if(p.summaryOnly)row(g.group,g.period+' · 共 '+g.count+' 项','达成 '+g.completed);
  else row(g.title,join(g.period,g.progress?.slice(0,2).join(' / ')+g.unit),g.progress?.[2]+'%',join(g.memo,g.reflection))
 }
 for(const h of p.habits||[]){
  const time=timeBased(h);
  const target=time?h.target+' 前':({min:'≥ ',max:'≤ ',range:''})[h.rule]+h.target+(h.rule==='range'?'–'+h.upper:'')+h.unit;
  row(h.title,join(h.start+' 至 '+(h.end||'长期'),h.remind&&h.remind+' 提醒'),cycles[h.cycle]+target);
  for(const log of h.records)row('↳ '+h.title,log.date,time?log.value:log.value+h.unit,log.memo)
 }
 for(const [date,content] of Object.entries(p.notes||{}))row(date.length===10?'每日小记':'复盘',date,'',content);
 for(const page of p.pages||[])row(page.title,join(page.bookName,at(page.updated)),'',page.body);
 for(const book of p.books||[])row(book.name,'笔记本',colors[book.c]);
 for(const [key,items] of Object.entries(p.categories||{})){
  for(const item of items)row(item.name,key==='task'?'任务分类':'开销分类',item.color)
 }
 if(p.taskCategories)row('任务分类',p.taskCategories.join('、'));
 if(p.expenseCategories)row('开销分类',p.expenseCategories.join('、'));
 if(p.reviewAlerts){
  const r=p.reviewAlerts;
  row('复盘提醒',join(r.month&&'月末',r.quarter&&'季末',r.year&&'年末')||'未开启',
    join(r.time,channel[r.channel],r.seconds&&r.seconds+' 秒'))
 }
 return rows.length?'<div class="shareList">'+rows.join('')+'</div>':'<small>没有符合条件的记录</small>'
}
