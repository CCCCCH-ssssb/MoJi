'use strict';
paths.lock='M5 10H19V21H5ZM8 10V7A4 4 0 0 1 16 7V10M12 14V17';
let currentBook='',noteRequest=null,privateOpen=false;
const openBook=()=>data.books.find(b=>b.id===currentBook);
const bookBy=k=>data.books.find(b=>b.id===k);
const inBook=k=>data.pages.filter(n=>n.book===k).sort((a,b)=>b.updated.localeCompare(a.updated));
function booksValid(d,unique,date){
 return Array.isArray(d.books)&&Array.isArray(d.pages)&&new Set(d.books.map(b=>b.name)).size===d.books.length&&
 d.books.every(b=>b&&unique(b.id)&&typeof b.name==='string'&&b.name.trim()&&b.name.length<=36&&Number.isInteger(b.c)&&!!colors[b.c])&&
 d.pages.every(n=>n&&unique(n.id)&&d.books.some(b=>b.id===n.book)&&typeof n.updated==='string'&&/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(n.updated)&&date(n.updated.slice(0,10))&&
 typeof n.locked==='boolean'&&(n.locked?typeof n.blob==='string'&&/^[A-Za-z0-9+/]{36,}={0,2}$/.test(n.blob)&&n.title===undefined&&n.body===undefined:
 typeof n.title==='string'&&n.title.trim()&&n.title.length<=120&&typeof n.body==='string'&&n.body.length<=60000&&!n.blob))
}
function libraryTabs(){
 return !['goal','review'].includes(page)?'':`<div class="seg spanSeg libraryTabs">${[['goal','目标'],['review','复盘']].map(([k,l])=>btn('flipGoal',l,'',k===page?'chosen':'',k)).join('')}</div>`
}
function noteRows(items,titles={}){
 return '<div class="card leaves">'+(items.map(n=>`<button class="leafRow" data-act="readPage" data-id="${n.id}"><b>${esc(n.locked?titles[n.id]:n.title)}</b><span>${n.updated.slice(0,10).replaceAll('-','/')}　${esc(n.locked?bookBy(n.book).name:n.body.slice(0,90))}</span></button>`).join('')||empty('还没有笔记','pen'))+'</div>'
}
let unlockedTitles=null;
function privateList(){
 const items=data.pages.filter(n=>n.locked);
 requestNote('__list__',JSON.stringify(items.map(({id,blob})=>({id,blob}))),false,raw=>{
  unlockedTitles=JSON.parse(raw);privateRows()
 })
}
function privateRows(){
 if(!unlockedTitles)return;
 const items=data.pages.filter(n=>n.locked).sort((a,b)=>b.updated.localeCompare(a.updated));
 fullPage('私密笔记',noteRows(items,unlockedTitles)+btn('newPrivate','新建私密笔记','plus','addline')+'<small>退出、锁屏或切到后台后自动上锁</small>',null,null,null,'privateRows')
}
function notebooks(){
 const book=openBook(),items=data.pages.filter(n=>!n.locked&&(!book||n.book===book.id)).sort((a,b)=>b.updated.localeCompare(a.updated));
 return `<div class="shelfBar">${ib('privateList','lock','私密笔记')}<div class="chipStrip">
 ${btn('outBook','全部笔记','',book?'':'picked')}${data.books.map(b=>btn('intoBook',esc(b.name),'',book===b?'picked':'',b.id)).join('')}
 ${btn('newBook','新建笔记本','plus')}</div></div>
 <div class="between bookInfo"><small>${items.length} 篇笔记</small>${book?btn('manageBook','管理笔记本','','textbtn',book.id):''}</div>${noteRows(items)}`
}
function bookForm(b=null){
 popup(b?'管理记事本':'新建记事本',field('名称','title',b?.name||'','text','required maxlength="36" autofocus placeholder="例如：灵感、读书笔记"')+
 '<div class="swatches">'+colors.map((v,i)=>`<label><input name="color" type="radio" value="${i}" ${(b?.c??data.books.length%6)===i?'checked':''}><span style="background:${v}">${ic('check',15)}</span></label>`).join('')+'</div>',f=>{
 const name=validateTitle(f.title);
 if(data.books.some(x=>x.name===name&&x.id!==b?.id))throw Error('已有同名记事本');
 const entry={id:b?.id||id(),name,c:+f.color};
 return change(d=>{if(b)Object.assign(d.books.find(x=>x.id===b.id),entry);else d.books.push(entry)},'已保存',()=>currentBook=entry.id)
 },'保存',b&&!inBook(b.id).length?btn('deleteBook','删除空本','','danger',b.id):'')
}
function conceal(){
 unlockedTitles=null;
 if(privateOpen&&!modal.open){document.body.append(statusToast);modal.replaceChildren()}
 noteRequest=null;
 if(privateOpen&&native)Rixu.secureNote(false);
 privateOpen=false
}
function lockNotes(){
 if((privateOpen||noteRequest)&&modal.open){
  modal.close();document.body.append(statusToast);modal.replaceChildren();toast('私密笔记已锁定，未保存的编辑已清除')
 }
 conceal()
}
function requestNote(ref,content,writing,done){
 if(!native)throw Error('请在安卓安装版中使用系统验证');
 if(noteRequest)throw Error('请先完成系统验证');
 const token=id();noteRequest={token,done};privateOpen=true;
 Rixu.noteAuth(token,ref,content,writing)
}
async function noteResult(token,ok,result){
 if(!noteRequest||noteRequest.token!==token)return;
 const done=noteRequest.done;noteRequest=null;
 if(!ok){if(!$('#paperBody')&&!modal.querySelector('.leaves'))conceal();toast(result);return}
 try{await done(result)}catch(e){conceal();toast('笔记无法打开，原数据已保留')}
}
function paperForm(n=null,content=null){
 const text=content||n||{title:'',body:''};
 const ref=n?.id||id();
 const choices=data.books.length?data.books:[{id:id(),name:'默认笔记本',c:0}];
 fullPage(n?'编辑笔记':'写笔记',`<div class="writerMeta"><span>${(n?.updated||dateTime()).replace('T',' ').slice(5)}</span><span id="wordCount"></span>
 <select name="book" aria-label="笔记本">${choices.map(b=>`<option value="${b.id}" ${b.id===(n?.book||currentBook)?'selected':''}>${esc(b.name)}</option>`).join('')}</select>
 <label><input name="lock" type="checkbox" ${n?.locked||unlockedTitles?'checked':''}>私密</label></div>
 <small id="lockHint">后台自动锁定，未保存内容会清除。换机、卸载前先解除加密并备份。</small>
 <input name="title" aria-label="标题" maxlength="120" placeholder="标题" value="${esc(text.title)}" autocomplete="off">
 <textarea id="paperBody" name="body" maxlength="60000" aria-label="笔记正文" placeholder="写下想法…" autocomplete="off" spellcheck="false">${esc(text.body)}</textarea>`,
 f=>{
  const meta={id:ref,book:f.book,locked:!!f.lock,updated:dateTime()},plain={title:validateTitle(f.title.trim()||f.body.trim().split('\n')[0].slice(0,48)),body:f.body};
  const store=body=>change(d=>{
   if(!d.books.length)d.books.push(choices[0]);
   const item={...meta,...body};if(n)d.pages[d.pages.findIndex(x=>x.id===ref)]=item;else d.pages.push(item)
  },'笔记已保存',()=>{if(currentBook)currentBook=meta.book;
    if(!unlockedTitles)return conceal();
    if(meta.locked){unlockedTitles[ref]=plain.title;Rixu.editedPrivate(ref,JSON.stringify(plain))}
    privateRows()});
  if(meta.locked){
   if(!native)throw Error('请在安卓安装版保存私密笔记');
   const blob=Rixu.savePrivate(ref,JSON.stringify(plain));
   if(!blob)throw Error('加密失败，请确认已开启系统锁屏密码');
   return store({blob})
  }
  return store(plain)
 },'保存',n?btn('deletePage','删除','','danger',n.id):'','writer');
 const count=()=>$('#wordCount').textContent=Array.from($('#paperBody').value).length+' 字';
 count();$('#editor').oninput=()=>{modal.dataset.dirty='1';count()};
 if(!n)$('#paperBody').focus();
 const lock=$('#editor').elements.lock;
 lock.onchange=()=>{
  privateOpen=!!(unlockedTitles||n?.locked||lock.checked);$('#lockHint').hidden=!privateOpen;
  if(native)Rixu.secureNote(privateOpen)
 };lock.onchange()
}
function readPage(k){
 const n=data.pages.find(x=>x.id===k);
 if(n.locked){
  const raw=unlockedTitles&&Rixu.readPrivate(k);
  if(!raw)return toast('无法解密，请确认原设备与锁屏凭据');
  paperForm(n,JSON.parse(raw))
 }
 else paperForm(n)
}
function initBooks(){
 modal.addEventListener('close',()=>{if(!modal.open)conceal()});
 Object.assign(handlers,{
  privateList,newPrivate:()=>{if(unlockedTitles)paperForm()},newBook:()=>bookForm(),intoBook:k=>{currentBook=k;render()},outBook:()=>{currentBook='';render()},
  manageBook:k=>bookForm(bookBy(k)),readPage,
  deletePage:k=>popup('删除笔记','<p>确定要删除这篇笔记吗？</p>',()=>change(d=>d.pages=d.pages.filter(n=>n.id!==k),'已删除',()=>{if(unlockedTitles)privateRows()}),'确认删除'),
  deleteBook:k=>popup('删除空记事本','<p>确定要删除这本空记事本吗？</p>',()=>change(d=>d.books=d.books.filter(b=>b.id!==k),'已删除',()=>currentBook=''),'确认删除')
 })
}
