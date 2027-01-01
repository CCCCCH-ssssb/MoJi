// Run with jsdom 26 installed. Optional argument: path to the 2027 V1 import fixture.
const {JSDOM}=require('jsdom'),fs=require('fs'),assert=require('node:assert/strict'),path=require('path');
const web=file=>fs.readFileSync(path.join(__dirname,'../web/',file),'utf8'),html=web('index.html');
let gate,plain;let raw='',query,saveCount=0;
const dom=new JSDOM(html,{url:'https://appassets.androidplatform.net/',runScripts:'outside-only'});
const w=dom.window;
w.Rixu={mailSettings:()=>JSON.stringify({ready:true}),secureNote:()=>{},savePrivate:(_,s)=>{plain=s;return 'A'.repeat(68)},readPrivate:()=>plain,editedPrivate:(_,s)=>plain=s,noteAuth:(...args)=>gate=args,read:()=>raw,write:s=>{raw=s;saveCount++;return true},legacy:()=>false,size:()=>raw.length,enabled:()=>true,exact:()=>true,
 aiSettings:()=>JSON.stringify({active:'DeepSeek',DeepSeek:{model:'deepseek-flash',ready:true},OpenAI:{model:'gpt-4.1-mini',ready:false}}),
 askAI:(...args)=>query=args,inputAI:()=>{}};
