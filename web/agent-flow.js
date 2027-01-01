'use strict';
// Derive constraints from the request, never from the model's own claim of success.
function planIntent(s){
 let q=s.turn.question;
 const follow=/^(?:[1一][ .、]|手动计数|确认|是的|没错|好[的吧]?|可以|就这样|按上述|按上面|继续执行|执行吧)/.test(q);
 if(follow&&s.chat){
  const context=[];
  for(const turn of s.chat.turns.slice(-8).reverse()){
   if(turn.outcome)break;
   context.unshift(turn.question);
   if(/建立|新建|创建|新增|添加|帮我|替我/.test(turn.question))break
  }
  q=context.concat(q).join('\n')
 }
 const write=/(新建|建立|创建|添加|新增|写入|只补|帮我记|替我记|记一笔|记录一下|删除|修改|改为|改成|补建|补上|保存到|打卡一次|记下)/.test(q)&&
  !/不要|别再|先不|怎么|如何|是否|能否|能不能|支持吗|建议|讨论|分析一下/.test(q);
 const quarters=new Set();
 const recentPair=s.chat?.turns.slice(-4).some(t=>t.receipt&&t.answer.includes('关联'));
 const creating=/新建|建立|创建|添加|新增|写入|补/.test(q);
 const pairs=write&&creating&&(/习惯|打卡/.test(q)&&/目标/.test(q)||recentPair&&/接着|补|继续/.test(q));
 if(pairs){
  if(/(?:每个?季度|[四4]个季|各季|全[部年]季度)/.test(q))for(let i=1;i<=4;i++)quarters.add(i);
  for(const m of q.matchAll(/Q([1-4])(?:\s*[-—~～至到]\s*Q?([1-4]))?|第([一二三四1-4])季/ig)){
   const from=Number(m[1]||m[3])||'一二三四'.indexOf(m[3])+1;
   for(let i=from;i<=Number(m[2]||from);i++)quarters.add(i)
  }
 }
 const year=q.match(/(?:20)?(\d{2})(?:年|[- ]Q[1-4])/i)?.[1];
 return {write,pairs,quarters:[...quarters].map(n=>(year?'20'+year+'-':'')+'Q'+n)}
}
function requireActions(s,answer){
 const claims=/已(?:经)?(?:为你|帮你)?(?:提交|创建|写入|保存|添加|生成预览)|(?:请|等待|回复|点击|需要你|是否)确认(?:后|再|写入|保存|执行|提交|创建|以下|[。！]|$)|确认后(?:再|我|将)/.test(answer);
 const asksForField=/[?？]|请(?:补充|告诉|提供|明确|选择)|缺少|无法确定|需要.*(?:日期|金额|时间|名称|数据)/.test(answer);
 const droppedPlan=s.correction&&(!asksForField||s.best?.size>2);
 const falseSuccess=claims&&/已提交|已写入|已保存|确认后再写入/.test(answer);
 if(droppedPlan||falseSuccess||s.intent.write&&(claims||!asksForField))
  throw Error('没有收到操作。若用户明确要求写入，请直接返回完整操作，确认由应用处理；缺必填信息请具体追问')
}
function checkCoverage(s,actions){
 const {quarters}=s.intent;
 const habits=actions.filter(a=>a.skill==='routine'&&!a.id);
 const goals=actions.filter(a=>a.skill==='goal'&&!a.id);
 const linked=new Set();
 const missing=quarters.filter(q=>!goals.some(g=>{
  if(g.period!==q&&!g.period?.endsWith('-'+q))return false;
  const h=habits.find(h=>h.ref&&!linked.has(h.ref)&&
   (g.habitIds?.includes('@'+h.ref)||g.source?.endsWith(':@'+h.ref)));
  if(!h)return false;
  linked.add(h.ref);
  return true
 }));
 if(quarters.length===1&&(goals.length>1||habits.length>1)&&/只|补|接着/.test(s.turn.question))
  throw Error('只提交请求的季度 '+quarters[0]+'，不要附带其他季度');
 const counts=Object.create(null);
 for(const a of actions)counts[a.skill]=(counts[a.skill]||0)+1;
 const lost=Object.keys(s.minimum).filter(k=>(counts[k]||0)<s.minimum[k]);
 if(missing.length)throw Error('缺少季度习惯和目标关联：'+missing.join('、')+'，请提交完整计划');
 if(lost.length)throw Error('修正时遗漏操作：'+lost.map(k=>k+' 应有 '+s.minimum[k]+' 项').join('、'));
 if(actions.length<=30)Object.assign(s.minimum,counts)
}
function repairPlan(s,packet,error){
 const previous=Array.isArray(packet?.calls)?packet.calls.slice(0,30).map(c=>({
  name:c?.name,arguments:String(c?.arguments).slice(0,6500)
 })):packet?.actions?.slice?.(0,30);
 const size=JSON.stringify(previous||[]).length;
 if(!s.best||size>s.best.size)s.best={size,previous:size>24000?undefined:previous};
 s.steps.push('自动修正 '+(s.repairs+1)+' / 2');
 s.repairs++;
 s.correction={error:error.slice(0,240),previous:s.best.previous,requiredQuarters:s.intent.quarters,
  minimum:s.minimum,instruction:'修正后一次返回全部操作，不要先要求确认。不要重做历史已完成项。'};
 sendRequest(s)
}

