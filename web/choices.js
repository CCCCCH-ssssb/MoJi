'use strict';
// Keep the select as the form control: dynamic options, validation and change handlers
// stay in one place. A separate dialog never replaces the editor underneath.
(()=>{
 const sheet=document.createElement('dialog');
 sheet.id='choiceSheet';
 sheet.setAttribute('aria-labelledby','choiceTitle');
 document.body.append(sheet);
 function choose(input){
  if(sheet.open||!input.isConnected||input.disabled)return;
  const label=input.getAttribute('aria-label')||input.closest('label')?.firstChild?.textContent.trim()||'请选择';
  const items=Array.from(input.options).filter(o=>!o.hidden&&!o.disabled);
  sheet.innerHTML=`<div class="dialoghead"><h2 id="choiceTitle">${esc(label)}</h2><button type="button" class="ib" aria-label="关闭">${ic('close')}</button></div>
   ${items.length>7?'<input type="search" placeholder="搜索选项" aria-label="搜索选项">':''}<div class="choices"></div>`;
  const list=sheet.querySelector('.choices'),search=sheet.querySelector('input');
  const draw=()=>{
   const q=search?.value.trim().toLowerCase()||'';
   list.innerHTML=items.filter(o=>o.text.toLowerCase().includes(q)).map(o=>
    `<button type="button" data-index="${o.index}" aria-pressed="${o.selected}"><span>${esc(o.text)}</span>${o.selected?ic('check',19):''}</button>`
   ).join('')||'<p class="hint">没有匹配的选项</p>';
   list.scrollTop=0
  };
  draw();
  if(search)search.oninput=draw;
  sheet.onclick=e=>{
   const button=e.target.closest('button');
   if(!button&&e.target!==sheet)return;
   sheet.close();
   if(!button?.hasAttribute('data-index')||!input.isConnected)return;
   const index=Number(button.dataset.index);
   if(index===input.selectedIndex)return;
   input.selectedIndex=index;
   for(const type of ['input','change'])input.dispatchEvent(new Event(type,{bubbles:true}))
  };
  sheet.showModal();
  list.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
 }
 const match=e=>e.target.matches?.('select:not([multiple]):not(:disabled)');
 document.addEventListener('mousedown',e=>{if(match(e))e.preventDefault()},true);
 document.addEventListener('click',e=>{if(match(e)){e.preventDefault();choose(e.target)}},true);
 document.addEventListener('keydown',e=>{
  if(match(e)&&['Enter',' ','ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();choose(e.target)}
 },true)
})();
