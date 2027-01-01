'use strict';
// Private rows are opaque to every skill. Only the application merges them on commit.
function publicPlan(){
 const pages=data.pages.filter(p=>p.locked===false).map(({id,book,title,body,updated})=>({id,book,title,body,updated,locked:false}));
 return JSON.parse(JSON.stringify({...data,pages}))
}
function applyAIPlan(d,plan){
 const pages=plan.pages.slice();
 if(pages.some(p=>p.locked!==false||'blob' in p))throw Error('只能修改普通笔记');
 const kept=new Set(plan.books.map(b=>b.id));
 if(d.pages.some(p=>p.locked&&!kept.has(p.book)))throw Error('笔记本非空，无法删除');
 for(let i=0;i<d.pages.length;i++)if(d.pages[i].locked)pages.splice(i,0,d.pages[i]);
 Object.assign(d,plan,{pages})
}
function need(access,key){
 if(!access.has(key))throw Error('需要先附带相关数据，再确认修改')
}
function resolveAction(raw,refs,access){
 if(!raw||typeof raw.skill!=='string')throw Error('无效的操作类型');
 const {ref,...a}=raw;
 if(ref!=null&&(typeof ref!=='string'||!ref||ref.length>60||refs.has(ref)))throw Error('无效或重复的临时引用');
 function resolve(value){
  if(typeof value!=='string')throw Error('请核对关联编号');
  if(!value)return '';
  const alias=value.startsWith('@');
  const key=alias?refs.get(value.slice(1)):access.has(value)?value:refs.get(value)||value;
  if(alias&&!key)throw Error('临时引用不存在，请先创建带 ref 的记录，再用 @ref 关联');
  need(access,key);return key
 }
 for(const key of ['id','parentTask','goal','parent','habit'])if(a[key]!=null)a[key]=resolve(a[key]);
 if(a.habitIds!=null){
  if(!Array.isArray(a.habitIds))throw Error('习惯关联应为列表');
  a.habitIds=a.habitIds.map(resolve)
 }
 if(a.skill==='goal'&&a.source?.includes(':')){
  const [mode,key]=a.source.split(':');a.source=mode+':'+resolve(key)
 }
 return a
}
function goalLinks(d,g){
 const info=[];
 if(g.reflection!=null){
  if(typeof g.reflection!=='string'||g.reflection.length>12000)throw Error('请核对复盘内容');
  if(g.reflection)info.push('复盘：'+g.reflection)
 }
 if(g.c!=null&&(!Number.isInteger(g.c)||!colors[g.c]))throw Error('目标色号应为 0–5');
 if(g.habitIds){
  const [start,end]=periodBounds(g.period);
  for(const key of g.habitIds){
   const h=d.habits.find(h=>h.id===key);
   if(!h||h.start>end||h.end&&h.end<start)throw Error('目标与习惯日期没有交集');
   info.push('关联习惯：'+h.title)
  }
  if(!g.habitIds.length)info.push('不关联习惯')
 }
 if(g.source){
  const [mode,key]=g.source.split(':');
  if(key){
   const h=d.habits.find(h=>h.id===key);
   if(!h||!['ok','sum'].includes(mode)||mode==='sum'&&!['check','count'].includes(h.source))throw Error('无法使用该习惯作为统计来源');
   g.unit=mode==='ok'?cycles[h.cycle].slice(1):h.unit;
   info.push((mode==='ok'?'达标周期：':'累加：')+h.title)
  }else if(isSport(mode)){g.unit='次';info.push('运动统计：'+sports[mode])}
  if(g.mode!=='number')throw Error('自动统计需要数值目标')
 }
 return info.join(' · ')
}
function readTime(v){
 if(typeof v!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))throw Error('请用 HH:mm 表示时间');
 return toMin(v)
}
function routine(d,a,old,access){
 if(a.remove){
  if(d.goals.some(g=>g.habitIds?.includes(a.id)||g.source?.endsWith(':'+a.id)))throw Error('请先解除习惯的目标关联');
  const logs=d.logs.filter(r=>r.habit===a.id);
  logs.forEach(r=>need(access,r.id));
  d.logs=d.logs.filter(r=>r.habit!==a.id);d.habits=d.habits.filter(h=>h!==old);
  return {detail:old.title+' · 同时删除 '+logs.length+' 条打卡'}
 }
 // 未指定方式的限制型习惯按累计创建，避免静默将“不超过”改写成“至少”。
 const limited=a.rule==='max'||a.rule==='range';
 const h=old||{id:id(),source:limited?'count':'check',start:today(),end:'',cycle:'day',rule:'min',target:1,unit:'次',upper:0,remind:'',pauses:[],withNote:false};
 const before=old?old.title+' · '+cycles[old.cycle]+' '+habitTarget(old)+' → ':'';
 const prior=h.source;
 if(old&&a.source&&a.source!==prior)throw Error('请新建另一种类型的习惯以保留历史记录');
 const attached=d.goals.some(g=>g.source?.endsWith(':'+h.id));
 if(attached&&(a.unit&&a.unit!==h.unit||a.cycle&&a.cycle!==h.cycle))throw Error('请先解除自动统计关联');
 h.title=aiText(a.title??h.title,60);
 for(const k of ['source','cycle','rule','upper','start','end','remind','unit','withNote'])if(a[k]!=null)h[k]=a[k];
 if(!Object.hasOwn(habitTypes,h.source)&&h.source!=='sleep'&&!isSport(h.source))throw Error('请选择有效的习惯类型');
 if(typeof h.withNote!=='boolean'||typeof h.remind!=='string'||typeof h.end!=='string')throw Error('习惯参数无效');
 if(h.remind)readTime(h.remind);
 if(timeBased(h)){
  h.cycle='day';h.rule='max';h.unit='';
  if(!old||a.target!=null){
   const t=readTime(a.target);h.target=h.source==='sleep'?(t+720)%1440:t
  }
 }else{
  h.target=a.target??h.target;h.unit=aiText(h.unit,10);
  if(h.source==='check'){
   if(limited)throw Error('单次打卡只支持至少目标，不超过或区间目标请用累计');
   h.rule='min';h.unit='次';
   if(!Number.isInteger(h.target)||h.cycle==='day'&&h.target!==1)throw Error('每天多次请使用累计习惯')
  }
  if(h.rule==='min'&&h.target<=0)throw Error('最低目标必须大于 0')
 }
 if(a.paused!=null){
  if(typeof a.paused!=='boolean')throw Error('暂停状态无效');
  const pause=h.pauses.find(p=>!p.to);
  if(a.paused&&!pause)h.pauses.push({from:today(),to:''});
  if(!a.paused&&pause)pause.to=today()
 }
 if(!old)d.habits.push(h);
 return {item:h,detail:before+h.title+' · '+cycles[h.cycle]+' '+habitTarget(h)+' · '+h.start+(h.end?' 至 '+h.end:'')+
  (h.remind?' · 提醒 '+h.remind:' · 无提醒')+(h.withNote?' · 附言':'')+(a.paused==null?'':a.paused?' · 暂停':' · 恢复')}
}

