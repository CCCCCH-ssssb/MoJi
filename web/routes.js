Object.assign(paths,{
 heart:'M12 21 3 12C-2 5 7 0 12 6 17 0 26 5 21 12ZM5 12H9L11 9 14 15 16 12H19',
 spark:'M10 3Q11 11 19 12Q11 13 10 21Q9 13 1 12Q9 11 10 3ZM19 2V8M16 5H22M19 17V21M17 19H21',
 camera:'M3 7H7L9 4H15L17 7H21V20H3ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 tag:'M3 4H12L21 13L13 21L3 11ZM8 8h.1'
});
let lastPlan={page:'goal',scope:'month',month:''};
const navigation=[['board','任务','list'],['expense','开销','wallet'],['health','习惯','heart'],['notebook','笔记','book']];
function nav(){
 const here=page==='habits'?'health':page==='day'?'board':['goal','review'].includes(page)?'board':page;
 const labels={habits:'新建习惯',notebook:'写笔记',board:'添加任务',day:'添加日程',expense:'记一笔',health:'添加习惯或健康记录',goal:'新建目标',review:'写复盘'};
 const items=navigation.map(([k,name,icon])=>btn('page',name,icon,here===k?'nav active':'nav',k));
 items.splice(2,0,ib('new','plus',labels[page],'','centerNew'));
 return items.join('')
}
function header(){
 if(page==='habits')return `<header class="dense manageHead">${btn('backHabits','全部习惯','left','planMenu')}${ib('settings','user','用户中心','','profile11')}</header>`
 const title={notebook:'笔记',board:'我的任务',day:'日历',expense:'开销',health:'习惯',goal:'规划',review:'规划'}[page];
 const viewSwitch=page==='day'?btn('page','清单','list','viewLink','board'):'';
 const tasks=page==='board'||page==='day';
 const mid=page==='expense'?`<div class="compactDate">${ib('period','left','上一个周期','-1')}${btn('choosePeriod',prettyPeriod(periodKey()),'','shortDate')}${ib('period','right','下一个周期','1')}</div>`:
 page==='health'?`<div class="compactDate">${ib('healthStep','left','前一天','-1')}${btn('healthJump',healthDay===today()?'今天 · '+dateName(healthDay):healthDay.replaceAll('-','.'),'','shortDate')}${ib('healthStep','right','后一天','1')}</div>`:libraryTabs();
 return `<header class="${tasks?'':'dense'} ${['expense','health'].includes(page)?'centerHead':''}"><div class="mobile-logo"><img src="touch.png" width="31" height="31">${page==='board'?btn('switchPlan',title+ic('right',17),'','planMenu'):['goal','review'].includes(page)?btn('switchPlan',ic('left',17)+title,'','planMenu'):title}</div><h1>${page==='board'?btn('switchPlan',title+ic('right',17),'','planMenu'):['goal','review'].includes(page)?btn('switchPlan',ic('left',17)+title,'','planMenu'):title}</h1>${mid}<div class="actions">${viewSwitch}${tasks?ib('search','search','搜索任务')+btn('tags','分类','tag','textbtn'):''}${ib('settings','user','用户中心','','profile11')}</div></header>`
}
function render(){
 if(!signed)return;
 const w=$('.weekscroll'),prev=w?[w.scrollTop,w.scrollLeft]:null;
 const body={habits:habitManager,notebook:notebooks,day:calendar,board,expense:expensesPage,health:healthPage,goal:goalsPage,review:reviewPage}[page]();
 app.innerHTML=`<div class="shell">${sidebar()}<main>${header()}${periodNotice()}${body}</main></div><div class="bottom">${nav()}</div>${ib('assistant','spark','磨磨唧记 AI 助手','','floatAI')}`;
 positionWeek(prev)
}
Object.assign(handlers,{
 flipGoal:k=>{if(scope==='all'&&k!=='goal')scope='year';page=k;render();window.scrollTo(0,0)},
 foldGroup:key=>{
  if(closedGroups.has(key))closedGroups.delete(key);
  else closedGroups.add(key);
  render()
 },
 later:()=>{laterOpen=!laterOpen;render()},
 zoom:()=>{enlarged=!enlarged;render();const w=$('.weekscroll');if(w&&enlarged)w.scrollLeft=(weekday(selected)+.5)*((w.scrollWidth-39)/7)+39-w.clientWidth/2},
 locate:k=>{const t=taskBy(k);modal.close();focusSlot=null;pick(t.date);scrollToTime=t.time||'09:00';page='day';view='week';render();window.scrollTo(0,0)},
 page:k=>{page=k;if(k==='notebook')currentBook='';if(k==='health')healthDay=today();if(k==='board')pick(today());
 if(k==='day'&&focusSlot){pick(focusSlot.date);scrollToTime=focusSlot.time;view='week';focusSlot=null}
 panelMonth=mon(k==='expense'||k==='notebook'?today():selected);scope='month';billType='';window.scrollTo(0,0)},
 new:()=>page==='habits'?habitForm():page==='notebook'?paperForm():page==='health'?habitNew():page==='expense'?expenseForm():page==='goal'?(scope==='all'?handlers.goalKind():goalForm()):page==='review'?noteForm(periodKey()):taskForm(),
 toggle:k=>change(d=>{const t=taskBy(k,d);if(!t.failedAt)flip(t)},'',null,true),
 subAdd,fold:k=>{if(folded.has(k))folded.delete(k);else folded.add(k);render();if(modal.open)agenda(selected)},
 insertSub:()=>{$('#subeditor').insertAdjacentHTML('beforeend',subEditor());$('#subeditor .subedit:last-child textarea').focus()},
 duration:k=>{$('#editor').elements.duration.value=k},
 switchPlan:()=>{
  if(page==='board'){page=lastPlan.page;scope=lastPlan.scope;panelMonth=lastPlan.month||mon(selected)}
  else{lastPlan={page,scope,month:panelMonth};page='board'}
  render();window.scrollTo(0,0)
 },
 slot:k=>taskForm(null,'',{date:k.slice(0,10),time:k.slice(11),duration:k.length>10?60:0}),
 selectDay:k=>{pick(k);scrollToTime=eventsOn(k)[0]?.t.time||'09:00';render();$('.agenda')?.scrollIntoView({block:'nearest'})},
 agenda,
 billFilter:k=>{billType=billType===k?'':k;render()},
 billTypes:typeForm,removeType:i=>{const row=modal.querySelectorAll('.typeedit')[+i];row.hidden=true;row.querySelector('input').disabled=true},
 editBill:k=>expenseForm(data.expenses.find(e=>e.id===k)),
 delBill:k=>popup('删除开销','<p>确认删除这条开销记录？</p>',()=>change(d=>d.expenses=d.expenses.filter(e=>e.id!==k),'开销已删除'),'确认删除'),
});
installDeviceActions();installGuide();
installAI();
initBooks();initHold();
reload();
if(native&&signed&&Rixu.needsGuide?.()&&!modal.open){
 Rixu.guideSeen();
 if(permissionSteps().some(s=>!s.ok&&!s.manual&&(s.id!=='usage'||restState()===1)))guide()
}
