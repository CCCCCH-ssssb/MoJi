'use strict';
paths.order='M4 7h16M4 12h16M4 17h16';

// 只取当前层，避免把展开的后代或末尾的“添加子任务”当作排序项。
const orderRows=box=>[...box.querySelectorAll(':scope > .taskwrap')];

// 先按原有日期与状态分组，手动顺序只在组内生效，不改变周期任务的选取顺序。
function orderedTasks(items){
 return items.slice().sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity))
}
function orderGroup(key){
 return app.querySelector(`.taskboard [data-task="${key}"]`)?.parentElement
}
function taskOrder(key){
 const box=orderGroup(key);
 if(!box)return;
 modal.close();
 const rows=orderRows(box);
 if(rows.length<2)return;
 const current=rows.find(row=>row.dataset.task===key);
 const top=current.getBoundingClientRect().top;
 // 原位替换行尾操作，排序期间防止误勾选、误编辑。退出时由 render 恢复。
 $('.shell').classList.add('sorting');
 for(const button of app.querySelectorAll('button'))button.disabled=true;
 box.classList.add('ordering');
 for(const row of rows){
  const title=row.querySelector('.taskbody strong').textContent;
  row.querySelector('.rowend').innerHTML=`<button type="button" class="orderHandle" aria-label="拖动排序 · ${esc(title)}">${ic('order')}</button>`
 }
 app.insertAdjacentHTML('beforeend',`<div class="orderBar">${btn('cancelOrder','取消')}<span>拖动右侧横线调整顺序</span>${btn('saveOrder','完成','','primary',key)}</div>`);
 window.scrollBy(0,current.getBoundingClientRect().top-top);
 enableReorder(box)
}
function saveOrder(key){
 const box=orderGroup(key);
 if(!box||box.querySelector('.moving'))return;
 const positions=new Map(orderRows(box).map((row,i)=>[row.dataset.task,i]));
 return change(d=>{
  const {items,parent}=findTask(d.tasks,key);
  if(parent)items.sort((a,b)=>positions.get(a.id)-positions.get(b.id));
  else for(const item of items)if(positions.has(item.id))item.rank=positions.get(item.id)
 },'顺序已保存')
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&$('.ordering'))render()
});
// 按整棵任务树的实际高度让位，拖动过程中不改 DOM 顺序，松手后才落位。
function enableReorder(box){
 let drag,frame;
 const bar=$('.orderBar');
 // 边缘滚动只在当前分组内生效，手指离开边缘后停止逐帧计算。
 function move(){
  frame=0;
  if(!drag||!box.isConnected)return;
  const {rows,rects,index,y,start}=drag;
  const {top,bottom,height}=rects[index];
  const min=rects[0].top-top,max=rects.at(-1).bottom-bottom;
  const delta=Math.max(min,Math.min(max,y+window.scrollY-start));
  let to=index;
  for(let i=0;i<rows.length;i++){
   const center=rects[i].top+rects[i].height/2;
   if(i<index&&top+delta<center)to=Math.min(to,i);
   if(i>index&&bottom+delta>center)to=i
  }
  drag.to=to;
  rows.forEach((item,i)=>{
   const shift=i>index&&i<=to?-height:i<index&&i>=to?height:0;
   item.style.transform=`translateY(${i===index?delta:shift}px)`
  });
  const up=y<52&&delta>min;
  const down=y>bar.getBoundingClientRect().top-42&&delta<max;
  if(up||down){
   const before=window.scrollY;
   window.scrollBy(0,up?-8:8);
   if(window.scrollY!==before)frame=requestAnimationFrame(move)
  }
 }
 box.onpointerdown=e=>{
  const row=e.target.closest('.orderHandle')?.closest('.taskwrap');
  if(!row||drag||!e.isPrimary||e.button!==0)return;
  e.preventDefault();
  const rows=orderRows(box),index=rows.indexOf(row);
  const rects=rows.map(item=>item.getBoundingClientRect());
  drag={rows,rects,index,id:e.pointerId,y:e.clientY,start:e.clientY+window.scrollY};
  box.setPointerCapture(e.pointerId);
  row.classList.add('moving');move()
 };
 box.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  drag.y=e.clientY;
  if(!frame)frame=requestAnimationFrame(move)
 };
 function end(e){
  if(drag?.id!==e.pointerId)return;
  // 快速松手时，最后一次移动可能还在等待下一帧。
  if(e.type==='pointerup'&&frame){
   cancelAnimationFrame(frame);
   move()
  }
  cancelAnimationFrame(frame);
  const {rows,index,to}=drag;
  drag=null;
  box.classList.add('settling');
  if(e.type==='pointerup'){
   if(to<index)rows[to].before(rows[index]);
   if(to>index)rows[to].after(rows[index])
  }
  for(const item of rows)item.style.transform='';
  rows[index].classList.remove('moving');
  void box.offsetHeight;
  box.classList.remove('settling')
 }
 box.onpointerup=box.onpointercancel=box.onlostpointercapture=end;
 box.onkeydown=e=>{
  if(drag||!e.target.matches('.orderHandle')||!['ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();
  const row=e.target.closest('.taskwrap'),rows=orderRows(box),i=rows.indexOf(row);
  if(e.key==='ArrowUp')rows[i-1]?.before(row);
  else rows[i+1]?.after(row);
  e.target.focus()
 }
}
