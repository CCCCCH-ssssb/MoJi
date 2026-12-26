const fs=require('node:fs'), vm=require('node:vm'),path=require('node:path');
const files=['device','tasks','app','calendar','expenses','insights','skills','assistant','notebooks','rest','habit-detail','habits'];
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
`,{assert:require('node:assert/strict'),window:{},document:{querySelector:()=>null,addEventListener:()=>{}}});
console.log('Migration, failure status, review periods, exports passed');
