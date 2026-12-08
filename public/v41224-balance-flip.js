// Commit the selected balance immediately; animate only an inert visual copy and the card.
(() => {
 let active=null;
 function clearFlip(){
  const state=active;if(!state)return;active=null;
  clearTimeout(state.timer);state.fold?.cancel();state.unfold?.cancel();state.layer.remove();
  state.card.style.opacity=state.opacity;state.card.classList.remove('is-balance-flipping');
 }
 function flipCard(selector,direction,commit){
  clearFlip();const before=document.querySelector(selector);
  const animate=before&&typeof before.animate==='function'&&!document.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  let ghost,rect;
  if(animate){rect=before.getBoundingClientRect();ghost=before.cloneNode(true);ghost.removeAttribute('id');ghost.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));ghost.querySelectorAll('*').forEach(node=>{for(const attribute of [...node.attributes])if(attribute.name.startsWith('on'))node.removeAttribute(attribute.name);});ghost.inert=true;ghost.setAttribute('aria-hidden','true');ghost.classList.add('balance-flip-ghost');Object.assign(ghost.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px',boxSizing:'border-box'});}
  commit();
  const card=document.querySelector(selector);
  if(!animate||!card)return;
  const layer=document.createElement('div');layer.className='balance-flip-layer desktop-primary-column';layer.inert=true;layer.setAttribute('aria-hidden','true');layer.append(ghost);document.body.append(layer);
  const state={card,layer,opacity:card.style.opacity,fold:null,unfold:null,timer:null};active=state;state.timer=setTimeout(clearFlip,800);card.style.opacity='0';card.classList.add('is-balance-flipping');
  try{
   state.fold=ghost.animate([{transform:'perspective(1100px) rotateY(0deg)'},{transform:'perspective(1100px) rotateY('+(-90*direction)+'deg)'}],{duration:180,easing:'cubic-bezier(.55,0,.85,.45)',fill:'both'});
   state.fold.finished.then(()=>{
    if(active!==state||!card.isConnected){if(active===state)clearFlip();return;}
    layer.remove();card.style.opacity=state.opacity;
    state.unfold=card.animate([{transform:'perspective(1100px) rotateY('+(90*direction)+'deg)'},{transform:'perspective(1100px) rotateY(0deg)'}],{duration:230,easing:'cubic-bezier(.16,1,.3,1)',fill:'both'});
    state.unfold.finished.then(()=>{if(active===state)clearFlip();}).catch(()=>{if(active===state)clearFlip();});
   }).catch(()=>{if(active===state)clearFlip();});
  }catch{clearFlip();}
 };
 const previousSetmode=setmode;
 setmode=value=>{
  const next=Number(value);if(![0,1].includes(next)||next===mode)return;
  if(page==='dashboard')flipCard('#balance',next>mode?1:-1,()=>previousSetmode(next));
  else previousSetmode(next);
 };
 const detailCard='#app .balance[data-balance-artwork]';
 window.setBalanceDetailMode=(next,restoreFocus=false)=>{
  if(page!=='balance'||![0,1].includes(stagingBalanceScope)||![0,1].includes(next)||next===stagingBalanceScope)return;
  flipCard(detailCard,next>stagingBalanceScope?1:-1,()=>{
   stagingBalanceScope=next;expandedLists.balanceBreakdown=false;render();
   if(restoreFocus)document.querySelector('.due-detail-switch [aria-pressed="true"]')?.focus({preventScroll:true});
  });
 };
 let swipe=null;
 document.addEventListener('pointerdown',event=>{
  swipe=page==='balance'&&event.isPrimary&&event.button===0&&event.target.closest(detailCard)?{id:event.pointerId,x:event.clientX,y:event.clientY}:null;
 });
 document.addEventListener('pointerup',event=>{
  if(swipe?.id!==event.pointerId)return;
  const dx=event.clientX-swipe.x,dy=event.clientY-swipe.y;swipe=null;
  if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.3)window.setBalanceDetailMode(dx<0?1:0);
 });
 document.addEventListener('pointercancel',()=>{swipe=null;});
 const detailStyle=document.createElement('style');
 detailStyle.textContent=`
 .due-detail-switch{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:0 0 10px}
 .due-detail-switch button{min-height:36px;padding:5px 6px;border-radius:12px;font-size:11px}
 .due-detail-switch [aria-pressed="true"]{background:var(--blue);color:#fff}
 #app .balance[data-balance-artwork]{touch-action:pan-y}
 `;
 document.head.append(detailStyle);
 const previousRender=render;render=()=>{clearFlip();previousRender();};
 window.addEventListener('resize',clearFlip);
 window.addEventListener('scroll',clearFlip,{capture:true,passive:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clearFlip();});
 window.addEventListener('pagehide',clearFlip);
 matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',clearFlip);
})();
