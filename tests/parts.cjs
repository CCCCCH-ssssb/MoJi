const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict');
const files=['device','recurrence','tasks','app','goals','calendar','expenses','insights','skills','assistant','notebooks','rest','habit-detail','habits'];
const src=files.map(name=>fs.readFileSync(path.join(__dirname,'../web/'+name+'.js'),'utf8')).join('\n');
const parts=JSON.parse(fs.readFileSync(process.argv[3],'utf8').split('const files=')[1].split(';\nconst $=')[0]);
vm.runInNewContext(src+`
 const origin=upgrade(JSON.parse(input));
 const byId=arr=>arr.slice().sort((a,b)=>a.id.localeCompare(b.id));
 for(const order of [parts,[...parts].reverse()]){
  const merged=order.reduce((d,[name,s])=>mergeBackup(d,upgrade(JSON.parse(s))),blank());
  for(const k of ['tasks','goals'])assert.deepEqual(byId(merged[k]),byId(origin[k]));
  assert.deepEqual(merged.notes,origin.notes);
  assert.throws(()=>mergeBackup(merged,upgrade(JSON.parse(order[0][1]))),/相同编号/);
 }
 console.log('Verified both orders and duplicate detection:',parts.length,origin.tasks.length,origin.goals.length);
`,{parts,input:fs.readFileSync(process.argv[2],'utf8'),assert,console,window:{},document:{querySelector:()=>null,addEventListener:()=>{}}});