w.HTMLElement.prototype.scrollIntoView=w.scrollBy=w.scrollTo=()=>{};
w.HTMLDialogElement.prototype.show=w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
w.HTMLDialogElement.prototype.close=function(){this.open=false};
// 与 WebView 一样逐个加载，防止合并脚本掩盖对后加载函数的提前引用。
for(const [,file] of html.matchAll(/<script src="([^"]+)"/g)){
 require('node:vm').runInContext(web(file),dom.getInternalVMContext(),{filename:file})
}
w.eval('window.test={showHold,taskBy,habitContribution,eventsOn,heatValues,heatScale,guideReturned,habitStat,progress,habitRows,activeDay,historyOf,nightClock,spanFor,noteResult,lockNotes,holdItem,get data(){return data},stageActions,upgrade,contextFor,spendingBars,mergeBackup,nearestPending,importBackup,agentReply,periodNotice,valid,showAgent,handlers,today}');
const t=w.test,d=w.document,$=x=>d.querySelector(x),all=x=>Array.from(d.querySelectorAll(x));
const click=async(a,k='',prefix='')=>{const el=$(prefix+'[data-act="'+a+'"]'+(k?'[data-id="'+k+'"]':''));assert.ok(el,a+' '+k+' | '+$('#toast').textContent);el.click();await Promise.resolve();await Promise.resolve()};
const form=()=>$('#editor').elements;
const fill=(k,value)=>{const el=form()[k];el.value=value;el.dispatchEvent(new w.Event('change',{bubbles:true}))};
const submit=async()=>{$('#editor').requestSubmit();await Promise.resolve();await Promise.resolve()};
const save=async()=>{await submit();assert.ok(!$('#modal').open,'Save failed: '+$('#toast').textContent)};
const page=k=>click('page',k,'.bottom ');
const check=async()=>{
 assert.equal(all('.bottom .nav').length,4);
 await click('new','','.bottom ');fill('title','间隔练习');fill('date','2027-01-01');fill('repeat','interval');fill('gap','1');fill('end','2027-01-07');await save();
 assert.equal(t.data.tasks.map(x=>x.date.slice(-2)).join(','),'01,03,05,07');
 assert.equal(all('.taskboard .task').length,1);await click('toggle');
 assert.equal($('.taskboard .taskbody').dataset.id,t.data.tasks[1].id);
 await click('editTask',t.data.tasks[1].id);fill('state','failed');fill('reason','其他安排');await save();
 assert.equal($('.taskboard .taskbody').dataset.id,t.data.tasks[2].id);
 await click('filter','all');assert.equal(all('.taskboard .task').length,4);
 await click('page','day','.taskHero');assert.ok($('.weekscroll'));await click('view','month');assert.ok($('.bigmonth'));
 await page('board');await click('tags');assert.ok($('#taglines'));await click('close');
 await page('expense');await click('new','','.bottom ');fill('amount','25.01');await save();
 await click('plot');assert.ok($('#plot').textContent.includes('25.01'));await click('trendPreset','7');assert.equal(all('.bar').length,7);
 await click('trendFocus','','#plot ');await click('resetPlot');await click('trendPreset','365');assert.equal(all('.bar').length,12);await click('close');
 await page('health');await click('new','','.bottom ');await click('addHealth');
 const healthTab=k=>$('.healthTabs input[value="'+k+'"]').click();
 assert.equal(form().kind.value,'exercise');fill('title','游泳');fill('minutes','60');
 healthTab('food');assert.equal(form().title.value,'');fill('title','晚餐');fill('energy','530');
 healthTab('sleep');assert.ok($('#activityFields').disabled);fill('start','2027-01-01T22:00');
 healthTab('exercise');assert.equal(form().title.value,'游泳');assert.equal(form().minutes.value,'60');
 healthTab('food');assert.equal(form().title.value,'晚餐');await save();
 assert.equal(t.data.health[0].kind,'food');assert.equal(t.data.sleep.length,0);
 assert.ok($('.wellHero').textContent.includes('530'));assert.ok(t.data.health[0].id);
 await click('healthInsight');assert.ok(form().ctx[2].checked);await submit();assert.ok($('.readCard'));await click('allowRead');assert.equal(JSON.parse(query[3]).records.health.length,1);
 t.agentReply(query[0],'answer','{"answer":"分析完成","actions":[]}');assert.equal($('#agentStatus').textContent,'分析完成');await click('close');
 await click('healthStep','-1');await click('new','','.bottom ');await click('addHealth');
 healthTab('food');healthTab('sleep');await save();assert.equal(t.data.health.length,1);
 await click('sleepEdit');assert.equal(form().kind.value,'sleep');await click('close');
 const previous=t.data.sleep[0].date;
 await click('healthStep','1');
 assert.equal($('.sleepValue').dataset.id,previous);
 assert.equal($('.sleepAdd').dataset.id,t.today());
 await click('sleepTrend');await click('trendPreset','30');
 assert.equal(all('.restGraph button').length,30);
 await click('trendFocus',previous,'.restGraph ');assert.equal($('.restFocus .nightRow').dataset.id,previous);
 await click('close');assert.ok($('.shortDate').textContent.includes('今天'));
 await click('healthStep','1');assert.equal($('.sleepValue b').textContent,'记录睡眠');
 await click('healthStep','-1');
 assert.equal(t.data.sleep[0].minutes,480);
 assert.equal(t.contextFor(['health'],'2020-01-01','2040-12-31').payload.sleep.length,1);
 const staged=t.stageActions([{skill:'sleep',start:'2044-03-01T22:30',end:'2044-03-02T06:45'}],new Set());
 assert.equal(staged.d.sleep.at(-1).minutes,495);assert.equal(t.data.sleep.length,1);
 await page('board');await click('editTask',t.data.tasks[2].id);assert.equal(form().channel.value,'message');
 fill('time','10:30');fill('remind','start');
 assert.equal(form().lead.value,'0');assert.ok(form().maxRepeats.parentElement.hidden);
 fill('channel','ring');assert.ok(!form().maxRepeats.parentElement.hidden);
 fill('maxRepeats','0');await save();
 assert.equal(t.data.tasks[2].maxRepeats,0);
 assert.equal(t.data.tasks[2].channel,'ring');
 await click('settings','','header ');await click('alerts');fill('channel','email');await save();
 assert.equal(t.data.reviewAlerts.channel,'email');
 await page('board');await click('toGoals');await click('flipGoal','review');await click('scope','quarter');await click('new','','.bottom ');fill('content','季度复盘');await save();
 assert.ok(Object.values(t.data.notes).includes('季度复盘'));
 await click('settings','','header ');await click('aiConfig');fill('provider','OpenAI');assert.equal(form().model.value,'gpt-4.1-mini');await click('close');
 await click('assistant');
 assert.equal(all('.chipLane').length,2);assert.equal($('.aiExamples').hidden,true);await click('aiExamples');
 form().ask.value='草稿';await click('example','0');assert.match(form().ask.value,/^草稿\n明晚/);
 const draft=form().ask.value;
 await click('aiExamples');assert.ok($('.aiExamples').hidden);await click('aiExamples');
 await click('managePrompts');$('#tagManager [data-edit="-1"]').click();
 $('#tagManager input').value='阅读';$('#tagManager textarea').value='看书半小时';
 $('#tagManager form').dispatchEvent(new w.Event('submit',{cancelable:true}));$('#tagManager').remove();
 assert.equal(form().ask.value,draft);assert.equal(t.upgrade(w.JSON.parse(raw)).promptTags[0].label,'阅读');
 await click('example','0');assert.equal(form().ask.value,draft+'\n看书半小时');
 await click('managePrompts');$('#tagManager [data-edit="0"]').click();
 $('#tagManager [data-drop]').click();$('#tagManager [data-drop]').click();$('#tagManager').remove();
 assert.equal(t.data.promptTags.length,11);
 form().ask.value='记录';const before=saveCount;await submit();assert.deepEqual(JSON.parse(query[3]).records,{});
 t.agentReply(query[0],'answer',JSON.stringify({answer:'预览',actions:[{skill:'health',kind:'exercise',kcal:201,title:'跑步',minutes:26},{skill:'expense',amount:9.2,type:'交通'},{skill:'goal',period:'2027',mode:'number',target:12,title:'读书',unit:'本'},{skill:'task',title:'学习',date:'2027-01-04',gap:0,end:'2027-01-07'},{skill:'note',period:'2027-01-01',text:'记录'}]}));
 assert.equal(saveCount,before);await click('applyAgent');assert.equal(t.data.health.length,2);assert.equal(t.data.tasks.length,8);assert.equal(t.data.expenses[1].cents,920);
 assert.equal($('.receipt summary').textContent,'已确认写入 5 项');await click('close');
 // 助手与表单共用周期规则，改动先预览，不能越过用户附带的记录。
 const seriesContext=t.contextFor(['tasks'],'2027-01-01','2027-01-07','间隔练习');
 assert.equal(seriesContext.allowed.size,4);
 const revise={skill:'task',id:t.data.tasks[2].id,repeat:'daily',range:'future',end:'2027-01-08'};
 const plan=t.stageActions([revise],seriesContext.allowed);
 assert.equal(plan.d.tasks.length,10);assert.equal(t.data.tasks.length,8);
 assert.ok(plan.d.tasks[0].done&&plan.d.tasks[1].failedAt);
 assert.match(plan.preview[0].detail,/本次及以后/);
 assert.throws(()=>t.stageActions([{...revise,range:'one'}],seriesContext.allowed),/修改重复规则/);
 assert.throws(()=>t.stageActions([revise],new Set([revise.id])),/日期未涵盖/);
 const stop=t.stageActions([{skill:'task',id:revise.id,range:'all',repeat:'once'}],seriesContext.allowed);
 assert.equal(stop.preview[0].remove,true);assert.equal(stop.d.tasks.length,7);
 const mixed=t.stageActions([{skill:'health',kind:'sleep',start:'2031-04-01T23:00',end:'2031-04-02T07:00'},
  {skill:'health',kind:'exercise',title:'健身',sport:'strength',minutes:40},
  {skill:'health',kind:'food',title:'早点',kcal:340}],new Set());
 assert.equal(mixed.d.sleep.at(-1).minutes,480);assert.equal(mixed.d.health.at(-2).sport,'strength');
 assert.equal(mixed.d.health.at(-1).kcal,340);
 assert.throws(()=>t.stageActions([{skill:'health',kind:'food',kcal:-3,title:'A'}],new Set()));
 assert.throws(()=>t.stageActions([{skill:'expense',id:t.data.expenses[0].id,remove:true}],new Set()));
 const rows=[{at:'2027-01-05T08:00',type:'交通',cents:200},{at:'2027-01-05T10:00',type:'餐饮',cents:300},{at:'2026-12-01T00:00',type:'其他',cents:200}];
 for(const to of ['2027-01-07','2027-01-31','2027-12-31']){
  const bars=t.spendingBars(rows,[{from:'2027-01-01',to}],['交通','餐饮','其他']);
  assert.equal(bars.reduce((n,b)=>n+b.amount,0),500);assert.equal(bars.find(b=>b.amount).parts.length,2)
 }
 await page('notebook');await click('newBook');fill('title','实验记录');await save();
 await click('new','','.bottom ');fill('title','正文标题');fill('body','不发送的内容');form().lock.click();await submit();
 assert.equal(gate,undefined);
 assert.equal(t.data.pages.length,1);assert.ok(!raw.includes('正文标题')&&!raw.includes('不发送的内容'));
 assert.equal(t.contextFor(['pages'],'2020-01-01','2040-12-31').payload.pages.length,0);
 const locked=t.data.pages[0];
 const plainPlan=t.stageActions([{skill:'paper',title:'普通',body:'内容'}],new Set());
 assert.ok(!JSON.stringify(plainPlan).includes(locked.blob));
 assert.ok(!JSON.stringify(plainPlan).includes(locked.id));
 assert.throws(()=>t.stageActions([{skill:'paper',id:locked.id,remove:true}],new Set([locked.id])));
 assert.throws(()=>t.stageActions([{skill:'paper',title:'禁止',body:'内容',locked:true}],new Set()));
 await click('assistant');form().ask.value='记一笔';
 await submit();t.agentReply(query[0],'answer',JSON.stringify({answer:'保存',actions:[{skill:'note',period:'2029',text:'新年'}]}));
 await click('applyAgent');assert.equal(t.data.pages[0].blob,locked.blob);await click('close');
 assert.equal($('[data-act=readPage]'),null);await click('privateList');await t.noteResult(gate[0],false,'取消');assert.ok(!$('#modal').open);
 await click('privateList');await t.noteResult(gate[0],true,JSON.stringify({[t.data.pages[0].id]:'正文标题'}));const single=gate;await click('readPage');await click('close');await click('readPage');fill('body','私密编辑');await submit();await click('readPage');assert.equal(gate,single);assert.equal(form().body.value,'私密编辑');
 t.lockNotes();assert.equal($('#paperBody'),null);
 await click('new','','.bottom ');fill('title','公开内容');fill('body','可分享');await save();
 const one=t.data.pages[1].id,card=$('[data-id="'+one+'"]');
 const trigger=(type,y)=>{const ev=new w.MouseEvent(type,{bubbles:true,clientY:y});Object.defineProperty(ev,'isPrimary',{value:true});card.dispatchEvent(ev)};
 trigger('pointerdown',10);trigger('pointermove',70);await new Promise(r=>setTimeout(r,580));assert.ok(!$('#modal').open);
 trigger('pointerdown',10);await new Promise(r=>setTimeout(r,580));trigger('pointerup',10);
 assert.ok($('#modal.holdSheet .redAction'));assert.equal(t.data.pages.length,2);
 await click('holdDelete');assert.equal(t.data.pages.length,2);await save();assert.equal(t.data.pages.length,1);
 assert.equal(t.data.pages[0].locked,true);
 if(process.argv[2]){
  const plan=fs.readFileSync(process.argv[2],'utf8');
  t.importBackup(plan);await save();assert.equal(t.data.tasks.length,402);
  assert.equal(t.data.health.length,2);assert.ok(t.data.notes['2027-01-01'].includes('记录'));
  t.importBackup(plan);await submit();assert.match($('#toast').textContent,/相同编号/);
  fill('method','replace');await save();
  assert.equal(t.data.tasks.length,394);assert.equal(t.data.goals.length,73);
  assert.equal(t.nearestPending(t.data.tasks).length,89);
  const summary=t.contextFor(['tasks'],'2027-01-01','2027-12-31');
  assert.equal(summary.allowed.size,0);assert.equal(summary.payload.tasks.reduce((n,x)=>n+x.count,0),394);
  console.log('Plan import: visible',all('.taskboard .task').length,'later',$('.later')?.textContent);
  await click('later');assert.equal(all('.taskboard .task').length,89);
  await click('filter','all');assert.equal(all('.taskboard .task').length,394);
 }
 // Start with no exercise records, even when the optional import was skipped.
 t.data.health=[];
 await page('health');
 const add=async (source,cycle,title,target)=>{
  await click('new','','.bottom ');await click('addHabit','','#modal ');fill('title',title);fill('source',source);if(source==='count')assert.ok(form().feed.disabled);fill('cycle',cycle);fill('target',target);fill('start','2026-01-01');await save();
  return t.data.habits.at(-1)
 };
 const aerobic=await add('count','week','有氧',3),swim=await add('count','month','游泳',1);
 // Simulate previously linked v1.6 habits, which still accept exercise events.
 t.data.habits[0].source=aerobic.source='aerobic';swim.source='swim';
 await click('habitHit',swim.id);fill('minutes','35');await save();
 assert.equal(t.habitStat(aerobic,...t.spanFor(aerobic,t.today())).value,1);
 assert.equal(t.habitStat(swim,...t.spanFor(swim,t.today())).ok,true);
 const year=t.today().slice(0,4);
 assert.equal(t.progress({mode:'number',source:'exercise',period:year,target:200})[0],1);
 const x=await add('count','week','英语分钟',30);
 await click('habitHit',x.id);assert.equal(t.habitRows(x)[0].value,1);
 await t.handlers.habitDetail(x.id);assert.equal(all('.heatCell').length,30);
 await click('habitHit','','#modal ');fill('amount','15');await submit();await click('close');
 const extra=t.stageActions([{skill:'habit',title:'英语分钟',value:14}],new Set());
 assert.equal(extra.d.logs.length,t.data.logs.length+1);
 await t.handlers.habitDetail(x.id);await click('habitHit','','#modal ');fill('amount','14');await submit();await click('close');
 assert.equal(t.progress({mode:'number',source:'sum:'+x.id,period:year,target:3000})[0],30);
 assert.equal(t.habitStat(x,...t.spanFor(x,t.today())).ok,true);
 assert(t.nightClock('23:30')<t.nightClock('01:30'));
 const check=await add('check','day','打卡',1);
 await click('habitHit',check.id);assert.equal(t.habitRows(check).length,1);
 assert.ok(!$('.hCard [data-id="'+check.id+'"]'));
 await click('habitAll');await click('habitDetail',check.id);
 await click('habitHit','','#modal ');await click('close');assert.equal(t.habitRows(check).length,0);
 await click('pauseHabit',check.id);assert.ok($('.manageRow'));
 await click('pauseHabit',check.id);await click('editHabit',check.id);await save();
 assert.ok($('.manageRow'));await click('backHabits');
 assert.equal(t.upgrade(w.JSON.parse(raw)).habits.length,4);
 const clock=await add('clock','day','准点',1);
 await t.handlers.habitHit(clock.id+':'+t.today());fill('moment','23:45');await submit();await click('close');
 assert.equal(t.habitStat(clock,t.today(),t.today()).ok,true);
 await t.handlers.habitHit(clock.id+':'+t.today());fill('moment','01:31');await submit();await click('close');
 assert.equal(t.habitStat(clock,t.today(),t.today()).ok,false);
 assert.equal(t.habitRows(clock).length,1);
 const samples=[1,2,3,4,5,6,7,8,9].map((value,i)=>({value,date:'2026-11-0'+(i+1)}));
 samples.push({date:'2026-11-01',value:2});
 const totals=t.heatValues(x,samples);
 assert.equal(totals.get('2026-11-01'),3);
 assert.equal(t.heatValues({source:'value'},samples).get('2026-11-01'),2);
 const forward=t.heatScale(x,totals),inverse=t.heatScale({...x,rule:'max'},totals);
 assert.equal(new Set(Array.from(totals.values(),v=>forward.color(v))).size,8);
 assert.equal(forward.color(9),inverse.color(2));
 assert.equal(forward.color(2),inverse.color(9));
 assert.equal(t.heatScale(check,totals).color(1),t.heatScale(check,totals).color(9));
 assert.equal(t.data.schemaVersion,2);
 await t.handlers.habitDetail(check.id);
 await click('trendPreset','7');await click('editHabit');await click('close');
 assert.equal(all('.dayGrid .heatCell').length,7);
 await click('habitHit','','#modal ');assert.equal(all('.dayGrid .level4').length,1);
 await click('habitHit','','#modal ');assert.equal(all('.dayGrid .level4').length,0);
 await click('close');await t.handlers.habitDetail(x.id);
 await click('habitHit','','#modal ');form().op.value='minus';fill('amount','18');await submit();
 assert.equal(t.habitStat(x,...t.spanFor(x,t.today())).value,12);
 assert.equal(all('.habitPage .habitReview').length,2);
 await click('logEdit');await click('delLog');await submit();assert.equal(all('.habitPage .habitReview').length,1);
 await click('close');
 const order=[];let notify=false,exact=false,rest=0;
 Object.assign(w.Rixu,{alarmState:()=>JSON.stringify({enabled:notify}),enabled:()=>notify,exact:()=>exact,
  restState:()=>rest,scanRest:()=>{},permission:()=>order.push('notification'),exactSettings:()=>order.push('alarm'),restEnable:()=>order.push('usage')});
 t.handlers.guide();assert.ok(!$('#optSleep').checked);$('#optSleep').click();await click('guideStart');
 assert.deepEqual(order,['notification']);notify=true;t.guideReturned();
 assert.deepEqual(order,['notification','alarm']);exact=true;t.guideReturned();
 assert.deepEqual(order,['notification','alarm','usage']);rest=2;t.guideReturned();assert.ok(!$('#modal').open);
 await checkV18();
 await checkChats();
 await checkTools();
 await checkAgentPlan();
 await checkMealAndProfile();
 await checkCountRules();
 console.log('Passed forms, charts, migration, AI staging and navigation');w.close()
};
// 把浏览器时钟固定在季度末，检查实际按钮、跨日结算、目标和误触恢复。
async function checkCountRules(){
 const realNow=w.Date.now;
 const day='2027-03-31',tomorrow='2027-04-01';
 const setDay=d=>{w.Date.now=()=>Date.parse(d+'T12:00:00+08:00')};
 setDay(day);
 await page('health');
 const create=async(rule,target,upper)=>{
  await click('new','','.bottom ');await click('addHabit','','#modal ');
  fill('title','累计测试'+rule);fill('source','count');fill('cycle','day');fill('rule',rule);
  fill('target',String(target));if(upper)fill('upper',String(upper));
  fill('unit','杯');fill('start','2027-01-01');fill('end',day);await save();
  return t.data.habits.at(-1)
 };
 const key=h=>h.id+':'+day;
 const visible=h=>!!$('.hCard > .countRow [data-act=habitHit][data-id="'+h.id+'"]');
 const stat=h=>t.habitStat(h,day,day);
 const cap=await create('max',3);
 const score=()=>t.habitContribution(cap,{period:'2027-Q1'});
 assert.equal(score().count,90);assert.equal(score().hits,0);
 for(let cups=1;cups<=3;cups++){
  await click('habitHit',cap.id);
  assert.equal(stat(cap).value,cups);assert.ok(visible(cap)&&stat(cap).pending);
  assert.equal(score().hits,0);
 }
 await click('habitDetail',key(cap));assert.match($('.periodScore').textContent,/待结算/);await click('close');
 await click('habitHit',cap.id);assert.equal(visible(cap),false);assert.equal(stat(cap).over,true);
 assert.match($('.finishedCounts summary').textContent,/已超限/);
 $('.finishedCounts').open=true;await click('habitMinus',key(cap));
 assert.equal(stat(cap).value,3);assert.ok(visible(cap));
 await click('habitAdjust',key(cap));form().op.value='minus';fill('amount','1.5');await submit();
 assert.equal(stat(cap).value,1.5);assert.ok(!$('#modal').open);
 assert.equal(t.heatValues(cap,t.habitRows(cap)).get(day),1.5);
 const minimum=await create('min',2);
 await click('habitHit',minimum.id);assert.ok(visible(minimum));assert.ok(!stat(minimum).ok);
 await click('habitHit',minimum.id);assert.ok(!visible(minimum)&&stat(minimum).ok);
 assert.match($('.finishedCounts summary').textContent,/已达标/);
 await click('habitMinus',key(minimum));assert.ok(visible(minimum));
 const interval=await create('range',1,2);
 await click('habitHit',interval.id);assert.ok(visible(interval)&&stat(interval).pending);
 await click('habitHit',interval.id);assert.ok(visible(interval)&&stat(interval).pending);
 await click('habitHit',interval.id);assert.ok(!visible(interval)&&stat(interval).over);
 const zero=await create('max',0);
 assert.equal(stat(zero).value,null);
 await click('habitAdjust',key(zero));fill('amount','0');await submit();
 assert.equal(stat(zero).value,0);assert.ok(visible(zero)&&!stat(zero).ok);
 const week={...cap,cycle:'week',end:''};
 const sample=[{date:day,value:2}];
 assert.equal(t.habitStat(week,'2027-03-29','2027-04-04',[...sample,{date:tomorrow,value:2}]).value,2);
 assert.equal(t.habitContribution(week,{period:'2027-03'}).hits,0);
 assert.ok(t.habitStat(week,'2027-03-29',day,sample).pending);
 assert.ok(t.habitStat(week,'2027-03-29','2027-04-04',sample,'2027-04-05').ok);
 assert.ok(t.habitStat({...week,end:day},'2027-03-29','2027-04-04',sample,tomorrow).ok);
 w.appResumed();setDay(tomorrow);w.appResumed();
 assert.match($('.hCard h2').textContent,/今日打卡/);
 assert.ok(!visible(cap));
 assert.ok(stat(cap).ok&&stat(zero).ok);assert.ok(!stat(minimum).ok&&!stat(interval).ok);
 assert.equal(score().hits,1);assert.equal(t.habitStat(cap,'2027-03-30','2027-03-30').ok,false);
 const ai={skill:'routine',title:'测试上限',rule:'max',target:2,unit:'杯'};
 assert.equal(t.stageActions([ai],new Set()).d.habits.at(-1).source,'count');
 assert.throws(()=>t.stageActions([{...ai,source:'check'}],new Set()),/累计/);
 w.Date.now=realNow;
 console.log('累计上下限、区间、日终结算、跨月归属、撤销、明确为零及 AI 规则测试通过')
}
// 模拟原生桥接，仅使用虚构的照片和响应。测试不读取外部记录，也不发网络请求。
async function checkMealAndProfile(){
 const photo='data:image/jpeg;base64,TEST_ONLY';
 const answer='估算约 380 千卡，份量待核对';
 const action={skill:'health',kind:'food',title:'测试餐',estimated:true,kcal:380};
 const output=JSON.stringify({answer,actions:[action]});
 const before=t.data.health.length;
 let trace='[]',sent=0,enabled=false,events='虚构事件';
 Object.assign(w.Rixu,{
  traceEnabled:()=>true,readTrace:()=>trace,writeTrace:value=>{trace=value},
  pickPhoto:key=>t.agentReply(key,'image',photo),
  askAI:(...args)=>{query=args;sent++},
  reminderTraceEnabled:()=>enabled,enableReminderTrace:v=>{enabled=v},
  readReminderTrace:()=>events,clearReminderTrace:()=>{events=''}
 });
 t.handlers.photoMeal();await submit();
 assert.equal(query[4],photo);
 assert.match(trace,/等待响应/);
 const stale=query[0];
 t.agentReply(stale,'delta',output.slice(0,19));
 assert.match(trace,/接收中/);assert.equal(JSON.parse(trace).length,1);
 const partial=$('.aiText').textContent;
 t.agentReply(stale,'error','连接中断｜请重试');
 assert.equal($('.aiText').textContent,partial);
 assert.ok($('.aiFailure'));assert.ok($('#photoBox img'));
 await click('aiConfig');assert.ok($('#chatSheet input[name=secret]'));
 $('#chatSheet [data-exit]').click();assert.equal($('.aiText').textContent,partial);
 assert.equal(sent,1);assert.equal(t.data.health.length,before);
 await click('retryAI');assert.equal(sent,2);
 t.agentReply(stale,'answer',output);assert.ok(!$('.proposal'));
 for(const char of output)t.agentReply(query[0],'delta',char);
 assert.equal($('.aiText').textContent,answer);
 t.agentReply(query[0],'answer',output);
 assert.match(trace,/等待确认/);assert.equal(JSON.parse(trace).length,2);
 assert.equal($('.aiText').textContent,answer);
 assert.match($('.proposal').textContent,/380/);assert.equal(t.data.health.length,before);
 await click('editDraft','0');
 $('#chatSheet [name=kcal]').value='390';$('#chatSheet form').requestSubmit();
 assert.equal($('.aiText').textContent,answer);
 await click('applyAgent');assert.equal(t.data.health.length,before+1);
 assert.equal(t.data.health.at(-1).kcal,390);assert.ok(!$('#photoBox img'));
 assert.match(trace,/流式中断/);assert.match(trace,/首段/);
 assert.doesNotMatch(trace,/测试餐|380|TEST_ONLY|千卡|请重试/);
 t.agentReply(query[0],'answer',output);assert.equal(t.data.health.length,before+1);
 await click('close');
 // 格式损坏和用户停止都不得悄悄重发图片，也不能回显原始工具参数。
 t.handlers.photoMeal();await submit();
 const requests=sent;
 t.agentReply(query[0],'delta',output.slice(0,19));
 t.agentReply(query[0],'answer','{"answer":"中断","actions":[{"secret":"PRIVATE_ONLY"');
 assert.equal(sent,requests);assert.equal($('.aiText').textContent,partial);
 assert.ok($('[data-act=retryAI]'));assert.doesNotMatch($('#agentStatus').textContent,/PRIVATE_ONLY/);
 await click('retryAI');const stopped=query[0];
 t.agentReply(stopped,'delta',output.slice(0,19));await click('stopReply');
 t.agentReply(stopped,'answer',output);
 assert.equal($('.aiText').textContent,partial);assert.ok(!$('.proposal'));
 assert.doesNotMatch(trace,/PRIVATE_ONLY|TEST_ONLY|测试餐/);
 assert.equal(t.data.health.length,before+1);await click('close');
 // 切换模式保留草稿，生成计划和校验时正文保持可读。
 t.handlers.assistant();form().ask.value='记录测试餐';
 await click('attach');await click('aiMode','chat');
 assert.equal(form().ask.value,'记录测试餐');assert.ok($('#photoBox img'));
 await submit();const key=query[0];
 t.agentReply(key,'delta',answer);t.agentReply(key,'planning','');
 assert.equal($('.aiText').textContent,answer);
 assert.ok($('[data-act=newChat]').disabled);
 await click('chatList');assert.ok($('#chatSheet [data-new]').disabled);$('#chatSheet [data-exit]').click();
 const {skill,...args}=action;
 t.agentReply(key,'answer',JSON.stringify({answer,calls:[{name:skill,arguments:JSON.stringify(args)}]}));
 assert.equal($('#agentStatus .aiText').textContent,answer);
 await new Promise(resolve=>setTimeout(resolve,120));
 assert.ok($('.proposal'));await click('cancelWrite');
 assert.match($('#dialogue').textContent,/份量待核对/);
 form().ask.value='继续';await submit();
 assert.doesNotMatch(JSON.stringify(JSON.parse(query[3]).history),/份量待核对|TEST_ONLY/);
 await click('stopReply');
 assert.equal(t.data.health.length,before+1);await click('close');
 t.handlers.settings();assert.ok($('.profileHero'));
 await click('editName');form().namedItem('name').value='<测试昵称>';await submit();
 assert.equal($('.profileHero strong').textContent,'<测试昵称>');
 await click('manageData');assert.ok($('#restore'));await click('close');
 await click('preferences');await click('alarmDiagnostics');
 $('#chatSheet input').click();assert.equal(enabled,true);
 $('#chatSheet [data-clear]').click();assert.equal(events,'');
 $('#chatSheet [data-exit]').click();await click('close');assert.ok($('.profileHero'));
 await click('close');assert.ok(!$('#modal').open);
 console.log('照片中断、重试、编辑确认、跨模式草稿、诊断脱敏和用户中心导航通过')
}
// 在真实表单上验证分层统计、独立子任务编辑及分类配色的保存链路。
async function checkV18(){
 await page('board');
 const today=t.today();
 const addGoal=async(kind,title,parent)=>{
  t.handlers.addGoal(kind);fill('title',title);
  if(parent)fill('parent',parent);
  await save();return t.data.goals.at(-1).id
 };
 const year=await addGoal('year','年度计划');
 const quarter=await addGoal('quarter','季度计划',year);
 const month=await addGoal('month','月度计划',quarter);
 const direct=await addGoal('month','直接计入年度',year);
 const pct=k=>t.progress(t.data.goals.find(g=>g.id===k))[2];
 await page('board');
 const addTask=async(title,parent)=>{
  if(parent)await click('subAdd',parent);
  else await click('new','','.bottom ');
  assert.equal(form().title.tagName,'TEXTAREA');
  fill('title',title);fill('labels','#重点，测试 重点');
  if(parent){fill('time','15:00');fill('remind','start');fill('goal',month)}
  await save();
  return (parent?t.taskBy(parent).subs:t.data.tasks).at(-1).id
 };
 const root=await addTask('多行\n任务');
 const sub=await addTask('子任务',root);
 const leaf=await addTask('孙任务',sub);
 await click('editTask',leaf);assert.equal(form().title.value,'孙任务');fill('memo','独立备注');await save();
 await click('editTask',root);fill('title','主任务');await save();
 assert.equal(t.taskBy(leaf).memo,'独立备注');
 assert.equal(t.taskBy(leaf).labels.join(','),'重点,测试');
 assert.ok(t.eventsOn(today).some(e=>e.t.id===leaf));
 t.showHold('task',root);await click('taskGoal');fill('goal',month);await save();
 await click('toggle',leaf);assert.equal(pct(month),0);
 await click('toggle',root);
 assert.equal(t.taskBy(sub).done,false);assert.equal(t.taskBy(leaf).done,true);
 assert.ok(!t.eventsOn(today).some(e=>e.t.id===leaf));
 assert.equal(pct(month),100);assert.equal(pct(quarter),100);assert.equal(pct(year),50);
 const copy=t.upgrade(w.JSON.parse(raw));assert.equal(copy.tasks.at(-1).subs[0].subs[0].memo,'独立备注');
 copy.goals.find(g=>g.id===quarter).parent=month;assert.equal(t.valid(copy),false);
 await click('filter','done');await click('toggle',root);
 assert.equal(t.taskBy(leaf).done,true);assert.equal(pct(year),0);
 await click('filter','todo');
 const next=await addTask('排序演示');
 // 无时间的任务只显示标题、标签与目标，所有层级的子任务均不显示分类。
 const rowOf=id=>$('.taskboard [data-task="'+id+'"] > .task');
 assert.ok(rowOf(root).querySelector('.tag'));
 assert.ok(!rowOf(root).querySelector('time'));
 assert.equal(rowOf(next).querySelector('.taskmeta'),null);
 assert.equal(all('.taskboard .nested .tag').length,0);
 assert.equal(rowOf(sub).querySelector('time').textContent,'15:00');
 assert.ok(rowOf(leaf).querySelector('.taskLabels').textContent.includes('#重点'));
 assert.ok(!rowOf(leaf).textContent.includes('完成于'));
 await click('search');
 assert.ok(!$('#results [data-task="'+leaf+'"] .tag'));
 await click('close');
 await click('editTask',next);fill('due',today+'T20:30');await save();
 assert.ok(rowOf(next).textContent.includes('20:30'));
 assert.ok(!rowOf(next).textContent.includes('全天'));
 // 在原列表内预排，取消不写入，确认后才更新同级顺序。
 const moveUp=id=>rowOf(id).querySelector('.orderHandle').dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true}));
 const before=rowOf(root);
 t.showHold('task',root);await click('orderTasks');
 assert.ok(!$('#modal').open);assert.equal(rowOf(root),before);
 assert.equal(rowOf(sub).querySelector('.orderHandle'),null);
 moveUp(next);await click('cancelOrder');
 assert.equal(t.taskBy(next).rank,undefined);
 t.showHold('task',root);await click('orderTasks');
 moveUp(next);await click('saveOrder');assert.ok(t.taskBy(next).rank<t.taskBy(root).rank);
 const sibling=await addTask('同级子任务',root);
 t.showHold('task',sub);await click('orderTasks');
 assert.equal(all('.orderHandle').length,2);
 moveUp(sibling);assert.equal($('.ordering').lastElementChild.dataset.act,'subAdd');
 await click('saveOrder');assert.equal(t.taskBy(root).subs[0].id,sibling);
 assert.equal(t.taskBy(sub).subs[0].id,leaf);
 t.showHold('task',sub);await click('taskLabels');fill('labels','嵌套');await save();
 assert.equal(t.taskBy(sub).labels[0],'嵌套');
 await page('health');t.handlers.addHabit();fill('title','一次打卡');fill('end',today);await save();
 const habit=t.data.habits.at(-1).id;
 t.showHold('habit',habit);await click('habitGoals');$('input[value="'+direct+'"]').click();await save();
 await click('habitHit',habit);assert.equal(pct(direct),100);assert.equal(pct(year),50);
 await click('habitAll');await click('habitDetail',habit);
 await click('habitHit','','#modal ');await click('close');await click('backHabits');assert.equal(pct(year),0);
 await page('expense');await click('billTypes');
 assert.equal(all('.colorPicker').length,0);
 const dots=all('.colorDot');dots[1].click();dots[0].click();
 assert.equal(all('.colorPicker').length,1);
 const name=$('.typeedit input[type=text]'),hue=$('.colorPicker input[type=range]');
 name.value='日常三餐';hue.value='235.7';hue.dispatchEvent(new w.Event('input'));
 const color=dots[0].value;
 $('.toneTools button').click();assert.equal(all('.colorPicker').length,0);
 await save();assert.equal(t.data.typeColors['日常三餐'],color);
 assert.equal(t.data.expenses[0].type,'日常三餐');
 assert.equal($('.coin').style.getPropertyValue('--accent'),color);
 await click('plot');
 const selectedColor=$('.legendRow i').style.background;
 assert.ok(selectedColor);assert.equal(selectedColor,$('.col i').style.background);
 await click('close');
 await page('board');await click('new','','.bottom ');fill('title','测试转周期');fill('date','2028-01-31');await save();
 const first=t.data.tasks.at(-1).id;
 await click('filter','all');await click('editTask',first);
 fill('repeat','monthly');fill('end','2028-03-31');await save();
 const seriesId=t.taskBy(first).series,items=()=>t.data.tasks.filter(x=>x.series===seriesId);
 assert.ok(seriesId);assert.equal(items().length,3);
 const middle=items()[1].id;
 await click('editTask',middle);assert.equal(form().range.value,'one');fill('title','二月');await save();
 await click('editTask',middle);fill('end','2028-05-31');assert.equal(form().range.value,'future');await save();
 assert.equal(items().length,5);assert.equal(items().at(-1).date,'2028-05-31');assert.equal(t.taskBy(first).title,'测试转周期');
 await click('editTask',middle);fill('range','all');fill('memo','批量更新');await save();
 assert.ok(items().every(x=>x.memo==='批量更新'));assert.equal(t.taskBy(first).title,'测试转周期');
 await click('editTask',middle);fill('repeat','once');
 w.confirm=()=>false;await submit();assert.ok($('#modal').open);assert.equal(items().length,5);
 w.confirm=()=>true;await save();assert.equal(items().length,1);assert.equal(t.taskBy(middle).series,'');
 assert.ok(t.valid(t.upgrade(w.JSON.parse(raw))));
 await page('board');await click('toGoals');await click('scope','all');
 for(const key of [year,quarter,month])assert.ok($('.yearGroup [data-goal="'+key+'"]'));
 await click('foldYear');assert.equal(all('.yearGroup[open]').length,0);
 await click('foldYear');assert.ok(all('.yearGroup[open]').length>=3);
 await click('editGoal',month);await save();assert.ok($('.yearGroup'));
 await click('period','1');assert.ok(!$('.yearGroup [data-goal="'+month+'"]'));
 await click('new','','.bottom ');await click('addGoal','year');
 const nextYear=String(Number(today.slice(0,4))+1);
 assert.equal(form().period.value,nextYear);
 fill('title','跨年目标');form().mode.click();
 assert.ok($('#choiceSheet').open);$('#choiceSheet [data-index="1"]').click();
 assert.equal(form().mode.value,'number');assert.equal($('#numbers').hidden,false);
 form().mode.click();$('#choiceSheet [data-index="0"]').click();await save();
 const cross=t.data.goals.at(-1).id;
 await page('board');await click('new','','.bottom ');fill('title','提前准备');fill('date',today);
 fill('goal',cross);assert.equal(form().goal.value,cross);await save();
 const task=t.data.tasks.at(-1).id;
 await click('filter','today');await click('toggle',task);assert.equal(pct(cross),100);
 await click('foldGroup','today:已完成');assert.ok(!$('.taskboard [data-id="'+task+'"]'));
 await click('filter','all');assert.ok($('.taskboard [data-id="'+task+'"]'));
 await click('filter','today');await click('foldGroup','today:已完成');
 await click('editTask',task);fill('date',today.slice(0,4)+'-01-01');await save();
 assert.equal(t.taskBy(task).goal,cross);assert.equal(pct(cross),100);
 assert.ok(t.valid(t.upgrade(w.JSON.parse(raw))));
 console.log('Passed v1.8.3 cross-year goals, shared picker, task groups and habit management')
}
async function checkChats(){
 let history='[]',calls=0;
 w.Rixu.readChats=()=>history;
 w.Rixu.saveChats=raw=>{history=raw;return true};
 w.Rixu.askAI=(...args)=>{query=args;calls++};
 const send=async text=>{form().ask.value=text;await submit()};
 const request=()=>JSON.parse(query[3]);
 const respond=(answer,other={})=>t.agentReply(query[0],'answer',JSON.stringify({answer,actions:[],...other}));
 const button=selector=>{const el=$(selector);assert.ok(el,selector);el.click()};
 const day=t.today(),read={from:day,to:day,categories:['expenses']};
 const entries=t.data.expenses.slice(),entry={id:'tiny',at:day+'T10:30',cents:4994,type:t.data.types[0],memo:'raw-only'};
 t.data.expenses=[entry,{...entry,id:'penny',cents:1}];
 const money=t.contextFor(['expenses'],day,day).payload;
 assert.equal(money.expenses[0].amount,'49.94');
 assert.equal(money.expenseTotals.totalAmount,'49.95');
 assert.equal(money.expenseTotals.byType[0].amount,'49.95');
 assert.ok(!JSON.stringify(money).includes('cents'));
 t.data.expenses=Array.from({length:600},(_,i)=>({...entry,id:'batch'+i}));
 const big=t.contextFor(['expenses'],day,day);
 assert.ok(big.payload.summaryOnly);assert.equal(big.allowed.size,0);
 assert.equal(big.payload.expenses[0].amount,'29964.00');
 assert.equal(big.payload.expenseTotals.count,600);
 t.data.expenses=[entry];
 await click('assistant');await send('快速');respond('不保留');assert.equal(history,'[]');
 await click('aiMode','chat');assert.equal($('.aiExamples').hidden,true);
 assert.equal($('[data-act=chatRecords]').textContent,'数据');await click('editChat');
 $('#chatSheet textarea').value='只按自然周';
 $('#chatSheet form').requestSubmit();$('#chatSheet')?.remove();
 await send('今天的开销');assert.equal(request().memory,'只按自然周');assert.deepEqual(request().records,{});
 const before=calls;
 respond('读取？',{read});assert.ok($('.readCard'));assert.equal(calls,before);
 await click('denyRead');assert.equal(calls,before);assert.equal(form().ask.value,'今天的开销');
 await send('查账');respond('非法读取',{read:{...read,categories:['promptTags']}});
 assert.ok(!$('.readCard'));assert.equal(calls,before+1);
 await send('今天的开销');respond('核对一下',{read});
 assert.equal($('.readCard pre'),null);
 assert.match($('.readCard .shareRow').textContent,/raw-only/);
 assert.match($('.readCard .shareRow').textContent,/¥49\.94/);await click('allowRead');
 assert.equal(request().records.expenses[0].amount,'49.94');respond('今天花了 49.94 元');
 assert.ok(!history.includes('raw-only'));assert.ok(!history.includes('cents'));
 await send('把刚才那笔删掉');assert.equal(request().history[1].content,'今天花了 49.94 元');
 assert.deepEqual(request().records,{});
 respond('删除',{actions:[{skill:'expense',id:'tiny',remove:true}]});
 assert.ok(!$('[data-act=applyAgent]'));assert.equal(t.data.expenses.length,1);
 await send('记 9.90 元');respond('待确认',{actions:[{skill:'expense',type:entry.type,amount:'9.90'}]});
 assert.equal(t.data.expenses.length,1);await click('applyAgent');assert.equal(t.data.expenses[1].cents,990);
 assert.ok($('#modal').open);assert.equal(JSON.parse(history)[0].turns.length,2);
 await click('aiMode','quick');await send('快速再问');assert.equal(request().history,undefined);respond('快速答复');
 await click('aiMode','chat');assert.equal(all('.userBubble').length,2);
 w.Rixu.pickPhoto=k=>t.agentReply(k,'image','data:image/jpeg;base64,photoFixture');
 await click('attach');await send('照片内容');assert.match(query[4],/photoFixture/);
 respond('图片已分析');assert.ok(!history.includes('photoFixture'));assert.ok(!$('#photoBox img'));
 await click('newChat');await send('另一个会话');assert.deepEqual(request().history,[]);assert.equal(request().memory,undefined);
 respond('另一个回复');await click('chatList');
 button('#chatSheet .chatRow:last-of-type [data-open]');
 assert.ok($('#dialogue').textContent.includes('49.94'));
 await send('还在吗');const late=query[0];await click('chatList');
 button('#chatSheet .current [data-remove]');assert.equal(JSON.parse(history).length,2);
 button('#chatSheet [data-confirm]');assert.equal(JSON.parse(history).length,1);
 t.agentReply(late,'answer','{"answer":"迟到","actions":[]}');
 assert.ok(!history.includes('迟到')&&!history.includes('只按自然周'));
 assert.ok(!$('#dialogue').textContent.includes('49.94'));
 await click('close');t.data.expenses=entries;
 console.log('Passed CNY, approval boundaries, session memory, deletion and stale replies')
}
async function checkTools(){
 const day=t.today(),todo=day.slice(0,4),now=day+'T06:00';
 const batch=[
  {skill:'routine',ref:'run',title:'每周跑步',cycle:'week',target:3,start:day},
  {skill:'habit',habit:'@run',date:day},
  {skill:'goal',ref:'fit',title:'运动',period:todo,habitIds:['@run']},
  {skill:'task',ref:'one',goal:'@fit',title:'选跑鞋'},
  {skill:'task',parentTask:'@one',title:'确认尺码'},
  {skill:'book',name:'健身手记'},
  {skill:'paper',bookName:'健身手记',title:'训练',body:'三公里'}
 ];
 const d=t.stageActions(batch,new Set()).d;
 assert.ok(t.valid(d));assert.equal(d.tasks.at(-1).subs[0].title,'确认尺码');
 assert.equal(d.goals.at(-1).habitIds[0],d.logs.at(-1).habit);
 assert.equal(d.tasks.at(-1).goal,d.goals.at(-1).id);
 assert.equal(d.pages.at(-1).book,d.books.at(-1).id);
 assert.throws(()=>t.stageActions([{skill:'note',period:todo,remove:true}],new Set()));
 assert.throws(()=>t.stageActions([{skill:'goal',title:'未授权',habitIds:['@run']}],new Set()));
 await click('assistant');
 const send=async()=>{form().ask.value='测试';await submit()};
 await send();
 const emit=x=>t.agentReply(query[0],'delta',x);
 emit('{"answer":"你');assert.equal($('#agentStatus').textContent,'你');
 emit('\\u597');assert.equal($('#agentStatus').textContent,'你');
 emit('d\\n\\"测试\\"","actions":[{"skill":"expense"');
 assert.equal($('#agentStatus').textContent,'你好\n"测试"');
 assert.ok(!$('[data-act=applyAgent]'));
 await click('stopReply');assert.equal(form().ask.value,'测试');
 t.agentReply(query[0],'answer',JSON.stringify({answer:'late',actions:batch}));
 assert.ok(!$('[data-act=applyAgent]'));
 await send();
 const formatted='**结论**\n\n- 记录 <img src=x>\n- 复盘\n\n1. 明天继续';
 const output=JSON.stringify({answer:formatted,actions:[]});
 emit(output.slice(0,13));emit(output.slice(13));
 assert.equal($('#agentStatus strong').textContent,'结论');
 assert.equal(all('#agentStatus li').length,3);assert.equal($('#agentStatus img'),null);
 t.agentReply(query[0],'answer',output);
 assert.equal($('#agentStatus ol li').textContent,'明天继续');
 await send();t.agentReply(query[0],'error','余额不足｜稍后重试');
 assert.match($('.aiFailure').textContent,/余额不足/);assert.equal(form().ask.value,'测试');
 await click('retryAI');t.agentReply(query[0],'answer',JSON.stringify({answer:'确认',actions:batch}));
 await click('applyAgent');await click('close');
 const access=t.contextFor(['habits','goals','books','categories','reviewAlerts'],day,day);
 const h=t.data.habits.at(-1),r=t.data.logs.at(-1);
 const changed=t.stageActions([{skill:'habit',id:r.id,memo:'补充'},{skill:'routine',id:h.id,paused:true},
  {skill:'alerts',month:true,time:'20:30'},{skill:'category',kind:'expense',title:'补给',color:'#993344'}],access.allowed).d;
 assert.equal(changed.logs.at(-1).memo,'补充');assert.ok(changed.habits.at(-1).pauses.length);
 assert.equal(changed.typeColors['补给'],'#993344');
 console.log('Passed linked plans, record permissions, streamed output, cancellation and retry')
}
check().catch(e=>{console.error(e);w.close();process.exitCode=1});