// Never collect raw arguments, answers, names, credentials or attachments.
function observePacket(s,packet){
 const counts=new Map();let groups=0;
 for(const c of packet?.calls||packet?.actions||[]){
  const key=c?.name||c?.skill;
  if(!Object.hasOwn(skillHints,key)&&!['readRecords','habitGoals','loadSkills'].includes(key))continue;
  counts.set(key,(counts.get(key)||0)+1);
  if(key==='habitGoals')try{groups+=JSON.parse(c.arguments).items.length}catch{}
 }
 const tools=[...counts].map(([k,n])=>k+' × '+n);
 s.steps.push('返回：'+(tools.join('、')||'文本')+(groups?' · '+groups+' 组':''))
}
function audit(s,phase){
 const lines=[s.chat?'Agent':'快速',...s.steps,'正文分段 '+s.fragments,phase,Math.max(0,Date.now()-s.started)+' ms'];
 if(s.loaded.size)lines.splice(1,0,'能力：'+[...s.loaded].join('、'));
 if(s.duplicates)lines.push('合并重复组 '+s.duplicates);
 try{
  if(traceEnabled()){
   // 开始、首段、预览、结束覆盖同一条，异常退出也能看见最后到达的阶段。
   const entry={id:s.traceId,chat:s.chat?.id||'',time:dateTime(),lines};
   const log=[entry,...readLog().filter(e=>e.id!==s.traceId)].slice(0,20);
   while(new Blob([JSON.stringify(log)]).size>1024*1024)log.pop();
   writeLog(log)
  }
 }catch{/* Diagnostics never block a save. */}
 return lines
}
function stepHTML(lines){
 return lines?`<details class="agentSteps"><summary>执行摘要</summary>${lines.map(l=>'<div>'+esc(l)+'</div>').join('')}</details>`:''
}
function traceEnabled(){return native?!!Rixu.traceEnabled?.():localStorage.traceEnabled==='1'}
function readLog(){return JSON.parse((native?Rixu.readTrace?.():localStorage.agentTrace)||'[]')}
function writeLog(entries){
 const raw=JSON.stringify(entries);
 if(native)Rixu.writeTrace?.(raw);else localStorage.agentTrace=raw
}
function traceSettings(){
 const sheet=chatSheet('Agent 调试',`<label><input type="checkbox" ${traceEnabled()?'checked':''}> 本机调试记录</label>
  <p class="hint">只记录工具、数量、耗时和校验阶段，不含内容及参数。最多 20 次，合计不超过 1 MB。</p>
  <div class="chatActions"><button class="outline" data-copy>复制</button><button class="outline red" data-clear>清除</button></div><div data-log></div>`);
 const redraw=()=>sheet.querySelector('[data-log]').innerHTML=readLog().map(e=>esc(e.time)+stepHTML(e.lines)).join('')||'尚无调试记录';
 sheet.querySelector('input').onchange=e=>{
  if(native)Rixu.enableTrace(e.target.checked);else localStorage.traceEnabled=e.target.checked?'1':'0'
 };
 sheet.querySelector('[data-clear]').onclick=()=>{writeLog([]);redraw()};
 sheet.querySelector('[data-copy]').onclick=async()=>{
  const text=readLog().map(e=>[e.time,...e.lines].join('\n')).join('\n\n');
  const out=sheet.querySelector('output');
  try{
   if(!text)return;
   if(native)Rixu.copyTrace(text);else await navigator.clipboard.writeText(text);
   out.textContent='已复制'
  }catch{out.textContent='复制失败'}
 };
 redraw()
}