function checkIn(d,a,old){
 const key=old?.habit||a.habit;
 const matches=d.habits.filter(h=>key?h.id===key:h.title===a.title);
 if(matches.length!==1)throw Error('请提供唯一的习惯全名，或先选择习惯数据');
 const h=matches[0],date=a.date??old?.date??today();
 const show=r=>r.date+' · '+h.title+' · '+fmtValue(h,r.value)+(r.memo?' · '+r.memo:'');
 if(a.remove){d.logs=d.logs.filter(r=>r!==old);return {detail:show(old)}}
 if(!isManual(h)||!activeDay(h,date))throw Error('请检查习惯日期；自动同步的习惯请记录健康数据');
 if(['check','clock'].includes(h.source)&&d.logs.some(r=>r!==old&&r.habit===h.id&&r.date===date))throw Error('这天已打卡');
 const value=h.source==='check'?1:h.source==='clock'&&a.value!=null?readTime(a.value):a.value??old?.value;
 const memo=a.memo??old?.memo??'';
 if(typeof memo!=='string'||memo.length>500||h.withNote&&!memo.trim())throw Error('请核对打卡内容');
 const before=old?show(old)+' → ':'';
 const item=old||{id:id(),habit:h.id};
 Object.assign(item,{date,value,memo});
 if(!old)d.logs.push(item);
 return {item,detail:before+show(item)}
}
function sleepTool(d,a,old,access){
 const prior=a.date&&d.sleep.find(s=>s.date===a.date);
 if(a.date||a.remove){
  need(access,'sleep:'+a.date);
  if(!prior)throw Error('请选择原睡眠记录');
  d.sleep=d.sleep.filter(s=>s!==prior)
 }
 if(a.remove)return {updated:true,detail:prior.start+' 至 '+prior.end};
 const start=a.start??prior?.start,end=a.end??prior?.end,minutes=restDuration(start,end);
 if(!Number.isInteger(minutes)||minutes<=0||minutes>1440)throw Error('请明确入睡和起床日期、时间');
 const date=end.slice(0,10);
 if(d.sleep.some(s=>s.date===date))throw Error('已有睡眠记录，请先附带对应日期的健康数据');
 d.sleep.push({start,end,date,minutes,auto:false});
 return {updated:!!prior,detail:(prior?prior.start+' 至 '+prior.end+' → ':'')+start+' 至 '+end+' · '+minutes+' 分钟'}
}
function journal(d,a,old,access){
 const k=aiText(a.period,10);
 if(!/^\d{4}(-Q[1-4]|-\d\d(-\d\d)?)?$/.test(k))throw Error('请核对小记或复盘的日期');
 if(a.remove||a.replace)need(access,'note:'+k);
 const previous=d.notes[k]||'';
 if(a.remove){delete d.notes[k];return {updated:true,detail:k+' · '+previous}}
 const content=aiText(a.text,12000);
 d.notes[k]=a.replace?content:[previous,content].filter(Boolean).join('\n');
 return {updated:!!a.replace,detail:k+' · '+(a.replace?previous+' → ':'')+content}
}
function notebookTool(d,a,old){
 if(a.remove){
  if(d.pages.some(p=>p.book===a.id))throw Error('请先移出本内笔记');
  d.books=d.books.filter(b=>b!==old);return {detail:old.name}
 }
 const before=old?old.name+' → ':'',item=old||{id:id(),c:d.books.length%colors.length};
 item.name=aiText(a.name??item.name,36);item.c=a.c??item.c;
 if(!old)d.books.push(item);
 return {item,detail:before+item.name+' · 色号 '+item.c}
}
function categoryTool(d,a,old,access){
 const expense=a.kind==='expense',from=a.original;
 if(!expense&&a.kind!=='task')throw Error('请说明是任务还是开销分类');
 if(from||a.remove)need(access,'config:categories');
 const name=aiText(a.title??from,24);
 const names=expense?d.types:d.categories.map(c=>c.name);
 const index=names.indexOf(from);
 if((from||a.remove)&&index<0||name!==from&&names.includes(name))throw Error('分类重复或不存在');
 const color=a.color??(expense?d.typeColors[from]:d.categories[index]?.color)??'#40866c';
 if(typeof color!=='string'||!/^#[a-fA-F0-9]{6}$/.test(color))throw Error('请提供六位颜色值');
 const rows=expense?d.expenses:[...taskTree(d.tasks)].map(x=>x.task);
 const prop=expense?'type':'tag',used=from?rows.filter(r=>r[prop]===from):[];
 if(a.remove&&used.length)throw Error('分类仍有记录，不能删除');
 if(!a.remove)for(const r of used)r[prop]=name;
 const list=expense?d.types:d.categories;
 if(index>=0)list.splice(index,1);
 if(!a.remove)list.splice(index<0?list.length:index,0,expense?name:{name,color});
 if(expense){
  if(from)delete d.typeColors[from];
  if(!a.remove)d.typeColors={...d.typeColors,[name]:color}
 }
 return {updated:!!from,detail:(expense?'开销':'任务')+' · '+(a.remove?from:(from?from+' → ':'')+name+' '+color)+(used.length?' · 同步 '+used.length+' 条记录':'')}
}
function alertsTool(d,a,old,access){
 need(access,'config:reviewAlerts');
 const r=d.reviewAlerts;
 for(const k of ['month','quarter','year','time','channel','seconds'])if(a[k]!=null)r[k]=a[k];
 readTime(r.time);checkChannel(r.channel);
 if(r.seconds!=null&&(!Number.isInteger(r.seconds)||r.seconds<5||r.seconds>180))throw Error('铃声时长为 5–180 秒');
 return {updated:true,detail:[r.month?'月末':'',r.quarter?'季末':'',r.year?'年末':'',r.time,({message:'通知',ring:'响铃 '+(r.seconds||30)+' 秒',email:'邮件'})[r.channel]].filter(Boolean).join(' · ')+'（未列出的周期关闭）'}
}
const recordTools={routine,habit:checkIn,sleep:sleepTool,note:journal,book:notebookTool,category:categoryTool,alerts:alertsTool};