async function checkAgentPlan(){
 await page('board');
 const day=t.today(),initial=t.data.habits.length;
 const pending=t.data.tasks.find(x=>!x.done&&!x.failedAt);
 t.showHold('task',pending.id);await click('pinTask');
 assert.equal($('.taskboard .taskbody').dataset.id,pending.id);
 assert.equal(JSON.parse(raw).tasks.find(x=>x.id===pending.id).pinned,true);
 const external=JSON.parse(raw);
 external.tasks.find(x=>x.id===pending.id).done=true;
 raw=JSON.stringify(external);
 w.Rixu.widgetChanged=()=>true;
 w.syncWidgetChanges();
 assert.equal(t.taskBy(pending.id).done,true);
 w.Rixu.widgetChanged=()=>false;
 await click('assistant');await click('aiMode','chat');await click('newChat');
 const send=async text=>{form().ask.value=text;await submit()};
 const reply=(answer,calls=[])=>t.agentReply(query[0],'answer',JSON.stringify({answer,calls}));
 const call=(name,args)=>({name,arguments:JSON.stringify(args)});
 const request=()=>JSON.parse(query[3]);
 await send('建立四个季度饮料习惯和目标');
 assert.ok(request().tools.some(t=>t.function.name==='habitGoals'));
 assert.ok(!request().tools.some(t=>t.function.name==='expense'));
 reply('Q4 单独记热量吗？');
 await send('确认，Q4单独');
 assert.ok(request().history.at(-1).content.includes('热量'));
 const items=[3,2,1,300].map((target,i)=>({title:'每日饮料 Q'+(i+1),period:'2027-Q'+(i+1),target,
  rule:'max',unit:i===3?'大卡':'杯'}));
 reply('',[call('habitGoals',{items:[{...items[0],period:'Q1'}]})]);
 assert.ok(request().correction.error.includes('季度'));
 assert.deepEqual(request().records,{});
 reply('',items.map(row=>call('habitGoals',{items:[row]})));
 await new Promise(resolve=>setTimeout(resolve,130));
 assert.equal(all('.proposal').length,8);
 assert.equal(t.data.habits.length,initial);
 await click('editDraft','4');
 $('#chatSheet [name=target]').value='2';$('#chatSheet form').requestSubmit();
 assert.equal(t.data.habits.length,initial);
 items[2].target=2;
 await click('applyAgent');
 assert.match($('.receipt').textContent,/2 杯/);
 assert.equal(t.data.habits.length,initial+4);
 t.data.habits.slice(-4).forEach((h,i)=>{
  assert.equal(t.data.goals.slice(-4)[i].habitIds[0],h.id);
  assert.equal(h.start,['2027-01-01','2027-04-01','2027-07-01','2027-10-01'][i]);
  assert.equal(h.end,['2027-03-31','2027-06-30','2027-09-30','2027-12-31'][i]);
  assert.equal(h.rule,'max');assert.equal(h.target,items[i].target)
 });
 const before=saveCount;
 const waitPlan=()=>new Promise(resolve=>setTimeout(resolve,125));
 await click('chatList');$('#chatSheet .current [data-open]').click();
 assert.equal(all('.receiptRow').length,8);
 assert.match(all('.receiptRow')[4].textContent,/2 杯/);
 assert.equal($('.receipt').open,false);
 await send('接着替我写入 Q3 的');
 assert.ok(!JSON.stringify(request().history).includes('pair_'));
 reply('已提交，请确认后再写入。');
 assert.match(request().correction.error,/没有收到操作/);
 assert.deepEqual(request().requiredQuarters,['Q3']);
 const one=call('habitGoals',{items:[items[2]]});
 reply('',[one,one]);await waitPlan();
 assert.equal(all('.proposal').length,2);await click('cancelWrite');
 assert.equal(saveCount,before);
 await send('新建2027年四个季度的习惯和目标');
 reply('',[call('habitGoals',{items:items.map((x,i)=>i?x:{...x,title:''})})]);await waitPlan();
 assert.ok(request().correction);
 reply('',[one]);await waitPlan();
 assert.match(request().correction.error,/Q1.*Q2.*Q4/);
 assert.equal(all('.proposal').length,0);
 reply('',[call('habitGoals',{items})]);await waitPlan();
 assert.equal(all('.proposal').length,8);await click('cancelWrite');
 assert.equal(saveCount,before);
 await send('查开销');
 reply('需要今天的明细',[call('readRecords',{from:day,to:day,categories:['expenses']})]);
 assert.ok($('.readCard'));
 await click('allowRead');
 const approved=query[0];
 reply('',[call('expense',{unsupported:'bad'})]);
 assert.equal(query[0],approved);assert.ok($('.aiFailure'));
 assert.equal(form().ask.value,'查开销');assert.equal(all('.userBubble').at(-1).textContent,'查开销');
 await click('close');
 const shared=t.data.habits.at(-4),[q1,q2]=t.data.goals.slice(-4);
 shared.end='2027-06-30';q2.habitIds.push(shared.id);
 const logs=JSON.stringify(t.data.logs);
 t.handlers.manageHabits(q1.id);
 $('#editor input[checked]').click();await submit();
 assert.equal(t.data.goals.find(x=>x.id===q1.id).habitIds.length,0);
 assert.ok(t.data.goals.find(x=>x.id===q2.id).habitIds.includes(shared.id));
 assert.equal(JSON.stringify(t.data.logs),logs);await click('close');
 console.log('Passed pins, widget sync, quarterly pairs, repair and single-use consent')
}
