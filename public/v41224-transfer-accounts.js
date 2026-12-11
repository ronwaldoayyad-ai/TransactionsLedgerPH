// Public receiving accounts supplied by the lender. Opening a card never sends funds.
const transferAccounts=[
 {id:'maribank',name:'MariBank',account:'12121801589',logo:'maribank.svg',qr:'maribank-qr.svg',color:'#ee6400',end:'#bc4300'},
 {id:'bpi',name:'BPI',account:'1969109731',logo:'bpi.svg',qr:'bpi-qr.svg',color:'#be1832',end:'#850c23'},
 {id:'security',name:'Security Bank',account:'0000004102332',logo:'security.svg',qr:'security-qr.svg',color:'#0468ab',end:'#003b66'},
 {id:'bdo',name:'BDO',account:'012220015323',logo:'bdo.svg',qr:'bdo-qr.svg',color:'#074ac0',end:'#092766'},
 {id:'gcash',name:'GCash',account:'09760032493',logo:'gcash.svg',qr:'gcash-qr.svg',color:'#0663ef',end:'#0034a5'}
];
const transferAsset=name=>'/assets/transfer-accounts/'+name;
const transferIcon=name=>({arrow:'<path d="M7 17 17 7M7 7h10v10"/>',copy:'<rect x="9" y="9" width="11" height="12" rx="2"/><path d="M15 9V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h4"/>',download:'<path d="M12 3v12m-4-4 4 4 4-4M5 16v5h14v-5"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>'}[name]||'');
const transferSvg=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+transferIcon(name)+'</svg>';
function transferPayByDate(view=mode){return stagingDue(view).filter(t=>Number(t.amount)>0&&/^\d{4}-\d{2}-\d{2}$/.test(t.dueDate)).map(t=>t.dueDate).sort().reverse()[0]||null;}
function dashboardBalanceStatus(view=mode){
 if(Math.round(stagingTotal(view)*100)<=0)return {key:'settled',label:'SETTLED',description:'There is no outstanding amount for this balance.'};
 const today=accountDayKey(new Date()),charges=stagingDue(view).filter(row=>{
  if(!stagingOwed(row)||Number(row.amount)<=0||!Number.isFinite(Number(row.amount))||!/^\d{4}-\d{2}-\d{2}$/.test(row.dueDate||''))return false;
  const timestamp=Date.parse(row.dueDate+'T00:00:00Z');return Number.isFinite(timestamp)&&new Date(timestamp).toISOString().slice(0,10)===row.dueDate;
 });
 if(charges.some(row=>row.dueDate<today))return {key:'past-due',label:'PAST DUE',description:'This balance includes unpaid charges with a due date before today.'};
 if(view)return charges.length?{key:'upcoming',label:'UPCOMING',description:'The next balance includes unpaid charges due today or later.'}:null;
 return {key:'on-schedule',label:'ON-SCHEDULE',description:'This current balance has no overdue unpaid charges.'};
}
function dashboardBalanceStatusHTML(view=mode){const status=dashboardBalanceStatus(view);return status?'<span class="balance-status-badge '+status.key+'" data-balance-status="'+status.key+'" role="status" aria-label="'+status.label+': '+status.description+'" title="'+status.description+'"><i aria-hidden="true"></i><span>'+status.label+'</span></span>':'';}
function transferChannelsHTML(){return '<section class="transfer-channels" aria-label="Supported transfer channels"><header class="transfer-channel-heading"><h2>Supported transfer channels</h2><button type="button" class="link transfer-channel-view" onclick="openTransferAccounts(undefined,this)">View transfer accounts</button></header><div>'+transferAccounts.map(a=>'<button type="button" data-transfer-bank="'+a.id+'" onclick="openTransferAccounts(\''+a.id+'\',this)" aria-label="View '+a.name+' transfer account"><img src="'+transferAsset(a.logo)+'" alt="'+a.name+'" loading="lazy"></button>').join('')+'</div></section>';}
const dashboardBeforeTransfers=dashboard;
dashboard=()=>{
 const host=document.createElement('div');host.innerHTML=dashboardBeforeTransfers();
 const card=host.querySelector('#balance');if(!card)return host.innerHTML;
 const mascot=card.querySelector('#mascotBalanceAnchor'),credit=card.querySelector('.account-credit-summary');
 const next=mode===1,label=next?'Next Balance Due':'Current Balance Due',due=transferPayByDate();
 card.dataset.balanceArtwork=next?'next':'current';card.classList.add('dashboard-payment-card');
 card.innerHTML='<div class="balance-content dashboard-payment-main"><div class="dashboard-payment-copy"><div class="label dashboard-payment-title">'+label+dashboardBalanceStatusHTML()+'</div><div class="big"><span class="balance-amount-value">'+cash(stagingTotal())+'</span></div>'+
  '<button type="button" class="balance-count" onclick="go(\'balance\')">'+countLabel(stagingDue().length,'item')+' in this balance <span aria-hidden="true">›</span></button>'+
  (due?'<div class="dashboard-payment-date">'+(next?'Next Due Date':'Due Date')+': <b>'+htmlSafe(stagingDate(due))+'</b></div>':'')+'</div></div>'+
  '<div class="balance-foot dashboard-payment-footer"><span>'+borrowerAccountDisplayHTML()+'</span><button type="button" class="dashboard-balance-hint" onclick="toggleDashboardPaymentCard()" aria-label="Switch Dashboard balance view">Swipe to switch <span aria-hidden="true">↔</span></button></div>';
 if(mascot)card.append(mascot);
 if(credit)card.querySelector('.dashboard-payment-footer').before(credit);
 card.insertAdjacentHTML('afterend',transferChannelsHTML());
 return host.innerHTML;
};
function toggleDashboardPaymentCard(){
 setmode(mode===1?0:1);
 document.querySelector('.dashboard-balance-hint')?.focus({preventScroll:true});
}
const dashboardPaymentStyle=document.createElement('style');
dashboardPaymentStyle.textContent=`
#app .dashboard-payment-card{touch-action:pan-y}
.dashboard-payment-copy{max-width:76%}
.dashboard-payment-card.has-balance-artwork .dashboard-payment-copy{max-width:62%}
.dashboard-payment-card .big{margin:5px 0 8px;font-size:clamp(21px,6.5vw,32px);overflow-wrap:anywhere}
.dashboard-payment-date{font-size:11px;margin:0 0 6px}
.dashboard-payment-card .balance-count{white-space:normal;text-align:left;max-width:100%}
.dashboard-payment-card #mascotBalanceAnchor{position:absolute;right:10px;top:8px}
.dashboard-payment-card.has-balance-artwork #mascotBalanceAnchor{right:7px;bottom:5px;top:auto}
.dashboard-payment-main{position:relative;isolation:isolate}
.dashboard-payment-copy{position:relative;z-index:1}
.dashboard-payment-title{text-transform:uppercase;display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.dashboard-payment-title .balance-status-badge{font-size:8px;white-space:nowrap}
.dashboard-payment-card .balance-count{padding:3px 0;border:0;background:none;text-decoration:underline}
.dashboard-payment-card .dashboard-payment-footer{margin-top:9px;flex-wrap:wrap}
.dashboard-payment-card .account-credit-summary{color:#fff}
.dashboard-balance-hint{border:0;background:transparent;color:inherit;font:inherit;font-size:10px;padding:3px 0;cursor:pointer;white-space:nowrap}
.dashboard-balance-hint span{font-size:13px}
.transfer-channel-heading{display:flex;align-items:center;justify-content:space-between;gap:8px}
.transfer-channel-heading h2{margin:0}
.transfer-channel-view{font-size:10px;text-align:right}
`;
document.head.append(dashboardPaymentStyle);
let transferActive=0,transferDialog=null,transferReturnFocus=null,transferGesture=null,transferDragFrame=null;
function transferPositionCards(drag=0){if(!transferDialog)return;transferDialog.querySelectorAll('.transfer-card').forEach((card,index)=>{let distance=(index-transferActive+5)%5;if(distance>2)distance-=5;const active=distance===0;card.classList.toggle('active',active);card.setAttribute('aria-hidden',String(!active));card.inert=!active;card.style.zIndex=String(5-Math.abs(distance));card.style.setProperty('--card-x',(distance*21+(active?drag:drag*.15))+'px');card.style.setProperty('--card-turn',(distance*3+(active?drag/45:0))+'deg');card.style.setProperty('--card-scale',String(1-Math.abs(distance)*.055));card.style.setProperty('--card-opacity',Math.abs(distance)>1?'.3':'.65');});transferDialog.querySelectorAll('.transfer-dot').forEach((dot,index)=>dot.setAttribute('aria-current',index===transferActive?'true':'false'));transferDialog.querySelector('.transfer-position').textContent=(transferActive+1)+' of 5';transferDialog.querySelector('.transfer-live').textContent=transferAccounts[transferActive].name+' transfer account, '+(transferActive+1)+' of 5';transferDialog.querySelector('.transfer-save').setAttribute('aria-label','Download '+transferAccounts[transferActive].name+' QR code');}
function selectTransferCard(index){transferActive=(index+5)%5;transferPositionCards();}
function transferGenieFrames(dialog){const box=dialog.transferBox||dialog.getBoundingClientRect(),anchor=dialog.transferAnchor;const dx=anchor?anchor.left+anchor.width/2-box.left-box.width/2:0,dy=anchor?anchor.top+anchor.height/2-box.top-box.height/2:box.height/2;return Array.from({length:25},(_,index)=>{const t=index/24,travel=Math.pow(1-t,2),top=28*Math.pow(1-t,3),bottom=42*Math.pow(1-t,1.5);return {offset:t,transform:'translate3d('+(dx*travel)+'px,'+(dy*travel)+'px,0) scale('+(.08+.92*t)+','+(.025+.975*t*t)+')',clipPath:'polygon('+top+'% 0,'+(100-top)+'% 0,'+(100-bottom)+'% 100%,'+bottom+'% 100%)',opacity:Math.min(1,t*4)};});}
function animateTransferGenie(dialog,closing=false){const panel=dialog.querySelector('.transfer-dialog-shell');if(matchMedia('(prefers-reduced-motion: reduce)').matches||typeof panel?.animate!=='function')return null;dialog.classList.toggle('transfer-closing',closing);dialog.classList.toggle('transfer-opening',!closing);if(closing&&dialog.transferAnimation?.playState==='running'){dialog.transferAnimation.reverse();return dialog.transferAnimation;}const frames=transferGenieFrames(dialog);dialog.transferAnimation?.cancel();const animation=panel.animate(frames,{duration:closing?420:560,easing:'cubic-bezier(.2,.65,.25,1)',direction:closing?'reverse':'normal',fill:'both'});dialog.transferAnimation=animation;return animation;}
function closeTransferAccounts(immediate=false){if(!transferDialog)return;const dialog=transferDialog;if(dialog.transferClosing&&immediate!==true)return;cancelAnimationFrame(transferDragFrame);transferGesture=null;dialog.transferClosing=true;const focus=transferReturnFocus;const finish=()=>{if(transferDialog!==dialog)return;dialog.transferAnimation?.cancel();transferDialog=null;transferReturnFocus=null;dialog.close();dialog.remove();if(focus?.isConnected)focus.focus({preventScroll:true});};if(immediate===true){finish();return;}const animation=animateTransferGenie(dialog,true);if(animation)animation.finished.then(finish,finish);else finish();}
function openTransferAccounts(bank='maribank',trigger=null){
 if(transferDialog?.transferClosing)closeTransferAccounts(true);
 if(transferDialog){selectTransferCard(Math.max(0,transferAccounts.findIndex(a=>a.id===bank)));return;}
 transferReturnFocus=trigger||document.activeElement;transferActive=Math.max(0,transferAccounts.findIndex(a=>a.id===bank));const dialog=document.createElement('dialog');transferDialog=dialog;dialog.id='transferAccountsDialog';dialog.className='transfer-dialog';dialog.setAttribute('aria-labelledby','transferHeading');
 dialog.innerHTML='<header class="transfer-header"><span class="transfer-kicker">Receiving accounts</span><button type="button" class="transfer-close" aria-label="Close transfer accounts">'+transferSvg('close')+'</button><h2 id="transferHeading">Select transfer destination</h2><p>Swipe left or right, or drag to switch</p><span class="transfer-position"></span></header><div class="transfer-stage" tabindex="0" role="region" aria-roledescription="carousel" aria-label="Transfer accounts. Use left and right arrow keys.">'+transferAccounts.map(a=>'<article class="transfer-card" data-bank="'+a.id+'" style="--bank-color:'+a.color+';--bank-end:'+a.end+'"><div class="transfer-card-head"><span class="transfer-logo"><img draggable="false" src="'+transferAsset(a.logo)+'" alt="'+a.name+'"></span>'+(a.id==='gcash'?'<span class="transfer-bank-label">GCash</span>':'')+'</div><dl class="transfer-details"><div><dt>Account name</dt><dd class="transfer-account-name">RONWALDO AY YAD</dd></div><div><dt>Account no.</dt><dd><span class="transfer-account-number">'+a.account+'</span><button type="button" class="transfer-copy" data-account="'+a.account+'" aria-label="Copy '+a.name+' account number">'+transferSvg('copy')+'</button></dd></div></dl><img class="transfer-qr" draggable="false" src="'+transferAsset(a.qr)+'" alt="'+a.name+' transfer QR code"><p class="transfer-card-note">Confirm the recipient and transfer fees in your banking app.</p></article>').join('')+'</div><footer class="transfer-footer"><div class="transfer-dots" aria-label="Choose a transfer account">'+transferAccounts.map((a,i)=>'<button type="button" class="transfer-dot" data-index="'+i+'" aria-label="Show '+a.name+'"></button>').join('')+'</div><button type="button" class="transfer-save download-file-action">'+transferSvg('download')+'<span>Save QR code</span></button><p>After transferring, submit your proof of payment in Payments.</p></footer><span class="transfer-live" role="status" aria-live="polite"></span>';
 const shell=document.createElement('div');shell.className='transfer-dialog-shell';while(dialog.firstChild)shell.append(dialog.firstChild);dialog.append(shell);const anchor=transferReturnFocus?.closest?.('.transfer-cta button,[data-transfer-bank]')||document.querySelector('.transfer-view');dialog.transferAnchor=anchor?.getBoundingClientRect();document.body.append(dialog);dialog.querySelector('.transfer-close').onclick=()=>closeTransferAccounts();dialog.addEventListener('cancel',e=>{e.preventDefault();closeTransferAccounts();});dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeTransferAccounts();}});
 dialog.querySelectorAll('.transfer-dot').forEach(dot=>dot.onclick=()=>selectTransferCard(Number(dot.dataset.index)));dialog.querySelectorAll('.transfer-copy').forEach(button=>button.onclick=()=>copyTransferAccount(button.dataset.account));dialog.querySelector('.transfer-save').onclick=downloadTransferQR;
 const stage=dialog.querySelector('.transfer-stage');stage.addEventListener('keydown',e=>{if(e.target!==stage)return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();selectTransferCard(transferActive+(e.key==='ArrowRight'?1:-1));}});
 stage.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('button'))return;transferGesture={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,time:performance.now(),horizontal:false};try{stage.setPointerCapture(e.pointerId);}catch{} });
 stage.addEventListener('pointermove',e=>{const g=transferGesture;if(!g||g.id!==e.pointerId)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;if(!g.horizontal&&Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){transferGesture=null;return;}if(Math.abs(dx)>10)g.horizontal=true;if(!g.horizontal)return;e.preventDefault();g.lastX=e.clientX;stage.classList.add('dragging');cancelAnimationFrame(transferDragFrame);transferDragFrame=requestAnimationFrame(()=>transferPositionCards(Math.max(-150,Math.min(150,dx))));});
 const end=e=>{const g=transferGesture;if(!g||g.id!==e.pointerId)return;transferGesture=null;cancelAnimationFrame(transferDragFrame);stage.classList.remove('dragging');const dx=e.clientX-g.x,velocity=Math.abs(dx)/Math.max(1,performance.now()-g.time);if(e.type!=='pointercancel'&&g.horizontal&&(Math.abs(dx)>45||(Math.abs(dx)>15&&velocity>.45)))selectTransferCard(transferActive+(dx<0?1:-1));else transferPositionCards();};stage.addEventListener('pointerup',end);stage.addEventListener('pointercancel',end);stage.addEventListener('lostpointercapture',()=>{if(transferGesture){transferGesture=null;stage.classList.remove('dragging');transferPositionCards();}});
 transferPositionCards();dialog.showModal();dialog.transferBox=dialog.getBoundingClientRect();dialog.querySelector('.transfer-close').focus({preventScroll:true});const animation=animateTransferGenie(dialog);animation?.finished.then(()=>{if(!dialog.transferClosing){animation.commitStyles?.();animation.cancel();dialog.classList.remove('transfer-opening');}},()=>{});
}
async function copyTransferAccount(account){try{if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(account);else{const field=document.createElement('textarea');field.value=account;field.setAttribute('readonly','');field.style.cssText='position:fixed;opacity:0';(transferDialog||document.body).append(field);field.select();const success=document.execCommand('copy');field.remove();if(!success)throw Error('Copy unavailable');}toast('Account number copied.');}catch{toast('Unable to copy. Select and copy the account number.');}}
async function downloadTransferQR(){const account=transferAccounts[transferActive];return downloadAppFile(async()=>{const response=await fetch(transferAsset(account.qr));if(!response.ok)throw Error('Unable to load this QR code. Please retry.');const source=await response.blob();if(!account.qr.endsWith('.svg'))return source;const url=URL.createObjectURL(source);try{const image=await new Promise((resolve,reject)=>{const item=new Image();item.onload=()=>resolve(item);item.onerror=()=>reject(Error('Unable to prepare the QR code.'));item.src=url;});const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;canvas.getContext('2d').drawImage(image,0,0);return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Unable to prepare the QR code.')),'image/png'));}finally{URL.revokeObjectURL(url);}},account.name.replace(/\s+/g,'-')+'-transfer-QR.png','image/png');}

const goBeforeTransferAccounts=go;go=destination=>{if(transferDialog)closeTransferAccounts(true);goBeforeTransferAccounts(destination);};
render();
