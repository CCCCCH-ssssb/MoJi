'use strict';
// Local receipts are snapshots. Only the status summary belongs in chatHistory.
const chatKey='moji.conversations.v1';
function readChats(){
 const raw=native?Rixu.readChats():localStorage.getItem(chatKey)||'[]';
 const chats=JSON.parse(raw);
 if(!Array.isArray(chats)||chats.some(c=>!Array.isArray(c.turns)))throw Error('无法读取本机会话');
 return chats
}
function saveChats(chats){
 const raw=JSON.stringify(chats);
 if(new Blob([raw]).size>2*1024*1024)throw Error('会话空间已满，请删除不需要的会话');
 if(native){
  if(!Rixu.saveChats(raw))throw Error('会话保存失败，请检查手机存储')
 }else if(chats.length)localStorage.setItem(chatKey,raw);
 else localStorage.removeItem(chatKey)
}
function newConversation(provider){
 return {id:id(),provider,title:'',memory:'',turns:[]}
}
function saveConversation(chat){
 const list=readChats().filter(c=>c.id!==chat.id);
 saveChats([{...chat,updated:dateTime()},...list])
}
function chatHistory(chat){
 const history=[];
 for(const turn of chat.turns.slice(-8).reverse()){
  const user={role:'user',content:turn.question+(turn.photo?'（曾附照片，本轮未附）':'')};
  const assistant={role:'assistant',content:turn.answer+(turn.outcome?'\n'+turn.outcome:'')};
  if(JSON.stringify([user,assistant,...history]).length>16000)break;
  history.unshift(user,assistant)
 }
 return history
}
function chatInstructions(){
 return `
Agent 模式：history 只用于理解上下文，memory 是本会话用户备注。历史提案不代表已保存，不重复执行。records 仅限本轮。
需要查本地记录且尚未提供时，只返回 {"answer":"说明需要什么及用途","read":{"categories":["expenses"],"from":"YYYY-MM-DD","to":"YYYY-MM-DD","taskName":""},"actions":[]}。一次请求列齐必要数据，日期含首尾；taskName 可选，仅筛选任务。类别：${Object.entries(recordTypes).map(([k,v])=>k+'='+v).join('，')}。
读取由用户审批。若 records 已有日期范围，基于本次提供的内容回答，不再请求读取。无记录避免编造。写入用 actions，不与 read 同时返回。`
}
function chatSheet(title,body){
 const old=$('#chatSheet');if(old){old.close();old.remove()}
 const sheet=document.createElement('dialog');sheet.id='chatSheet';
 sheet.setAttribute('aria-label',title);
 sheet.innerHTML=`<div class="between dialoghead"><h2>${esc(title)}</h2><button class="ib" aria-label="关闭" type="button" data-exit>${ic('close')}</button></div>${body}<output role="alert"></output>`;
 document.body.append(sheet);
 sheet.querySelector('[data-exit]').onclick=()=>sheet.close();
 sheet.onclose=()=>sheet.remove();
 sheet.showModal();
 return sheet
}
function chatList(){
 const s=agentSession,list=readChats().filter(c=>c.provider===s.provider);
 const sheet=chatSheet('历史会话',`<p class="hint">${s.provider} · 仅本机保存，按服务商隔离</p>
  <button type="button" class="newChat" data-new>${ic('plus',18)}新会话</button>`+
 list.map(c=>`<div class="chatRow ${s.chat.id===c.id?'current':''}">
  <button type="button" data-open="${esc(c.id)}"><b>${esc(c.title)}</b><small>${esc(c.updated.replace('T',' '))} · ${c.turns.length} 轮</small></button>
  <button type="button" class="ib" data-remove="${esc(c.id)}" aria-label="删除会话">${ic('trash',18)}</button></div>`).join('')+
 (!list.length?'<p class="emptyChat">还没有历史会话</p>':''));
 // 允许查看历史或明确删除会话，避免误切换后丢失请求或待确认卡片。
 if(s.busy||s.pending||s.stage){
  for(const button of sheet.querySelectorAll('[data-new],[data-open]'))button.disabled=true;
  sheet.querySelector('output').textContent='请先处理当前请求，再切换会话'
 }
 sheet.querySelector('[data-new]').onclick=()=>showChat();
 sheet.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>showChat(list.find(c=>c.id===b.dataset.open)));
 sheet.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{
  const key=b.dataset.remove,chat=list.find(c=>c.id===key);
  const confirm=chatSheet('删除会话？',`<p class="hint">将删除「${esc(chat.title)}」的本机对话和记忆。已写入的任务、开销等记录会保留。</p>
   <div class="chatActions"><button class="outline" data-return>取消</button><button class="primary erase" data-confirm>确认删除</button></div>`);
  confirm.querySelector('[data-return]').onclick=chatList;
  confirm.querySelector('[data-confirm]').onclick=()=>{
   try{
    saveChats(readChats().filter(c=>c.id!==key));
    writeLog(readLog().filter(e=>e.chat!==key));
    if(s.chat.id===key){s.turn=null;showChat()}else chatList()
   }catch(e){confirm.querySelector('output').textContent=e.message}
  }
 })
}
function editConversation(){
 const s=agentSession,c=s.chat;
 const sheet=chatSheet('会话设置',`<form>
  ${field('名称','name',c.title,'text','maxlength="50" placeholder="默认使用第一条消息"')}
  <label>会话记忆<textarea name="memory" rows="4" maxlength="800" placeholder="例如：按自然周分析，通勤单独统计">${esc(c.memory)}</textarea></label>
  <p class="hint">每次发送会带上这段备注及最近最多 8 轮文字，包含回答中引用的信息。原始附件不保留。删除会话会清除本机记忆。</p>
  <button class="primary" type="submit">保存</button></form>`);
 sheet.querySelector('form').onsubmit=e=>{
  e.preventDefault();
  const f=e.target.elements;
  const next={...c,memory:f.memory.value.trim(),title:f.namedItem('name').value.trim()||c.turns[0]?.question.slice(0,30)||'新会话'};
  try{
   if(next.turns.length||next.title||next.memory)saveConversation(next);
   s.chat=next;sheet.close();renderConversation()
  }catch(err){sheet.querySelector('output').textContent=err.message}
 }
}
function renderConversation(){
 const s=agentSession,c=s.chat,box=$('#dialogue');
 $('#threadTitle').textContent=c.title||'新会话';
 $('#threadTitle').title=c.title;
 $('#threadMemory').classList.toggle('remember',!!c.memory);
 const question=q=>`<div class="userBubble">${esc(q.question)}${q.photo?'<small>已附照片</small>':''}</div>`;
 box.innerHTML=c.turns.map(t=>question(t)+
  (t.scope?`<div class="sharedScope">${ic('check',15)}${esc(t.scope)}</div>`:'')+
  `<div class="response">${answerHTML(t.explanation||t.answer)}</div>`+
  receiptHTML(t)+stepHTML(t.steps)).join('')+
  (s.turn?question(s.turn):s.failed?question(s.failed):'');
 if(!box.childElementCount)box.innerHTML=`<div class="chatWelcome"><div>${ic('spark',28)}</div><h2>今天想聊点什么？</h2><p>我可以帮你记账、安排任务、复盘习惯。<br>查记录先征得允许，写入前由你确认。</p></div>`;
 const feed=$('#chatFeed');feed.scrollTop=feed.scrollHeight
}
function rememberTurn(s,answer,outcome=''){
 const turn={...s.turn,answer,outcome};
 // 操作说明仅供本机回看，后续发送的 history 仍只包含操作摘要和结果。
 if(outcome&&s.answer)turn.explanation=s.answer.slice(0,8000);
 for(const older of s.chat.turns.slice(0,-19))delete older.steps;
 s.chat.turns.push(turn);s.chat.title||=turn.question.slice(0,30);
 s.turn=null;
 try{saveConversation(s.chat)}catch(e){toast(e.message+'，本轮仅暂存')}
 renderConversation()
}

