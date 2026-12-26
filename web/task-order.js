'use strict';
paths.order='M4 7h16M4 12h16M4 17h16';

// 先按原有日期与状态分组，手动顺序只在组内生效，不改变周期任务的选取顺序。
function orderedTasks(items){
 return items.slice().sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity))
}
function taskOrder(key){
 const {task,parent,items}=findTask(data.tasks,key);
 const group=app.querySelector(`.listgroup > [data-task="${key}"]`)?.parentElement;
 const ids=group?[...group.querySelectorAll(':scope > [data-task]')].map(el=>el.dataset.task):[];
 const byId=new Map(items.map(t=>[t.id,t]));
 const rows=parent?items:ids.map(id=>byId.get(id));
 if(!rows.length)return toast('请在任务清单中长按排序');
 if(rows.length===1)return toast('当前分组只有一项');
 const title=parent?'子任务排序':'任务排序';
 const list=rows.map(t=>`<div data-key="${t.id}" class="orderRow ${t===task?'picked':''}"><b>${esc(t.title)}</b><button type="button" aria-label="拖动排序 · ${esc(t.title)}">${ic('order')}</button></div>`).join('');
 popup(title,'<small>拖动右侧横线调整同级顺序</small><div id="orderList">'+list+'</div>',()=>{
  const order=[...$('#orderList').children].map(row=>row.dataset.key);
  return change(d=>{
   const {items,parent}=findTask(d.tasks,key);
   const positions=new Map(order.map((id,i)=>[id,i]));
   if(parent)items.sort((a,b)=>positions.get(a.id)-positions.get(b.id));
   else for(const item of items)if(positions.has(item.id))item.rank=positions.get(item.id)
  },'顺序已保存')
 });
 const box=$('#orderList');
 enableReorder(box);
 box.querySelector('.picked').scrollIntoView({block:'nearest'})
}
// 固定行高，拖动时仅改变位移，松手一次性调整 DOM；取消手势无需还原数据。
function enableReorder(box){
 let drag,frame;
 const rows=()=>[...box.children];
 function move(){
  if(!drag||!box.isConnected||!modal.open)return;
  const {row,index,y,height,offset}=drag;
  const rect=box.getBoundingClientRect();
  const delta=Math.max(0,Math.min(box.scrollHeight-height,y-rect.top+box.scrollTop-offset))-index*height;
  drag.to=Math.max(0,Math.min(box.childElementCount-1,index+Math.round(delta/height)));
  rows().forEach((item,i)=>{
   const shift=i>index&&i<=drag.to?-height:i<index&&i>=drag.to?height:0;
   item.style.transform='translateY('+(item===row?delta:shift)+'px)'
  });
  const speed=y<rect.top+34?-8:y>rect.bottom-34?8:0;
  if(speed&&box.scrollHeight>box.clientHeight)box.scrollTop+=speed;
  frame=requestAnimationFrame(move)
 }
 box.onpointerdown=e=>{
  const row=e.target.closest('button')?.parentElement;
  if(!row||drag||!e.isPrimary||e.button!==0)return;
  e.preventDefault();
  const {height,top}=row.getBoundingClientRect();
  drag={row,index:rows().indexOf(row),id:e.pointerId,y:e.clientY,offset:e.clientY-top,height};
  box.setPointerCapture(e.pointerId);
  row.classList.add('moving');move()
 };
 box.onpointermove=e=>{if(drag?.id===e.pointerId)drag.y=e.clientY};
 function end(e){
  if(!drag||e&&drag.id!==e.pointerId)return;
  cancelAnimationFrame(frame);
  const {row,index,to}=drag;
  drag=null;
  if(e?.type==='pointerup'&&to!==index)box.insertBefore(row,box.children[to+(to>index?1:0)]||null);
  box.classList.add('settling');
  for(const item of rows())item.style.transform='';
  row.classList.remove('moving');
  void box.offsetHeight;
  box.classList.remove('settling')
 }
 box.onpointerup=box.onpointercancel=box.onlostpointercapture=end;
 box.onkeydown=e=>{
  if(!['ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();
  const row=e.target.parentElement;
  if(e.key==='ArrowUp')row.previousElementSibling?.before(row);
  else row.nextElementSibling?.after(row);
  e.target.focus()
 }
}
