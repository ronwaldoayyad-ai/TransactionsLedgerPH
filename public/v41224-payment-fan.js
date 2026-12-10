// Presentation only: every action opens an existing borrower screen.
(()=>{
 const desktop=matchMedia('(min-width:1024px)'),reduced=matchMedia('(prefers-reduced-motion: reduce)'),motion=PaymentFanCore.motion;
 const paths={calendar:'M5 5h14v16H5Zm3-3v6m8-6v6M5 11h14',arrows:'M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4',qr:'M3 3h6v6H3Zm12 0h6v6h-6ZM3 15h6v6H3Zm12 0h3v3h-3Zm3 3h3v3h-3ZM12 3v3m0 6h3m-3 3v6m6-9h3',document:'M6 3h8l4 4v14H6Zm8 0v5h4M9 12h6m-6 4h6',card:'M3 6h18v14H3Zm0 4h18m-14 6h3m3 0h3',history:'M3 12a9 9 0 1 1 2.64 6.36M3 5v7h7m2-5v5l3 2'};
 const svg=key=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[key]+'"/></svg>';
 let pointerModality=false;
 document.addEventListener('pointerdown',()=>{pointerModality=true;document.body.classList.add('quick-access-pointer');},true);
 document.addEventListener('keydown',()=>{pointerModality=false;document.body.classList.remove('quick-access-pointer');},true);
 let dialog=null,phase='closed',owner=null,openedPage=null,trigger=null,returnFocus=null,timer=0,frame=0,generation=0;
 const eligible=()=>borrowerShortcutsVisible()&&!!quickAccessTrigger();
 function actionButton(action){
  const {page,label,icon}=action;
  const glyph=paths[icon]?svg(icon):dashboardOrbitSvg(icon);
  const badge=page==='lender'?'<span class="quick-access-unread" hidden aria-hidden="true"></span>':'';
  return '<button type="button" class="payment-fan-action" data-fan-page="'+page+'"><span class="payment-fan-icon">'+glyph+badge+'</span><span class="payment-fan-label">'+label+'</span></button>';
 }
 function ensure(){
  if(dialog)return;
  dialog=document.createElement('dialog');dialog.id='paymentFanDialog';dialog.className='payment-fan-dialog';dialog.dataset.phase='closed';dialog.setAttribute('aria-labelledby','paymentFanTitle');dialog.setAttribute('aria-modal','true');dialog.tabIndex=-1;dialog.setAttribute('autofocus','');
  dialog.style.setProperty('--sheet-enter',motion.enter+'ms');
  dialog.style.setProperty('--sheet-exit',motion.exit+'ms');
  dialog.style.setProperty('--sheet-reduced',motion.reduced+'ms');
  dialog.innerHTML='<section class="quick-access-sheet"><header><span class="quick-access-grabber" aria-hidden="true"></span><h2 id="paymentFanTitle">Quick Access</h2></header><nav class="payment-fan-actions" aria-label="Quick Access shortcuts">'+PaymentFanCore.actions.map(actionButton).join('')+'</nav></section>';
  const sheet=dialog.querySelector('.quick-access-sheet'),list=dialog.querySelector('.payment-fan-actions');
  let touch=null;
  sheet.addEventListener('touchstart',event=>{
   if(phase==='open'&&event.touches.length===1&&(!list.contains(event.target)||list.scrollTop<=0)){
    const {clientX:x,clientY:y}=event.touches[0];
    touch={x,y,offset:0};
   }
  },{passive:true});
  sheet.addEventListener('touchmove',event=>{
   if(!touch||event.touches.length!==1)return;
   const {clientX:x,clientY:y}=event.touches[0],dy=y-touch.y;
   if(!touch.offset&&Math.abs(dy)<8&&Math.abs(x-touch.x)<8)return;
   if(!touch.offset&&(dy<=0||Math.abs(x-touch.x)>dy)){touch=null;return;}
   if(event.cancelable)event.preventDefault();
   touch.offset=Math.max(0,dy);
   if(!reduced.matches){
    sheet.classList.add('is-dragging');
    sheet.style.setProperty('--sheet-drag',touch.offset+'px');
   }
  },{passive:false});
  function finishTouch(dismiss){
   const offset=touch?.offset??0;
   touch=null;
   sheet.classList.remove('is-dragging');
   if(dismiss&&offset>=72)close();
   else sheet.style.removeProperty('--sheet-drag');
  }
  sheet.addEventListener('touchend',()=>finishTouch(true));
  sheet.addEventListener('touchcancel',()=>finishTouch(false));
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  dialog.addEventListener('click',event=>{
   event.stopPropagation();
   if(phase!=='open')return;
   const action=event.target.closest('[data-fan-page]');
   if(action)close(action.dataset.fanPage);
   else if(event.target===dialog)close();
  });
  dialog.addEventListener('close',()=>{if(phase!=='closed')finish();});document.body.append(dialog);
 }
 function finish(destination){
  clearTimeout(timer);cancelAnimationFrame(frame);++generation;phase='closed';if(dialog?.open)dialog.close();if(dialog){dialog.dataset.phase='closed';dialog.querySelector('.quick-access-sheet').style.removeProperty('--sheet-drag')};document.body.classList.remove('payment-fan-visible');
  trigger?.setAttribute('aria-expanded','false');const focus=returnFocus;owner=null;openedPage=null;
  queuePawProactive();
  if(['finder','lender','assistant'].includes(destination)&&eligible()){openBorrowerShortcut(destination);return;}
  if(destination==='recent-payments'&&eligible()){
   const latest=sortRecentPayments(stagingData.payments||[],'newest')[0];
   if(latest)openActivityPayment(latest.id,false);else go('payment');
   return;
  }
  if(destination&&eligible()){go(destination);const heading=document.querySelector('#app h1');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}}
  else if(focus?.isConnected&&page!=='login'){focus.focus({preventScroll:true});}
 }
 function close(destination){if(phase==='closed'||phase==='closing')return;clearTimeout(timer);cancelAnimationFrame(frame);const current=++generation;phase='closing';dialog.dataset.phase='closing';dialog.querySelectorAll('[data-fan-page]').forEach(b=>b.disabled=true);timer=setTimeout(()=>{if(current===generation)finish(destination)},reduced.matches?motion.reduced:motion.exit);}
 function open(){
  if(!eligible())return;
  ensure();if(!dialog.open&&document.querySelector('dialog[open]'))return;
  clearTimeout(timer);cancelAnimationFrame(frame);const current=++generation;
  if(phase==='closed'){trigger=quickAccessTrigger();returnFocus=trigger;owner=stagingData.user.id;openedPage=page;document.activeElement?.matches('input,textarea,select')&&document.activeElement.blur();dialog.dataset.phase='initial';removePawProactiveBubble();dialog.querySelector('.payment-fan-actions').scrollTop=0;dialog.showModal();dialog.focus({preventScroll:true});dialog.scrollTop=0;document.body.classList.add('payment-fan-visible');sync();}
  phase='opening';trigger.setAttribute('aria-expanded','true');dialog.querySelectorAll('[data-fan-page]').forEach(b=>b.disabled=false);
  frame=requestAnimationFrame(()=>{
   dialog.getBoundingClientRect();
   if(current!==generation)return;
   phase='open';dialog.dataset.phase='open';
  });
 }
 function sync(){
  const button=quickAccessTrigger();
  const mobile=document.querySelector('#nav button[data-page="payment"]');
  if(mobile&&mobile.querySelector('.nav-label').textContent!=='Q.Access'){
   mobile.querySelector('.nav-label').textContent='Q.Access';mobile.setAttribute('aria-label','Q.Access');
  }
  if(button){
   button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-controls','paymentFanDialog');
   button.setAttribute('aria-expanded',String(dialog?.open===true));
  }
  if(phase!=='closed'&&(!eligible()||stagingData?.user.id!==owner||page!==openedPage||trigger!==button))finish();
  const badge=dialog?.querySelector('.quick-access-unread');
  if(badge){
   const count=dashboardOrbitUnreadCount(stagingData?.messages,stagingData?.user?.id);
   badge.hidden=!count;badge.textContent=count?dashboardOrbitBadgeText(count):'';
   badge.closest('button').setAttribute('aria-label','Message Lender'+(count?', '+count+' unread':''));
  }
 }
 document.addEventListener('click',event=>{const button=event.target.closest('#nav button[data-page="payment"],[data-desktop-page="payment"]');if(!button||button!==quickAccessTrigger()||!eligible())return;event.preventDefault();event.stopImmediatePropagation();phase==='closed'||phase==='closing'?open():close();},true);
 window.addEventListener('loanledger-screen-rendered',sync);
 desktop.addEventListener('change',sync);
 sync();
})();