function showChat(existing,initial=''){
 const cfg=getConfig(),provider=cfg.active,ready=cfg[provider].ready;
 const chat=existing||newConversation(provider);
 if(chat.provider!==provider)throw Error('请切换至原服务商后打开会话');
 fullPage('AI 助手',`<div class="chatBar">
  ${ib('chatList','list','历史会话')}
  <button type="button" data-act="editChat" id="threadTitle"></button>
  <button type="button" data-act="editChat" class="ib" id="threadMemory" aria-label="会话设置与记忆">${ic('pen',17)}</button>
  ${ib('newChat','plus','新会话')}</div>
  <div id="chatFeed"><div id="dialogue"></div><div id="agentStatus" role="status"></div><div id="changes"></div></div>
  <div class="compose">
   ${aiTools(cfg)}
   <div class="aiExamples" hidden></div>
   <div class="promptBox"><div id="photoBox"></div><div id="attachment"></div>
    <textarea id="askText" name="ask" rows="1" maxlength="4500" placeholder="发消息给磨磨唧记…">${esc(initial)}</textarea>
    <div class="composerBar">${btn('attach','照片','camera','textbtn')}${btn('chatRecords','数据','chart','textbtn')}
    <button class="sendChat" type="submit" aria-label="${ready?'发送':'去配置'}">${ready?ic('sendChat',19):'去配置'}</button></div>
   </div></div>`,(_,fd)=>askAgent(fd),'发送','','agentPage chatPage');
 $('#editor footer').remove();
 agentSession={id:id(),provider,ready,photo:'',busy:false,chat};
 aiTabs(true);
 fitComposer();
 drawPrompts();renderConversation()
}
function setAttachment(req){
 agentSession.attachment=req;
 $('#attachment').innerHTML=req?btn('chatRecords',esc(scopeLabel(req)),'','attachLabel')+ib('detachRecords','close','移除记录'):''
}
function chatRecords(){
 const s=agentSession;if(s.busy)return;
 const last=s.attachment||{categories:[],from:offset(today(),-6),to:today()};
 const sheet=chatSheet('附带本机记录',`<form>
 <div class="ctxChecks">${Object.entries(recordTypes).map(([k,v])=>`<label><input type="checkbox" name="ctx" value="${k}" ${last.categories.includes(k)?'checked':''}>${v}</label>`).join('')}</div>
 <div class="pair">${field('从','from',last.from,'date','required')}${field('到','to',last.to,'date','required')}</div>
 <label id="taskMatch">任务名称（可选）<input type="text" name="matchTitle" maxlength="120" value="${esc(last.taskName)}"></label>
 <p class="hint">只附带到下一轮。发送前可以检查内容，不包含私密笔记。</p>
 <button type="submit" class="primary">确定</button></form>`);
 const form=sheet.querySelector('form');
 form.onchange=()=>sheet.querySelector('#taskMatch').hidden=!form.querySelector('[value=tasks]:checked');
 form.onchange();
 form.onsubmit=e=>{
  e.preventDefault();
  const f=new FormData(form),categories=f.getAll('ctx');
  const req={categories,from:f.get('from'),to:f.get('to'),taskName:categories.includes('tasks')?f.get('matchTitle').trim():''};
  try{
   if(categories.length)prepareRead(req);
   setAttachment(categories.length?req:null);
   sheet.close()
  }catch(e){sheet.querySelector('output').textContent=e.message}
 }
}
function installChat(){
 paths.sendChat='M12 20V4m-7 7 7-7 7 7';
 Object.assign(handlers,{
  stopReply,chatList,editChat:editConversation,chatRecords,
  newChat:()=>showChat(),
  detachRecords:()=>setAttachment(null),
  aiMode:k=>{
   const s=agentSession;
   if(!s||s.busy||s.stage||s.pending)return toast('请先处理当前请求');
   if(!!s.chat===(k==='chat'))return;
   const draft=$('#askText').value,photo=s.photo;
   if(k==='chat'){
    const fd=new FormData($('#editor')),categories=fd.getAll('ctx');
    showChat(s.returnTo,draft);
    if(categories.length)setAttachment({categories,from:fd.get('from'),to:fd.get('to'),taskName:categories.includes('tasks')?fd.get('matchTitle').trim():''})
   }else{
    showAgent(draft);agentSession.returnTo=s.chat;
    if(s.attachment){
     const f=$('#editor'),a=s.attachment;
     for(const el of f.querySelectorAll('[name=ctx]'))el.checked=a.categories.includes(el.value);
     f.elements.from.value=a.from;f.elements.to.value=a.to;f.elements.matchTitle.value=a.taskName;
     $('#contextPanel').open=true;f.onchange()
    }
   }
   if(photo)agentReply(agentSession.id,'image',photo)
  }
 })
}
