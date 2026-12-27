// node tests/recurrence.cjs [旧版 JSON 备份]，仅在内存中演练，不写回文件。
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const files=['device','recurrence','tasks','app','goals','calendar','expenses','insights','record-tools','skills','assistant','notebooks','rest','habit-detail','habits'];
const src=files.map(name=>fs.readFileSync(path.join(__dirname,'../web/'+name+'.js'),'utf8')).join('\n');
function exercise(){
 const make=(date,series='group')=>normalizeTask({id:id(),title:date,date,series,done:false,tag:'生活'});
 const edit=(item,patch,settings,items=data.tasks)=>{
  const s=taskSchedule(item,items);
  const plan=planSchedule(item,{...item,...patch},{range:'future',...s.rule,...settings},settings.days||s.rule.days||[],s);
  applySchedule(items,plan);
  assert.ok(valid(data));
  return plan
 };
 const dates=()=>data.tasks.map(x=>x.date).sort().join();
 const history=['2027-01-01','2027-01-02','2027-01-03','2027-01-04','2027-01-05'].map(x=>make(x));
 data.tasks=history.slice();
 flip(history[0]);history[3].failedAt=dateTime();history[3].reason='取消';
 const frozen=JSON.stringify([history[0],history[3]]);
 edit(history[2],{memo:'新备注'},{repeat:'interval',gap:1,end:'2027-01-07'});
 assert.equal(dates(),'2027-01-01,2027-01-02,2027-01-03,2027-01-04,2027-01-05,2027-01-07');
 assert.equal(taskBy(history[1].id).memo,'');
 edit(taskBy(history[2].id),{time:'14:00'},{range:'all'});
 assert.ok(data.tasks.filter(pending).every(x=>x.time==='14:00'));
 edit(taskBy(history[2].id),{},{repeat:'once'});
 assert.equal(dates(),'2027-01-01,2027-01-02,2027-01-03,2027-01-04');
 assert.equal(taskBy(history[2].id).series,'');
 assert.equal(JSON.stringify([taskBy(history[0].id),taskBy(history[3].id)]),frozen);

 const root=make('2028-01-31',''),child=make('2028-02-01','');
 root.subs.push(child);child.subs.push(make('2028-02-02',''));flip(child);
 root.due='2028-02-01T11:00';root.remind='due';
 data.tasks=[root];
 edit(root,{},{repeat:'monthly',months:1,end:'2028-03-31'});
 assert.equal(dates(),'2028-01-31,2028-02-29,2028-03-31');
 const feb=data.tasks[1];
 assert.ok(taskBy(child.id).done&&!feb.subs[0].done);
 assert.equal(feb.due,'2028-03-01T11:00');assert.equal(feb.subs[0].subs[0].date,'2028-03-02');
 data.tasks.pop();
 edit(feb,{},{end:'2028-05-31'});
 assert.equal(dates(),'2028-01-31,2028-02-29,2028-04-30,2028-05-31');
 edit(taskBy(feb.id),{},{repeat:'custom',days:[4],end:'2028-03-10'});
 assert.equal(dates(),'2028-01-31,2028-03-03,2028-03-10');
 const nested=taskBy(feb.id).subs;
 edit(nested[0],{},{repeat:'daily',end:offset(nested[0].date,2)},nested);
 assert.equal(nested.length,3);
 assert.equal(data.tasks.length,3);

 data.tasks=['2027-02-01','2027-02-01','2027-05-01'].map(x=>make(x));
 assert.equal(taskSchedule(data.tasks[0],data.tasks).rule.repeat,'keep');
 edit(data.tasks[0],{memo:'仅此条'},{range:'one',end:undefined});
 edit(data.tasks[0],{time:'12:00'},{range:'all',end:undefined});
 assert.equal(dates(),'2027-02-01,2027-02-01,2027-05-01');
 assert.equal(data.tasks[1].memo,'');
 data.tasks=Array.from({length:365},(_,i)=>({...make(offset('2027-01-01',i)),title:'全年练习'}));
 const context=contextFor(['tasks'],'2027-01-01','2027-12-31','全年练习');
 assert.equal(context.allowed.size,365);assert.equal(context.payload.tasks[0].occurrences.length,365);
 const edited=stageActions([{skill:'task',id:data.tasks[0].id,range:'all',time:'09:10'}],context.allowed);
 assert.ok(edited.d.tasks.every(t=>t.time==='09:10'));
 if(input){
  data=upgrade(JSON.parse(input));
  const snapshot=JSON.stringify(data),series=new Set(data.tasks.map(t=>t.series).filter(Boolean));
  const types={};let count=0;
  for(const key of series){
   data=JSON.parse(snapshot);
   const rows=data.tasks.filter(x=>x.series===key),row=rows.filter(pending).at(-1);
   if(!row)continue;
   const rule=taskSchedule(row,data.tasks).rule,kind=rule.repeat+(rule.months||'');
   types[kind]=(types[kind]||0)+1;count+=rows.length;
   edit(row,{time:'13:25'},{range:'all'});
   const next=upgrade(JSON.parse(JSON.stringify(data)));
   const expected=JSON.parse(snapshot).tasks.map(t=>t.series===key&&pending(t)?{...t,time:'13:25'}:t);
   for(const t of next.tasks)delete t.rule;
   for(const t of expected)delete t.rule;
   assert.ok(JSON.stringify(next.tasks)===JSON.stringify(expected),'修改时间不得覆盖各期独立字段');
  }
  console.log('旧备份验证通过',series.size,count,types)
 }
}
vm.runInNewContext(src+'\n('+exercise.toString()+')()',{
 console,input:process.argv[2]?fs.readFileSync(process.argv[2],'utf8'):'',
 assert:require('node:assert/strict'),crypto:require('node:crypto').webcrypto,
 window:{},document:{querySelector:()=>null,addEventListener:()=>{}}
});
console.log('周期编辑与历史保护测试通过');
