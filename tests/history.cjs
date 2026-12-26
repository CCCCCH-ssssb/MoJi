const fs=require('node:fs'), vm=require('node:vm'),path=require('node:path');
const files=['device','recurrence','tasks','app','goals','calendar','expenses','insights','skills','assistant','notebooks','rest','habit-detail','habits'];
const src=files.map(name=>fs.readFileSync(path.join(__dirname,'../web/'+name+'.js'),'utf8')).join('\n');
vm.runInNewContext(src+`
const original={name:'CH',goals:[],notes:{'2026-12':'年末'},tasks:[
 {id:'a',date:'2026-12-24',time:'10:00',tag:'研究',memo:'',series:'',goal:'',done:false,title:'回测'}
]};
data=upgrade(original);
assert.ok(data.categories.some(c=>c.name==='研究'));
assert.equal(data.tasks[0].remind,'');
assert.ok(pending(data.tasks[0]));
const oldReminder={name:'CH',notes:{},goals:[],tasks:[{...data.tasks[0],remind:'due',lead:30,due:'2026-12-24T12:00'}]};
delete oldReminder.tasks[0].failedAt;
delete oldReminder.tasks[0].reason;
const restored=upgrade(oldReminder).tasks[0];
assert.equal(restored.remind,'due');
assert.equal(restored.lead,30);
assert.equal(restored.due,'2026-12-24T12:00');
data.tasks[0].failedAt='2026-12-24T12:00';
assert.ok(!valid(data));
data.tasks[0].reason='数据源缺失';
data.notes['2026-Q4']='总结';
data.expenses.push({id:'e',type:'餐饮',cents:1250,at:'2026-12-24T12:00',memo:'晚饭'});
const backup=JSON.stringify(data);
data=upgrade(JSON.parse(backup));
assert.equal(JSON.stringify(data),backup);
assert.ok(!pending(data.tasks[0]));
assert.ok(inPeriod('2026-12-31','2026-Q4'));
assert.ok(!inPeriod('2027-01-01','2026-Q4'));
assert.ok(inPeriod('2027-01-01','2027-Q1'));
assert.throws(()=>upgrade({schemaVersion:3}));
let csv;
sendFile=(name,body)=>{csv=body};
exportTable('tasks');
assert.ok(csv.includes('数据源缺失')&&csv.includes('2026-12-24T12:00'));
exportTable('expenses');
assert.ok(csv.includes('12.50'));
// 无完整字段的旧子任务应继承安排日期和分类，重复升级不改状态。
const legacy=JSON.parse(backup);
legacy.tasks[0].subs=[{id:'oldChild',title:'旧子任务',done:true,finished:'2026-12-24T10:00'}];
data=upgrade(legacy);
assert.equal(taskBy('oldChild').tag,'研究');
assert.equal(taskBy('oldChild').date,'2026-12-24');
assert.equal(taskBy('oldChild').done,true);
assert.deepEqual(upgrade(JSON.parse(JSON.stringify(data))),data);
exportTable('tasks');
assert.ok(csv.includes('旧子任务'));
// 按实际数值逐级累计，超出月目标的部分可贡献给上级，不重复累加月度值。
const goal=(id,period,parent,mode,value=0)=>({id,title:id,period,parent,mode,value,target:100,unit:'次',memo:'',c:0});
const year=goal('y','2026','','sum'),quarter=goal('q','2026-Q4','y','sum');
const oct=goal('oct','2026-10','q','number',65),nov=goal('nov','2026-11','q','number',45);
const jan=goal('jan','2026-01','y','number',30);
data.goals=[year,quarter,oct,nov,jan];
assert.ok(valid(data));assert.equal(progress(quarter)[0],110);assert.equal(progress(year)[0],140);
oct.unit='小时';assert.ok(!valid(data));oct.unit='次';
jan.parent='q';assert.ok(!valid(data));jan.parent='y';
year.mode='children';assert.equal(progress(year)[2],50);
year.mode=quarter.mode='tasks';assert.equal(progress(quarter)[2],55);
assert.equal(progress(year)[2],43);
const weekly={id:'week',title:'每周',start:'2026-10-26',end:'2026-11-01',source:'check',cycle:'week',target:1,rule:'min',unit:'次',pauses:[]};
data.habits=[weekly];data.logs=[{id:'hit',habit:'week',date:'2026-10-30',value:1}];
assert.equal(habitContribution(weekly,oct).count,0);
assert.equal(habitContribution(weekly,nov).hits,1);
quarter.habitIds=['week'];assert.ok(valid(data));
year.habitIds=['week'];assert.ok(!valid(data));

`,{assert:require('node:assert/strict'),window:{},document:{querySelector:()=>null,addEventListener:()=>{}}});
console.log('Migration, failure status, review periods, exports passed');
