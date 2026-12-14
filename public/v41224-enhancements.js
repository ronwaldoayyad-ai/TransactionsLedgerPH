// Requested changes to the approved UI, using only the scoped staging payload.
const enhancementStyle=document.createElement('style');
enhancementStyle.textContent=`
.acknowledgement-dialog,.acknowledgement-dialog h2,.acknowledgement-dialog p,.acknowledgement-dialog .ack-close{color:var(--ink)!important}
.acknowledgement-dialog a{color:var(--blue)}body.dark .acknowledgement-dialog a{color:#8ebdff}
.head .avatar{width:38px!important;height:38px!important;min-width:38px;min-height:38px;overflow:hidden;display:block;line-height:38px;text-align:center}
.account-avatar{overflow:hidden;min-width:48px;min-height:48px;max-height:48px;display:block;line-height:48px;text-align:center}
.account-avatar.large{width:64px!important;height:64px!important;max-height:64px;line-height:64px}
.avatar img,.account-avatar img{width:100%!important;height:100%!important;max-width:100%;max-height:100%;object-fit:cover!important;display:block;border-radius:inherit}
.avatar img.animated-profile-avatar,.account-avatar img.animated-profile-avatar{object-fit:contain!important}
.account-finder:not(.finder-compact) #finderInput,.account-finder .finder-search-icon,.account-finder .finder-collapse{border:0!important;border-left:0!important;border-right:0!important;outline:none!important;box-shadow:none!important}
.notification-bell{overflow:visible}.notification-unread-count{position:absolute;right:-2px;top:-2px;min-width:18px;height:18px;padding:0 4px;display:grid;place-items:center;border:2px solid var(--surface,#fff);border-radius:12px;background:#ff3b52;color:white;font-size:10px;font-weight:800;line-height:14px;font-style:normal}
.notification-filters{padding:11px 6px 7px;gap:6px;align-items:center}.notification-filters button{position:relative;overflow:visible;padding:6px 9px;font-size:10px;line-height:16px;min-height:30px}.notification-filter-badge{position:absolute;right:-4px;top:-6px;min-width:17px;height:17px;padding:0 4px;display:grid;place-items:center;border:2px solid var(--surface,#fff);border-radius:12px;background:#ff3b52;color:#fff;font-size:9px;font-weight:800;line-height:13px;pointer-events:none}
.account-finder .finder-inner #finderInput::placeholder{font-size:12px!important}
.installment-category-tabs button,.transaction-status-filters button{padding:6px 9px;min-height:30px;font-size:10px;line-height:16px}
.notification-unread-count,.notification-filter-badge,.notification-card-top i[aria-label="Unread"]{animation:notification-unread-pulse 2s ease-in-out infinite;transform-origin:center}
@keyframes notification-unread-pulse{0%,100%{transform:scale(1);box-shadow:0 0 0 0 rgba(255,59,82,.22)}50%{transform:scale(1.08);box-shadow:0 0 0 4px rgba(255,59,82,0)}}
@media(prefers-reduced-motion:reduce){.notification-unread-count,.notification-filter-badge,.notification-card-top i[aria-label="Unread"]{animation:none}}
.installment-principal{font-weight:800;color:var(--ink)}
.item.payment-credit{background:#edf9f2}.item.payment-credit,.item.payment-credit *{color:#078653!important}body.dark .item.payment-credit{background:#153b2d}body.dark .item.payment-credit,body.dark .item.payment-credit *{color:#91e8bd!important}
.installment-category-section{margin-top:16px}.installment-category-section .sectiontitle{margin-bottom:9px}
.installment-category-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin:12px 0;padding:4px 0 5px;border-radius:16px 16px 0 0;background:var(--surface,#fff)}
.installment-category-tabs button{border:0;border-bottom:4px solid var(--line,#d7e4ed);background:transparent;color:var(--ink);min-height:45px;padding:6px 3px;font:700 .73rem/1.2 system-ui}
.installment-category-tabs button.sel{color:#15765f;border-bottom-color:#15765f}
.dark .installment-category-tabs button.sel{color:#96e5cc;border-bottom-color:#62c5a7}
.installment-category-tabs button:focus-visible{outline:2px solid var(--blue);outline-offset:-3px}
.chat-widget-panel{min-height:160px!important}.chat-widget-resize{position:absolute;bottom:2px;right:3px;z-index:3;width:25px;height:25px;padding:0;border:0;background:transparent;color:var(--muted);cursor:nwse-resize;touch-action:none;font-size:22px;line-height:25px}.chat-widget-resize:focus-visible{outline:2px solid var(--blue);border-radius:6px}
`;
document.head.appendChild(enhancementStyle);
let installmentCategoryFilter='all';
let stagingBalanceScope='all',stagingBalanceOrigin='dashboard',returningToStagingBalance=false;
const stagingBalanceRows=()=>stagingBalanceScope==='all'?stagingRows().filter(stagingOwed):stagingDue(stagingBalanceScope);
const approvedPayableBreakdownItem=payableBreakdownItem;
payableBreakdownItem=(...args)=>{
 const html=approvedPayableBreakdownItem(...args),amount=Number(String(args[2]).replace(/[^\d.-]/g,''));
 return amount<0?html.replace(/\bbreakdown-past-due\s*/g,'').replace(/class="item\b/,'class="item payment-credit'):html;
};
const approvedGo=go;
go=destination=>{
 if(destination==='balance'&&page!=='balance'&&!returningToStagingBalance){
  stagingBalanceOrigin=page;
  stagingBalanceScope=page==='dashboard'?mode:'all';
  expandedLists.balanceBreakdown=false;
 }
 approvedGo(destination);
};
const approvedGoBack=goBack;
goBack=()=>{
 if(page!=='installmentDetail'||previousPage!=='balance')return approvedGoBack();
 returningToStagingBalance=true;
 try{
  approvedGoBack();
  if(page==='balance')previousPage=stagingBalanceOrigin;
 }finally{
  returningToStagingBalance=false;
 }
};
transactionBreakdownItems=()=>(page==='balance'?stagingBalanceRows():stagingDue()).map(t=>{const index=isStagingInstallment(t)?stagingIndex().loanIndexes.get(t.loanId):null;return payableBreakdownItem(htmlSafe(t.description),'Due '+stagingDate(t.dueDate),cash(t.amount),t.dueDate,'',index??null,'▣').replace(/<(div|button) /,'<$1 data-staging-transaction-id="'+htmlSafe(t.id)+'" ');});
// Match the dashboard's documented Manila-calendar balance status rules.
function detailBalanceMeta(rows,scope,today=accountDayKey(new Date())){
 const dates=[...new Set(rows.filter(t=>stagingOwed(t)&&Number(t.amount)>0).map(t=>t.dueDate).filter(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d))].sort();
 const total=rows.reduce((sum,row)=>sum+Number(row.amount),0);
 const status=Math.round(total*100)<=0?'settled':dates.some(d=>d<today)?'past':scope===0?'scheduled':dates.length?'upcoming':'';
 const due=dates.filter(d=>d>=today)[0]||dates[dates.length-1];
 return {status,due};
}
function detailBalanceHeading(label,rows,scope){
 if(scope==='all')return '<div class="label">'+label+'</div>';
 const {status}=detailBalanceMeta(rows,scope),names={past:'PAST DUE',scheduled:'ON-SCHEDULE',upcoming:'UPCOMING',settled:'SETTLED'};
 return '<div class="detail-balance-heading"><div class="balance-eyebrow">'+label.toUpperCase()+'</div>'+(status?'<span class="detail-balance-status '+status+'"><i aria-hidden="true"></i>'+names[status]+'</span>':'')+'</div>';
}
function detailBalanceDate(rows,scope){
 if(scope==='all')return '';
 const {due}=detailBalanceMeta(rows,scope);
 return '<div class="detail-balance-date">Due Date: '+(due?htmlSafe(stagingDate(due)):'Not set')+'</div>';
}
balance=()=>{const rows=stagingBalanceRows(),label=stagingBalanceScope==='all'?'Outstanding Balance':stagingBalanceScope?'Next Balance Due':'Current Balance Due';return '<button type="button" class="screen-back" onclick="goBack()"><span aria-hidden="true">‹</span> Back</button>'+head(label,'Items included in this balance view')+'<div class="glass balance"'+(stagingBalanceScope==='all'?'':' data-balance-artwork="'+(stagingBalanceScope?'next':'current')+'" tabindex="0" aria-label="Switch balance view" onkeydown="if(event.target===this && (event.key===\'ArrowLeft\'||event.key===\'ArrowRight\'||event.key===\'Enter\'||event.key===\' \')){event.preventDefault();setBalanceDetailMode(event.key===\'ArrowLeft\'?0:event.key===\'ArrowRight\'?1:1-stagingBalanceScope,true)}"')+'>'+detailBalanceHeading(label,rows,stagingBalanceScope)+'<div class="big">'+cash(rows.reduce((sum,t)=>sum+t.amount,0))+'</div>'+detailBalanceDate(rows,stagingBalanceScope)+'<div class="due">'+countLabel(rows.length,'item')+' in this balance</div></div>'+'<section class="section"><h2 style="margin-bottom:10px">Transactions Detailed Breakdown</h2><div class="glass">'+(rows.length?expandableRowsHTML('balanceBreakdown',transactionBreakdownItems(),5):'<div class="empty-state">No items in this balance view.</div>')+'</div></section><button class="primary" style="margin-top:18px" onclick="openBalancePayment()">Attach Proof of Payment</button>';};
const dashboardBeforeProofAction=dashboard;
dashboard=()=>{
 const html=dashboardBeforeProofAction();
 const host=document.createElement('div');
 host.innerHTML=html;
 const breakdown=[...host.querySelectorAll('section > .sectiontitle > h2')].find(heading=>heading.textContent==='Transactions Detailed Breakdown')?.closest('section');
 breakdown?.classList.add('dashboard-transaction-breakdown');
 if(stagingDue().length)breakdown?.insertAdjacentHTML('beforeend','<button type="button" class="primary dashboard-breakdown-proof" style="margin-top:12px" onclick="openBalancePayment(stagingDue())">Attach Proof of Payment</button>');
 return host.innerHTML;
};
dashboardDueListHTML=()=>{
 const dates=[...new Set(stagingDue().map(t=>t.dueDate))].sort((a,b)=>b.localeCompare(a)),shown=dashboardDuesExpanded?dates:dates.slice(0,2);
 return '<div class="balance-due-list" aria-label="Due dates">'+shown.map(d=>'<div class="balance-due-row '+(d<localToday()?'past-due':'')+'"><span class="balance-due-dot"></span><span class="balance-due-label">'+(d<localToday()?'Past due':d===localToday()?'Due today':mode?'Next due':'Current due')+'</span><b>'+stagingDate(d)+'</b></div>').join('')+'</div>'+(dates.length>2?'<button type="button" class="balance-due-toggle" aria-expanded="'+dashboardDuesExpanded+'" onclick="toggleDashboardDues()">'+(dashboardDuesExpanded?'Show fewer due dates':'Show '+countLabel(dates.length-2,'more due date'))+'</button>':'');
};
const approvedDashboardDueAdvisory=dashboardDueAdvisory;
dashboardDueAdvisory=()=>{
 if(!stagingData)return '';
 const today=Date.parse(accountDayKey(new Date())+'T00:00:00Z'),groups=new Map();
 for(const row of stagingDue(mode)){
  if(!stagingOwed(row)||!/^\d{4}-\d{2}-\d{2}$/.test(row.dueDate||''))continue;
  const timestamp=Date.parse(row.dueDate+'T00:00:00Z');
  if(!Number.isFinite(timestamp)||new Date(timestamp).toISOString().slice(0,10)!==row.dueDate)continue;
  const delta=Math.round((timestamp-today)/86400000);
  if(delta>=0)continue;
  if(!groups.has(row.dueDate))groups.set(row.dueDate,{date:row.dueDate,delta,count:0,hasCharge:false});
  const group=groups.get(row.dueDate);group.count++;group.hasCharge ||= Number(row.amount)>0;
 }
 const dates=[...groups.values()].filter(d=>d.hasCharge).sort((a,b)=>a.date.localeCompare(b.date));
 if(!dates.length)return '';
 const items=dates.reduce((sum,d)=>sum+d.count,0),expired=dates.filter(d=>d.delta<-3).length;
 const grace=expired===dates.length?'The 3-day grace period for '+(dates.length===1?'this due date':'these due dates')+' has ended.':expired?countLabel(expired,'payment date')+' '+(expired===1?'is':'are')+' beyond the 3-day grace period; '+countLabel(dates.length-expired,'payment date')+' '+(dates.length-expired===1?'is':'are')+' still within it.':(dates.length===1?'This payment is':'These payments are')+' still within the 3-day grace period.';
 return '<aside class="dashboard-due-advisory '+(expired?'beyond-grace':'')+'" data-balance-mode="'+mode+'" role="status"><span class="due-advisory-icon" aria-hidden="true">⚠</span><div><div class="due-advisory-heading"><b>Past-due payment advisory</b><span>Past due</span></div><p>You have <strong>'+countLabel(dates.length,'past-due payment date')+' (starting from '+stagingDate(dates[0].date)+')</strong> covering <strong>'+countLabel(items,'unpaid item')+'.</strong> '+grace+'</p><p><em>Please note that unpaid balances are subject to a monthly Late Payment Fee and a 3% monthly Finance Charge if not paid in full.</em></p></div></aside>';
};
// Switch only the balance region; keep the header, Finder, chat and recent activity mounted.
const approvedSetmode=setmode;
setmode=value=>{
 const next=Number(value);if(![0,1].includes(next)||next===mode)return;
 const card=document.querySelector('#balance');if(page!=='dashboard'||!card){approvedSetmode(next);return;}
 const direction=next>mode?1:-1;mode=next;dashboardDuesExpanded=false;
 const template=document.createElement('template');template.innerHTML=dashboard();
 card.classList.toggle('next-due',!!mode);
 card.querySelectorAll('.switch button').forEach((button,index)=>{button.classList.toggle('sel',index===mode);button.setAttribute('aria-pressed',String(index===mode));});
 const newCard=template.content.querySelector('#balance');
 card.querySelector('.balance-content').replaceWith(newCard.querySelector('.balance-content'));
 card.dataset.balanceArtwork=newCard.dataset.balanceArtwork;
 card.querySelector('.balance-artwork-layer')?.remove();
 card.classList.remove('has-balance-artwork');
 card.style.removeProperty('--balance-artwork-color');
 updateBorrowerBalanceArtwork();
 document.querySelector('#app .dashboard-due-advisory')?.remove();
 const advisory=template.content.querySelector('.dashboard-due-advisory');if(advisory)card.after(advisory);
 const breakdown=document.querySelector('#app .dashboard-transaction-breakdown');
 const updatedBreakdown=template.content.querySelector('.dashboard-transaction-breakdown');
 if(breakdown&&updatedBreakdown){
  breakdown.querySelector('.glass')?.replaceWith(updatedBreakdown.querySelector('.glass'));
  breakdown.querySelector('.dashboard-breakdown-proof')?.remove();
  const proof=updatedBreakdown.querySelector('.dashboard-breakdown-proof');
  if(proof)breakdown.append(proof);
 }
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
  for(const element of [advisory].filter(Boolean))element.animate([{opacity:.35,transform:'translateX('+direction*10+'px)'},{opacity:1,transform:'translateX(0)'}],{duration:280,easing:'cubic-bezier(.22,1,.36,1)'});
 }
};
const approvedRenderFinder=renderFinder;
let finderRenderedOwner=null,finderRenderedSource=null;
renderFinder=()=>{
 // Keep the focused input and pending first search intact during data updates.
 const owner=stagingData?.user?.id||null,mounted=document.querySelector('#accountFinder');
 const sameOwner=owner===finderRenderedOwner,sourceChanged=finderRenderedSource!==stagingData;
 finderRenderedOwner=owner;finderRenderedSource=stagingData;
 if(!sameOwner){finderQuery='';finderFilter='All';finderStatusFilter='All';}
 if(sameOwner&&borrowerShortcutsVisible()&&mounted&&mounted.classList.contains('finder-compact')===finderCompact){
  positionFinder();
  if(sourceChanged&&!finderCompact&&finderQuery.trim())requestAnimationFrame(renderStagingFinderResults);
  return;
 }
 approvedRenderFinder();
 document.querySelector('.finder-collapse')?.remove();
 const input=document.querySelector('#finderInput');
 if(input){input.placeholder='Search loans, payments…';input.setAttribute('aria-label','Search your loans, payments and more');}
};
let stagingListOwner=null,stagingMessageVisible=20;
const borrowerListBatchSize=10;
function pagedBorrowerRows(key,items,renderRow,initial=5,renderGroup=null){
 const state=expandedLists[key],visible=state===true?items.length:Math.max(initial,Number(state)||0);
 const action=(name,label)=>'<button type="button" class="list-more-button" data-list-action="'+name+'" onclick="pageBorrowerRows(this,'+initial+')">'+label+'</button>';
 const controls=items.length<=initial?'':visible<items.length?action('more','View More')+action('all','View All'):action('collapse','Collapse All');
 const batch=items.slice(0,visible);
 return (renderGroup?renderGroup(batch,renderRow):batch.map(renderRow).join(''))+(controls?'<div class="list-more-wrap borrower-list-actions" data-paged-list="'+key+'">'+controls+'</div>':'');
}
function pageBorrowerRows(button,initial){
 const key=button.parentElement.dataset.pagedList,action=button.dataset.listAction;
 expandedLists[key]=action==='all'?true:action==='collapse'?false:Math.max(initial,Number(expandedLists[key])||0)+borrowerListBatchSize;
 render();
 const controls=document.querySelector('[data-paged-list="'+key+'"]');
 (controls?.querySelector('[data-list-action="'+action+'"]')||controls?.querySelector('button'))?.focus({preventScroll:true});
}
const historyFilters=['All','Payments','Fees','Account Credit','Proof of Payment','Installment Transactions','Straight Transactions','Disbursements'];
function setBorrowerHistoryFilter(index){
 if(!historyFilters[index]||hf===historyFilters[index])return;
 const scroll=document.querySelector('.history-filters')?.scrollLeft||0;
 hf=historyFilters[index];
 for(const key of Object.keys(expandedLists))if(key.startsWith('history-')||key==='fee-history'||key==='proof-submission-history')delete expandedLists[key];
 render();
 const filters=document.querySelector('.history-filters');
 if(filters){filters.scrollLeft=scroll;filters.querySelector('.sel')?.focus({preventScroll:true});}
}
const borrowerHistoryListStyle=document.createElement('style');
borrowerHistoryListStyle.textContent=`
.history-filters.filter{display:flex;flex-wrap:nowrap;overflow-x:auto;max-width:100%;min-width:0;overscroll-behavior-x:contain;padding-bottom:5px;scrollbar-width:thin}
.history-filters.filter button{flex:0 0 auto;white-space:nowrap}
.borrower-list-actions{display:flex;justify-content:center;gap:8px;flex-wrap:wrap}
`;
document.head.append(borrowerHistoryListStyle);
const approvedExpandableRows=expandableRowsHTML;
expandableRowsHTML=(key,rows,limit=3)=>approvedExpandableRows(key,rows,Math.max(1,Math.min(5,limit)));
const approvedRecentRender=renderRecentPayments;
renderRecentPayments=()=>{approvedRecentRender();const button=document.querySelector('.recent-view-all');if(button){button.hidden=recentPaymentTotal<=5;const footer=button.closest('.recent-more-footer');if(footer)footer.hidden=button.hidden;button.setAttribute('aria-expanded',String(recentShowAll));}};
const approvedRecentFilter=setRecentPaymentFilter;
setRecentPaymentFilter=value=>{recentShowAll=false;recentPaymentLimit=5;approvedRecentFilter(value);};
const approvedDisbursementRows=disbursementRows;
disbursementRows=()=>{const host=document.createElement('div');host.innerHTML=approvedDisbursementRows();const rows=[...host.querySelectorAll(':scope > .disbursement-row')];return rows.length?expandableRowsHTML('disbursements',rows.map(el=>el.outerHTML),5):host.innerHTML;};
const approvedFilterDisbursements=filterDisbursements;
filterDisbursements=value=>{expandedLists.disbursements=false;approvedFilterDisbursements(value);};
const approvedMessages=messages;
messages=()=>{const host=document.createElement('div');host.innerHTML=approvedMessages();const thread=host.querySelector('#chatMessages');if(thread){const rows=[...thread.querySelectorAll('.chat-row')];rows.slice(0,Math.max(0,rows.length-stagingMessageVisible)).forEach(row=>row.remove());if(rows.length>20){const button=document.createElement('button');button.className='list-more-button';button.type='button';button.textContent=stagingMessageVisible<rows.length?'Show more messages':'Show fewer messages';button.setAttribute('onclick',stagingMessageVisible<rows.length?'stagingMessageVisible+=20;render()':'stagingMessageVisible=20;render()');thread.prepend(button);}}return host.innerHTML;};
localToday=()=>accountDayKey(new Date());
let finderCacheSource=null,finderRecordCache=[],finderQueryTimer=null,finderResultOffset=0;
let finderMatchSource=null,finderMatchQuery=null,finderMatchCache=[];
const normalizeFinder=value=>String(value||'').normalize('NFKD').toLowerCase().replace(/,/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const originalFinderRecords=finderRecords;
finderRecords=()=>{
 if(finderCacheSource!==stagingData){
  finderRecordCache=originalFinderRecords().map(r=>({...r,_search:normalizeFinder(r.title+' '+r.detail+' '+(r.searchTerms||'')),_type:finderRecordType(r),_status:finderRecordStatus(r)}));
  finderCacheSource=stagingData;
 }
 return finderRecordCache;
};
finderResults=(query,ignoreFilters=false)=>{
 const normalized=normalizeFinder(String(query).slice(0,200));if(!normalized)return [];
 const records=finderRecords();
 if(finderMatchSource!==records||finderMatchQuery!==normalized){
  const words=normalized.split(/\s+/);finderMatchCache=records.filter(r=>words.every(w=>r._search.includes(w)));
  finderMatchSource=records;finderMatchQuery=normalized;
 }
 return ignoreFilters?finderMatchCache:finderMatchCache.filter(r=>(finderFilter==='All'||r._type===finderFilter)&&(finderStatusFilter==='All'||r._status===finderStatusFilter));
};
function renderStagingFinderResults(){
 if(!borrowerShortcutsVisible()||!finderQuery.trim()||finderCompact)return;
 const matches=finderResults(finderQuery),total=finderResults(finderQuery,true).length,size=50;
 finderResultOffset=Math.min(finderResultOffset,Math.max(0,Math.floor((matches.length-1)/size)*size));
 let overlay=document.querySelector('#finderResultsOverlay');
 if(!overlay){const host=document.querySelector('#accountFinder')?.closest('.phone-screen');if(!host)return;overlay=document.createElement('div');overlay.id='finderResultsOverlay';overlay.className='finder-results-overlay';host.appendChild(overlay);overlay.addEventListener('pointerdown',event=>{if(event.target===overlay)closeFinderResults()});overlay.addEventListener('keydown',event=>{if(event.key==='Escape')closeFinderResults()});}
 const visible=matches.slice(finderResultOffset,finderResultOffset+size);
 overlay.innerHTML='<section class="finder-results-dialog" role="dialog" aria-label="Account search results"><div class="finder-result-heading"><div><b>Account results</b><small>'+matches.length+' of '+total+' matching records</small></div><button type="button" aria-label="Close search results" onclick="closeFinderResults()">×</button></div>'+finderFilterControls(finderQuery)+'<div id="finderResultList">'+(visible.length?visible.map(r=>'<button type="button" class="finder-result" onclick="selectFinderResult(decodeURIComponent(\''+encodeURIComponent(r.id).replace(/'/g,'%27')+'\'))"><span class="finder-result-symbol" aria-hidden="true">'+(r.loanIndex!==undefined?'▣':r.receipt?'▤':'⌕')+'</span><span><b>'+htmlSafe(r.title)+'</b><small>'+htmlSafe(r.detail)+'</small></span><span aria-hidden="true">›</span></button>').join(''):'<p class="finder-empty">No matching records. Try another search or clear the filters.</p>')+'</div>'+(matches.length>size?'<div class="finder-filter-controls"><span>Showing '+(finderResultOffset+1)+'–'+(finderResultOffset+visible.length)+' of '+matches.length+'</span><button type="button" '+(finderResultOffset===0?'disabled':'')+' onclick="pageFinderResults(-1)">Previous</button><button type="button" '+(finderResultOffset+size>=matches.length?'disabled':'')+' onclick="pageFinderResults(1)">Next</button></div>':'')+'</section>';
 document.querySelector('#finderInput')?.setAttribute('aria-expanded','true');
}
function pageFinderResults(direction){finderResultOffset=Math.max(0,finderResultOffset+direction*50);renderStagingFinderResults();}
updateFinderResults=query=>{clearTimeout(finderQueryTimer);finderQuery=String(query).slice(0,200);finderResultOffset=0;if(!finderQuery.trim()){closeFinderResults(true);return;}finderQueryTimer=setTimeout(renderStagingFinderResults,150);};
const oldCloseFinder=closeFinderResults;
closeFinderResults=(immediate=false)=>{clearTimeout(finderQueryTimer);oldCloseFinder(immediate);};
function collapseUnfocusedFinder(event){if(borrowerShortcutsVisible()&&!finderCompact&&!event.target.closest('#accountFinder,.finder-results-dialog'))setFinderCompact(true);}
document.addEventListener('pointerdown',collapseUnfocusedFinder);
document.addEventListener('focusout',event=>{if(event.target.id==='finderInput')setTimeout(()=>{if(borrowerShortcutsVisible()&&!finderCompact&&!document.activeElement?.closest('#accountFinder,#finderResultsOverlay'))setFinderCompact(true);},0);});
let stagingChatSize=null,stagingChatResize=null;
const stagingChatSizeKey=()=>'loanledger-chat-size-'+(stagingData?.user.id||'signed-out');
function saveStagingChatSize(){try{localStorage.setItem(stagingChatSizeKey(),JSON.stringify(stagingChatSize))}catch{}}
function resizeStagingChat(width,height){
 const mount=document.querySelector('#chatWidgetMount'),panel=mount?.querySelector('.chat-widget-panel');if(!mount||!panel)return;
 const maxWidth=Math.max(0,mount.clientWidth-24),maxHeight=Math.max(0,chatPanelBounds(mount).bottom-16);
 stagingChatSize={width:Math.round(Math.min(maxWidth,Math.max(Math.min(240,maxWidth),width))),height:Math.round(Math.min(maxHeight,Math.max(Math.min(180,maxHeight),height)))};
 panel.style.setProperty('width',stagingChatSize.width+'px','important');panel.style.setProperty('height',stagingChatSize.height+'px','important');positionChatPanel();
}
function startStagingChatResize(event){
 if(event.button!==undefined&&event.button!==0)return;const mount=document.querySelector('#chatWidgetMount'),panel=mount?.querySelector('.chat-widget-panel');if(!panel)return;
 const frame=mount.getBoundingClientRect(),sx=frame.width/Math.max(1,mount.clientWidth)||1,sy=frame.height/Math.max(1,mount.clientHeight)||1;
 stagingChatResize={pointerId:event.pointerId,x:event.clientX,y:event.clientY,width:panel.offsetWidth,height:panel.offsetHeight,sx,sy};event.preventDefault();event.stopPropagation();event.currentTarget.setPointerCapture(event.pointerId);
}
function moveStagingChatResize(event){if(!stagingChatResize||event.pointerId!==stagingChatResize.pointerId)return;event.preventDefault();const drag=stagingChatResize;resizeStagingChat(drag.width+(event.clientX-drag.x)/drag.sx,drag.height+(event.clientY-drag.y)/drag.sy);}
function endStagingChatResize(event){if(stagingChatResize&&event.pointerId===stagingChatResize.pointerId){stagingChatResize=null;saveStagingChatSize();}}
function keyStagingChatResize(event){const changes={ArrowRight:[10,0],ArrowLeft:[-10,0],ArrowDown:[0,10],ArrowUp:[0,-10]}[event.key];if(!changes)return;event.preventDefault();event.stopPropagation();const panel=document.querySelector('.chat-widget-panel');if(panel){resizeStagingChat(panel.offsetWidth+changes[0],panel.offsetHeight+changes[1]);saveStagingChatSize();}}
const originalFloatingWidget=floatingMessagesWidget;
floatingMessagesWidget=()=>originalFloatingWidget().replace('<div class="chat-widget-context">Cash Loan ···· 4821 <span>','<div class="chat-widget-context">'+borrowerAccountDisplayHTML()+' <span>').replace('</section><button type="button" class="chat-widget-launcher"','<button type="button" class="chat-widget-resize" aria-label="Resize messages window. Drag or use arrow keys." title="Resize messages window" onpointerdown="startStagingChatResize(event)" onpointermove="moveStagingChatResize(event)" onpointerup="endStagingChatResize(event)" onpointercancel="endStagingChatResize(event)" onlostpointercapture="endStagingChatResize(event)" onkeydown="keyStagingChatResize(event)">◢</button></section><button type="button" class="chat-widget-launcher"');
const originalPositionChat=positionChatPanel;
positionChatPanel=(root=document.querySelector('.chat-widget'))=>{
 const mount=document.querySelector('#chatWidgetMount'),panel=root?.querySelector('.chat-widget-panel');
 if(mount&&panel&&chatWidgetOpen&&stagingChatSize){const width=Math.min(stagingChatSize.width,Math.max(0,mount.clientWidth-24)),height=Math.min(stagingChatSize.height,Math.max(0,chatPanelBounds(mount).bottom-16));panel.style.setProperty('width',width+'px','important');panel.style.setProperty('height',height+'px','important');}
 originalPositionChat(root);
};
transactionItem=(icon,title,sub,amount,color='',kind='',status='',extraClass='',dateText='')=>{
 sub=transactionEventDescription(sub,status,kind);if(dateText)sub+='<br><span class="transaction-date-label">Transaction Date · '+dateText+'</span>';
 const value=cash(Math.abs(Number(amount)||0)),negative=Number(amount)<0;
 let markup=item(icon,title,sub,value,color).replace('<span class="amt">'+value+'</span>','<span class="amt'+(negative?' transaction-amount':'')+'">'+(negative?'-':'')+value+'</span>');
 if(negative)markup=markup.replace(/class="item\b/,'class="item payment-credit');
 if(extraClass)markup=markup.replace(/class="item\b([^"]*)"/,'class="item$1 '+extraClass+'"');
 const ledgerStatus=({'Payments':'Paid','Past Dues':'Past Due','Payment Received':'Paid','Refund Processed':'Refunded'})[status]||status||({'Payment Received':'Paid','Refund Processed':'Refunded'})[kind];
 const statusTone=({'Paid':'paid','Upcoming':'upcoming','Past Due':'past-dues','Refunded':'refunded','Cancelled':'cancelled'})[ledgerStatus];
 // Straight transaction list already inserts its own status tag.
 if(statusTone&&!(page==='transactions'&&extraClass==='transaction-row')){
  markup=markup.replace('</small></div>','</small></div><span class="transaction-status-tag status-'+statusTone+'">'+ledgerStatus+'</span>');
 }
 return markup;
};
// Sort raw dates and amounts; missing dates stay last in either date direction.
function stagingCompareValues(a,b,sort=txSort){
 const dateA=Number.isFinite(a.date)?a.date:null,dateB=Number.isFinite(b.date)?b.date:null;
 const dateOrder=dateA===null?(dateB===null?0:1):dateB===null?-1:(sort==='Oldest'?dateA-dateB:dateB-dateA);
 const amountOrder=sort==='Amount: high to low'?b.amount-a.amount:sort==='Amount: low to high'?a.amount-b.amount:0;
 return amountOrder||dateOrder||String(a.id).localeCompare(String(b.id),undefined,{numeric:true});
}
function stagingCompareTransactions(a,b){return stagingCompareValues({date:a[7],amount:Number(a[3])||0,id:a[8]},{date:b[7],amount:Number(b[3])||0,id:b[8]});}
function stagingCompareLatestTransactions(a,b){return stagingCompareValues({date:a[7],amount:Number(a[3])||0,id:a[8]},{date:b[7],amount:Number(b[3])||0,id:b[8]},'Newest');}
function stagingCompareProfileGroups(a,b){const x=stagingLoans()[a.index],y=stagingLoans()[b.index];return stagingCompareValues({date:Date.parse(x.txnDate),amount:x.principal,id:x.id},{date:Date.parse(y.txnDate),amount:y.principal,id:y.id},'Newest');}
function stagingTransactionDate(timestamp){return Number.isFinite(timestamp)?stagingDate(new Date(timestamp).toISOString()):'—';}
const stagingLoanActive=loan=>!['cancelled','refunded','completed'].includes(String(loan.status).toLowerCase())&&(stagingIndex().byLoan.get(loan.id)||[]).some(stagingOwed);
const stagingCategory=loan=>TransactionGroups.defaultInstallmentGroup(loan);
const stagingVisibleGroups=()=>stagingGroups().map((group,index)=>({group,index,loan:stagingLoans()[index]})).filter(({loan,group})=>(!excludeFullyPaidInstallments||stagingLoanActive(loan))&&(installmentCategoryFilter==='all'||stagingCategory(loan)===installmentCategoryFilter)&&(!txSearch||`${group[0]} ${loan.loanCategory==='cash_loan'?'Cash Loan':'Retail Installments'} ${group[2]} ${group[4]}`.toLowerCase().includes(txSearch.toLowerCase()))).sort((a,b)=>stagingCompareValues({date:Date.parse(a.loan.txnDate),amount:Number(a.loan.principal)||0,id:a.loan.id},{date:Date.parse(b.loan.txnDate),amount:Number(b.loan.principal)||0,id:b.loan.id}));
loanProfileCategory=group=>({cash_loan:'Cash Loan',retail_installment:'Retail Installments'}[stagingCategory(stagingLoans().find(l=>l.id===group[5])||{})]||'Unclassified');
function setInstallmentCategory(value){if(!['all','cash_loan','retail_installment'].includes(value))return;installmentCategoryFilter=value;render();}
const oldExclude=setExcludeFullyPaidInstallments;
setExcludeFullyPaidInstallments=value=>{for(const key of ['installmentGroups-cash_loan','installmentGroups-retail_installment','installmentGroups-unclassified'])expandedLists[key]=false;oldExclude(value);};
installmentGroupCards=()=>{
 const cards=stagingVisibleGroups();
 const control='<div class="installment-filter"><div class="installment-filter-copy"><b>Installment transactions</b><small>'+(excludeFullyPaidInstallments?'Showing active and unpaid groups':'Showing all groups')+'</small></div><div class="installment-filter-control"><span>'+(excludeFullyPaidInstallments?'Fully paid installments are hidden':'Fully paid installments are shown')+'</span><label class="installment-switch"><input type="checkbox" role="switch" aria-label="Exclude fully paid installment transactions" aria-checked="'+excludeFullyPaidInstallments+'" '+(excludeFullyPaidInstallments?'checked':'')+' onchange="setExcludeFullyPaidInstallments(this.checked)"><span class="installment-switch-track"></span></label></div></div>';
 const tabs='<div class="installment-category-tabs" role="group" aria-label="Filter installment category">'+[['all','All'],['cash_loan','Cash Loan'],['retail_installment','Retail Installments']].map(([id,name])=>'<button type="button" class="'+(installmentCategoryFilter===id?'sel':'')+'" aria-pressed="'+(installmentCategoryFilter===id)+'" onclick="setInstallmentCategory(\''+id+'\')">'+name+'</button>').join('')+'</div>';
 const sections=[['cash_loan','Cash Loan'],['retail_installment','Retail Installments'],['unclassified','Unclassified']].filter(([id])=>id!=='unclassified'||cards.some(x=>stagingCategory(x.loan)===id)).map(([id,title])=>{
  const bucket=cards.filter(x=>stagingCategory(x.loan)===id);
  if(installmentCategoryFilter!=='all'&&installmentCategoryFilter!==id)return '';
  const renderRow=({group:c,index:idx})=>{const past=installmentPastDueCount(c);return '<div class="item installment-click installment-group-row" role="button" tabindex="0" onclick="openInstallment('+idx+')" onkeydown="if(event.key===\'Enter\'||event.key===\' \')openInstallment('+idx+')"><div class="ico">▣</div><div class="itext"><b>'+c[0]+(past?'<span class="schedule-overdue-label">'+past+' PAST DUE</span>':'')+'</b><small><strong class="installment-principal">'+c[1]+'</strong> · '+c[2]+'</small><small class="transaction-date-label">Transaction Date · '+c[4]+'</small><div class="group-progress" role="progressbar" aria-label="'+c[0]+' payment progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+c[3]+'"><span style="width:'+c[3]+'%"></span></div><div class="group-progress-label"><span>'+c[3]+'% paid</span><span>View schedule ›</span></div></div><span class="arrow">›</span></div>'};
  return '<section class="installment-category-section" data-loan-category="'+id+'"><div class="sectiontitle"><div class="transaction-group-heading"><h3>'+title+'</h3>'+transactionTotalHTML(displayedAmountTotal(bucket.map(entry=>entry.loan.principal)))+'</div><span class="count">'+bucket.length+'</span></div><div class="glass">'+(bucket.length?pagedBorrowerRows('installmentGroups-'+id,bucket,renderRow):'<div class="empty-state">No '+title.toLowerCase()+' to show.</div>')+'</div></section>';
 }).join('');return control+tabs+sections;
};
/* Match proof activity status/amount alignment for ledger rows. */
const ledgerPillStyle=document.createElement('style');
ledgerPillStyle.textContent=`
.item:has(>.transaction-status-tag):not([data-payment-proof-id]){display:grid;grid-template-columns:auto minmax(0,1fr) auto;grid-template-areas:"icon title status" "icon dates amount";column-gap:10px;row-gap:3px}
.item:has(>.transaction-status-tag):not([data-payment-proof-id])>.ico{grid-area:icon}
.item:has(>.transaction-status-tag):not([data-payment-proof-id])>.itext{display:contents}
.item:has(>.transaction-status-tag):not([data-payment-proof-id])>.itext>b{grid-area:title;min-width:0;overflow-wrap:anywhere}
.item:has(>.transaction-status-tag):not([data-payment-proof-id])>.itext>small{grid-area:dates;margin:0}
.item:has(>.transaction-status-tag):not([data-payment-proof-id])>.amt{grid-area:amount;justify-self:end;align-self:start}
.item:has(>.transaction-status-tag):not([data-payment-proof-id])>.transaction-status-tag{grid-area:status;justify-self:end;margin:0}
.item:has(>.transaction-status-tag):not([data-payment-proof-id])>.arrow{grid-column:3;justify-self:end}
#app .history-installment-link{padding-block:10px}
#app .history-installment-link>.arrow{display:none}
body.dark .transaction-status-tag.status-paid{background:#164337;color:#75e0bc}
body.dark .transaction-status-tag.status-upcoming,body.dark .transaction-status-tag.status-past-dues{background:#49391e;color:#ffd390}
body.dark .transaction-status-tag.status-refunded{background:#382950;color:#d6b6ff}
body.dark .transaction-status-tag.status-cancelled{background:#472735;color:#ffaec1}
`;
document.head.append(ledgerPillStyle);

const oldTransactions=transactions;
const borrowerTransactionTypes=[['cash_loan','Cash Loan'],['retail_installment','Retail Installments'],['straight','Straight Transactions']];
let borrowerTransactionType='cash_loan';
function selectBorrowerTransactionType(type){
 if(!borrowerTransactionTypes.some(([id])=>id===type))return;
 borrowerTransactionType=type;
 render();
 document.getElementById('borrower-transaction-type-'+type)?.focus();
}
function borrowerTransactionTypeKey(event){
 if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
 event.preventDefault();
 const index=borrowerTransactionTypes.findIndex(([id])=>id===borrowerTransactionType),count=borrowerTransactionTypes.length;
 const next=event.key==='Home'?0:event.key==='End'?count-1:(index+(event.key==='ArrowLeft'?-1:1)+count)%count;
 selectBorrowerTransactionType(borrowerTransactionTypes[next][0]);
}
function borrowerTransactionTypeTabs(){
 return '<div class="installment-category-tabs" role="tablist" aria-label="Transaction types">'+borrowerTransactionTypes.map(([id,label])=>{
  const active=id===borrowerTransactionType;
  return '<button type="button" role="tab" id="borrower-transaction-type-'+id+'" aria-controls="borrower-transaction-type-panel-'+id+'" aria-selected="'+active+'" tabindex="'+(active?0:-1)+'" class="'+(active?'sel':'')+'" onclick="selectBorrowerTransactionType(&quot;'+id+'&quot;)" onkeydown="borrowerTransactionTypeKey(event)">'+label+'</button>';
 }).join('')+'</div>';
}
function borrowerTransactionSections(){
 const container=document.createElement('div');
 container.innerHTML=oldTransactions().replace('Review straight activity and installment schedules','All loan groups, installments, and transactions');
 container.querySelectorAll('.transaction-status-tag.status-past-dues').forEach(p=>{p.textContent='Past Due';});
 return container;
}
transactions=()=>{
 const previous=installmentCategoryFilter;
 let host;
 try{
  installmentCategoryFilter=borrowerTransactionType==='straight'?'all':borrowerTransactionType;
  host=borrowerTransactionSections();
 }finally{installmentCategoryFilter=previous;}
 const installment=host.querySelector('.transaction-group:not([data-transaction-group="straight"])'),straight=host.querySelector('[data-transaction-group="straight"]');
 if(!installment||!straight)return host.innerHTML;
 const control=installment.querySelector('.installment-filter');
 if(control){
  control.querySelector('b').textContent='Transactions';
  control.querySelector('small').textContent='Showing all types of transactions';
 }
 installment.querySelector('.installment-category-tabs')?.remove();
 installment.querySelector(':scope > .sectiontitle')?.remove();
 const active=borrowerTransactionType==='straight'?straight:installment;
 const panel=document.createElement('section');
 panel.className='borrower-transaction-types';
 panel.setAttribute('aria-label','Transactions');
 panel.innerHTML=(control?.outerHTML||'')+borrowerTransactionTypeTabs();
 control?.remove();
 for(const [id] of borrowerTransactionTypes){
  const section=document.createElement('div');
  section.id='borrower-transaction-type-panel-'+id;
  section.setAttribute('role','tabpanel');
  section.setAttribute('aria-labelledby','borrower-transaction-type-'+id);
  section.hidden=id!==borrowerTransactionType;
  if(!section.hidden)section.append(active);
  panel.append(section);
 }
 if(active===straight)installment.remove();
 else straight.remove();
 host.append(panel);
 return host.innerHTML;
};
straightTransactions=()=>{const host=borrowerTransactionSections();return '<button type="button" class="screen-back" onclick="goBack()"><span aria-hidden="true">‹</span> Back</button>'+head('Straight Transactions','Your direct transactions')+host.querySelector('.transaction-tools').outerHTML+host.querySelector('.transaction-group[data-transaction-group="straight"]').outerHTML;};
const oldHead=head;
head=(title,subtitle='')=>oldHead(title,subtitle).replace('<i class="notification-unread-dot"></i>',unreadNotificationCount()?'<span class="notification-unread-count" aria-hidden="true">'+unreadNotificationCount()+'</span>':'');
const approvedNotificationInbox=notificationInbox;
notificationInbox=()=>{
 const host=document.createElement('div');host.innerHTML=approvedNotificationInbox();
 const unread=notificationItems.filter(n=>!notificationReadIds.has(n.id));
 host.querySelectorAll('.notification-filters button').forEach(button=>{
  const label=button.textContent.trim(),kind=label==='Payments'?'Payment':label,count=unread.filter(n=>kind==='All'||kind==='Unread'||n.kind===kind).length;
  button.dataset.notificationFilter=kind;button.setAttribute('aria-label',label+(count?', '+count+' unread notification'+(count===1?'':'s'):''));
  if(count){const badge=document.createElement('span');badge.className='notification-filter-badge';badge.setAttribute('aria-hidden','true');badge.textContent=String(count);button.appendChild(badge);}
 });return host.innerHTML;
};
currentProfileAvatar=()=>profileAvatarCatalog.find(a=>a.id===stagingData?.preference?.avatar_id)||null;
const approvedAvatarPicker=openProfileAvatarPicker;
openProfileAvatarPicker=()=>{approvedAvatarPicker();if(stagingData?.user.avatarUrl){const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent='Use uploaded profile photo';button.style.marginBottom='12px';button.onclick=()=>stagingSend({type:'avatar',id:null,usePhoto:true});document.querySelector('#profileAvatarPicker .profile-avatar-grid')?.before(button);}};
selectProfileAvatar=id=>{if(!profileAvatarCatalog.some(a=>a.id===id))return;stagingSend({type:'avatar',id,usePhoto:false});};
removeProfilePhoto=()=>stagingSend({type:'avatar',id:null,usePhoto:false});
// Crop uploads await the existing authenticated storage integration. Never claim a local-only preview was saved.
applyPhotoCrop=stagingPending;
toggleNotificationRead=id=>stagingSend({type:'notification-read',id,read:!notificationReadIds.has(id)});
markAllNotificationsRead=()=>notificationItems.filter(n=>!notificationReadIds.has(n.id)).forEach(n=>stagingSend({type:'notification-read',id:n.id,read:true}));
markAllNotificationsUnread=()=>notificationItems.filter(n=>notificationReadIds.has(n.id)).forEach(n=>stagingSend({type:'notification-read',id:n.id,read:false}));
function stagingAcknowledgement(payment){
 const loan=stagingData.loans.find(l=>l.id===payment.loanId);
 return {number:'AR-'+payment.id,issuedAt:payment.submittedAt,borrower:stagingData.user.name,account:borrowerAccountNumber(),amount:payment.amount,paidDate:payment.paidDate||'Not recorded',method:({bank_transfer:'Bank Transfer',gcash:'GCash',maya:'Maya',cash:'Cash'}[payment.method]||payment.method),reference:payment.reference||'Not recorded',proofName:payment.fileName,entryMode:'copied',items:[{id:payment.loanId,title:loan?.label||'Submitted loan reference: '+payment.loanId,transactionDate:loan?.txnDate||'Not recorded',dueDate:'Not recorded',amount:null}],allocationsKnown:false,notes:payment.note||'',status:payment.status,version:'4.12.24'};
}
showAcknowledgement=(id,view=false)=>{const record=recentPayments.find(p=>p.id===id);if(!record?.acknowledgement)return;closeAcknowledgement();const dialog=document.createElement('dialog');dialog.id='acknowledgementDialog';dialog.className='acknowledgement-dialog';dialog.dataset.recordId=id;dialog.addEventListener('cancel',()=>closeAcknowledgement());dialog.innerHTML='<button type="button" class="ack-close" aria-label="Close acknowledgement" onclick="closeAcknowledgement()">×</button><h2>Acknowledgement receipt</h2><p>'+safeRecent(record.acknowledgement.number)+'</p><p>Submission status: '+safeRecent(record.status)+'. This receipt acknowledges the submitted proof.</p><div class="ack-actions"><button class="primary" onclick="viewAcknowledgement(\''+safeRecent(id)+'\')">View PDF</button><button class="secondary" onclick="downloadAcknowledgement(\''+safeRecent(id)+'\')">Download PDF</button></div><div id="acknowledgementPreview"></div>';document.body.appendChild(dialog);dialog.showModal();if(view)viewAcknowledgement(id);};
const enhancementRender=render;
render=()=>{
 if(stagingData){
  if(stagingListOwner!==stagingData.user.id){
   stagingListOwner=stagingData.user.id;straightGroupFilter='all';txSort='Newest';expandedLists={};recentShowAll=false;recentPaymentLimit=5;notificationExpanded=false;stagingMessageVisible=20;installmentCategoryFilter='all';stagingBalanceScope='all';dashboardDuesExpanded=false;
   try{const saved=JSON.parse(localStorage.getItem(stagingChatSizeKey())||'null');stagingChatSize=saved&&Number.isFinite(saved.width)&&Number.isFinite(saved.height)&&saved.width>0&&saved.height>0?saved:null;}catch{stagingChatSize=null;}
  }
  profilePhotoData=stagingData.preference?.use_profile_photo===false?'':stagingData.user.avatarUrl||'';
  notificationReadIds=new Set(stagingData.notifications.filter(n=>n.isRead).map(n=>n.id));
  recentPayments.forEach(p=>{const source=stagingData.payments.find(s=>s.id===p.id);if(source)p.acknowledgement=stagingAcknowledgement(source);});
 }
 enhancementRender();
 if(page==='profile'&&stagingData){const node=document.querySelector('.profile-overview-link b');if(node)node.textContent=stagingLoans().filter(stagingLoanActive).length+' active accounts';}
};
window.addEventListener('message',event=>{if(event.origin===location.origin&&event.source===parent&&event.data?.channel==='loanledger-v41224'&&event.data.type==='avatar-saved'){closeProfileAvatarPicker();profilePhotoMessage='Avatar preference saved.';toast('Avatar preference saved.');}});
render();

const balanceMotionPreference=matchMedia('(prefers-reduced-motion: reduce)');
const balanceArtworkCache=new Map();
const balanceArtworkNeedsFrames=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
function drawBalanceArtworkFrames(layer,image,entry){
 const canvas=document.createElement('canvas');
 canvas.className='balance-artwork-image';canvas.width=entry.width;canvas.height=entry.height;
 const ctx=canvas.getContext('2d');if(!ctx)return;
 // Feather the actual frame bounds while keeping the center fully opaque.
 const mask=document.createElement('canvas');mask.width=entry.width;mask.height=entry.height;
 const blend=mask.getContext('2d');if(!blend)return;
 const fade=(w,h)=>{
  const gradient=blend.createLinearGradient(0,0,w,h);
  for(const [offset,alpha] of [[0,0],[.07,.55],[.18,1],[.82,1],[.93,.55],[1,0]])gradient.addColorStop(offset,'rgba(0,0,0,'+alpha+')');
  blend.fillStyle=gradient;blend.fillRect(0,0,mask.width,mask.height);
 };
 fade(mask.width,0);blend.globalCompositeOperation='destination-in';fade(0,mask.height);
 layer.append(canvas);
 let index=0;
 function draw(){
  if(!canvas.isConnected||balanceMotionPreference.matches)return;
  ctx.clearRect(0,0,entry.width,entry.height);
  ctx.drawImage(image,0,index*entry.height,entry.width,entry.height,0,0,entry.width,entry.height);
  ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,0,0);ctx.globalCompositeOperation='source-over';
  const delay=entry.delays[index];
  index=(index+1)%entry.delays.length;
  setTimeout(draw,delay);
 }
 draw();
}
let balanceArtworkOwner=null;
const balanceArtworkStyle=document.createElement('style');
balanceArtworkStyle.textContent=`
#app .balance[data-balance-artwork]{position:relative;isolation:isolate;overflow:hidden}
#app .balance[data-balance-artwork].has-balance-artwork{
 background:linear-gradient(90deg,color-mix(in srgb,var(--balance-artwork-color) 25%,#101f36) 0%,color-mix(in srgb,var(--balance-artwork-color) 35%,#101f36) 37%,var(--balance-artwork-color) 58%)!important;
 color:#fff
}
#app .balance[data-balance-artwork].has-balance-artwork::before,
#app .balance[data-balance-artwork].has-balance-artwork::after{display:none}
.balance-artwork-layer{position:absolute!important;inset:0;pointer-events:none;z-index:0!important}
.balance-artwork-layer::after{content:"";position:absolute;inset:0 0 0 58%;background:linear-gradient(90deg,var(--balance-artwork-color),transparent 38%)}
.balance-artwork-image{position:absolute;right:0;top:50%;transform:translateY(-50%);width:auto;height:auto;max-width:42%;max-height:100%}
/* Keep the artwork uncropped and feather the fitted image bounds. */
#app .dashboard-payment-card.has-balance-artwork{
 background:linear-gradient(90deg,color-mix(in srgb,var(--balance-artwork-color) 25%,#101f36),color-mix(in srgb,var(--balance-artwork-color) 42%,#101f36) 36%,var(--balance-artwork-color) 53%)!important
}
.dashboard-payment-card .balance-artwork-layer{inset:7% 3% 18% 53%;container-type:size}
.dashboard-payment-card .balance-artwork-layer::after{display:none}
.dashboard-payment-card .balance-artwork-image{
 width:min(100%,calc(100cqh * var(--balance-artwork-ratio)));height:auto;
 max-width:100%;max-height:100%;object-fit:contain;object-position:center right;
 --balance-artwork-fade-x:linear-gradient(to right,transparent,rgba(0,0,0,.38) 10%,#000 30%,#000 86%,transparent);
 --balance-artwork-fade-y:linear-gradient(to bottom,transparent,#000 17%,#000 80%,transparent);
 -webkit-mask-image:var(--balance-artwork-fade-x),var(--balance-artwork-fade-y);
 -webkit-mask-composite:source-in;
 mask-image:var(--balance-artwork-fade-x),var(--balance-artwork-fade-y);
 mask-composite:intersect
}
@media(prefers-reduced-motion:reduce){.balance-artwork-layer{display:none}}
`;
document.head.append(balanceArtworkStyle);

function balanceArtworkEdgeColor(image,fallback,frameHeight=image.naturalHeight){
 try{
  const canvas=document.createElement('canvas');canvas.width=4;canvas.height=32;
  const context=canvas.getContext('2d',{willReadFrequently:true});
  context.drawImage(image,0,0,Math.max(1,Math.round(image.naturalWidth*.06)),frameHeight,0,0,4,32);
  const {data}=context.getImageData(0,0,4,32),channels=[[],[],[]];
  for(let i=0;i<data.length;i+=4){
   if(data[i+3]<224)continue;
   for(let c=0;c<3;c++)channels[c].push(data[i+c]);
  }
  if(channels[0].length<16)return fallback;
  // Median edge pixels discount bright details that touch the frame's border.
  return '#'+channels.map(values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)].toString(16).padStart(2,'0')).join('');
 }catch{return fallback;}
}

function updateBorrowerBalanceArtwork(){
 const owner=stagingData?.user?.id||null;
 if(owner!==balanceArtworkOwner){for(const cached of balanceArtworkCache.values())if(cached.url)URL.revokeObjectURL(cached.url);balanceArtworkCache.clear();balanceArtworkOwner=owner;}
 const card=['dashboard','balance'].includes(page)?document.querySelector('#app [data-balance-artwork]'):null,scope=card?.dataset.balanceArtwork;
 if(!owner||!scope||document.hidden)return;
 if(balanceMotionPreference.matches){
  card.querySelector('.balance-artwork-layer')?.remove();
  card.classList.remove('has-balance-artwork');
  card.style.removeProperty('--balance-artwork-color');
  return;
 }
 const paint=entry=>{
  if(!entry?.url||card.querySelector('.balance-artwork-layer'))return;
  const layer=document.createElement('span');layer.className='balance-artwork-layer';layer.setAttribute('aria-hidden','true');
  const image=document.createElement('img');image.alt='';image.className='balance-artwork-image';
  image.addEventListener('load',()=>{
   if(!card.isConnected||balanceMotionPreference.matches)return;
   layer.style.setProperty('--balance-artwork-ratio',String(image.naturalWidth/(entry.height||image.naturalHeight)));
   if(entry.delays)drawBalanceArtworkFrames(layer,image,entry);
   card.style.setProperty('--balance-artwork-color',balanceArtworkEdgeColor(image,entry.color,entry.height||image.naturalHeight));card.classList.add('has-balance-artwork');
  },{once:true});
  image.addEventListener('error',()=>layer.remove(),{once:true});
  image.src=entry.url;if(!entry.delays)layer.append(image);card.append(layer);
 };
 const cached=balanceArtworkCache.get(scope);
 if(cached?.expires>Date.now()){paint(cached);return;}
 if(cached?.pending)return;
 paint(cached);
 const pending={...cached,pending:true};
 balanceArtworkCache.set(scope,pending);
 mobileCall('balance-artwork',{scope,frames:balanceArtworkNeedsFrames,knownAssetId:cached?.url?cached.assetId:undefined},{timeoutMs:20000}).then(({artwork,assetId,unchanged})=>{
  if(owner!==balanceArtworkOwner||balanceArtworkCache.get(scope)!==pending)return;
  if(unchanged&&cached?.url&&assetId===cached.assetId){balanceArtworkCache.set(scope,{...cached,pending:false,expires:Date.now()+10*60*1000});updateBorrowerBalanceArtwork();return;}
  const frames=Array.isArray(artwork?.delays)&&artwork.delays.length>=2&&artwork.delays.length<=120&&
   artwork.delays.every(delay=>Number.isFinite(delay)&&delay>=30&&delay<=10000)&&
   [artwork.width,artwork.height].every(size=>Number.isInteger(size)&&size>=1&&size<=128);
  const mime=frames?'image/webp':'image/gif';
  const valid=artwork?.data?.startsWith('data:'+mime+';base64,')&&/^#[0-9a-f]{6}$/i.test(artwork.color);
  const url=valid?URL.createObjectURL(new Blob([Uint8Array.from(atob(artwork.data.split(',')[1]),character=>character.charCodeAt(0))],{type:mime})):null;
  if(pending.url){URL.revokeObjectURL(pending.url);const current=document.querySelector('#app [data-balance-artwork]');if(current?.dataset.balanceArtwork===scope){current.querySelector('.balance-artwork-layer')?.remove();current.classList.remove('has-balance-artwork');current.style.removeProperty('--balance-artwork-color');}}
  balanceArtworkCache.set(scope,{assetId,url,color:valid?artwork.color:null,...(valid&&frames?{width:artwork.width,height:artwork.height,delays:artwork.delays}:{}),expires:Date.now()+10*60*1000});
  updateBorrowerBalanceArtwork();
 }).catch(()=>{if(balanceArtworkCache.get(scope)===pending)balanceArtworkCache.set(scope,{...cached,pending:false,expires:Date.now()+60000});});
}
const renderBeforeBalanceArtwork=render;
render=()=>{renderBeforeBalanceArtwork();updateBorrowerBalanceArtwork();};
balanceMotionPreference.addEventListener('change',updateBorrowerBalanceArtwork);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateBorrowerBalanceArtwork();});

document.title='LoanLedger PH v4.12.26';
const borrowerFooterBeforeVersion=appFooter;
appFooter=()=>borrowerFooterBeforeVersion().replace('v4.12.24','v4.12.26');
const borrowerAboutBeforeVersion=aboutScreen;
aboutScreen=()=>borrowerAboutBeforeVersion().replace('v4.12.24','v4.12.26');
if(page==='login')render();

// PROFILE PAYOFF CORE — integer-cent, read-only simulations of posted installment balances.
function profilePayoffCents(value){const n=Number(value);return Number.isFinite(n)&&Number.isSafeInteger(Math.round(n*100))?Math.max(0,Math.round(n*100)):0;}
function profilePayoffDay(value){const s=String(value||'').slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s?s:'';}
function profilePayoffMonth(value){const day=profilePayoffDay(value);if(!day)return null;return Number(day.slice(0,4))*12+Number(day.slice(5,7))-1;}
function profilePayoffMonthKey(index){return String(Math.floor(index/12)).padStart(4,'0')+'-'+String(index%12+1).padStart(2,'0');}
function profilePayoffModel(data){
 const owner=data?.user?.id,own=row=>!!owner&&(!row.userId||row.userId===owner),loans=new Map(),excluded=['cancelled','canceled','refunded','archived','deleted'];
 for(const loan of data?.loans||[]){if(!own(loan)||String(loan.txnType).toLowerCase()==='straight'||excluded.includes(String(loan.status).toLowerCase()))continue;loans.set(String(loan.id),{id:String(loan.id),label:String(loan.label||'Installment plan'),principal:profilePayoffCents(loan.principal),txnDate:profilePayoffDay(loan.txnDate),rows:[]});}
 for(const row of data?.transactions||[]){
  if(!own(row)||String(row.type).toLowerCase()!=='installment')continue;
  const plan=loans.get(String(row.loanId)),status=String(row.status||'').toLowerCase();
  if(!plan||excluded.includes(status)||!['paid','unpaid','past_due','overdue','upcoming'].includes(status))continue;
  const original=profilePayoffCents(row.originalAmount??row.amount),recorded=profilePayoffCents(row.paidAmount);
  const paid=status==='paid'?(recorded>0?recorded:original):recorded;
  const remaining=status==='paid'?0:profilePayoffCents(row.remainingAmount??(row.originalAmount!=null?Math.max(0,Number(row.originalAmount)-Number(row.paidAmount||0)):row.amount));
  if(original<=0&&remaining<=0&&paid<=0)continue;
  plan.rows.push({id:String(row.id),loanId:plan.id,loanLabel:plan.label,label:String(row.description||('Installment '+(row.n||''))),number:row.n||null,due:profilePayoffDay(row.dueDate),paidDate:profilePayoffDay(row.datePaid),txnDate:profilePayoffDay(row.txnDate)||plan.txnDate,status,original,paid,remaining});
 }
 const plans=[...loans.values()].filter(p=>p.rows.length).map(p=>({...p,paid:p.rows.reduce((n,r)=>n+r.paid,0),remaining:p.rows.reduce((n,r)=>n+r.remaining,0),original:p.rows.reduce((n,r)=>n+r.original,0),closed:p.rows.every(r=>r.status==='paid')}));
 return {plans,active:plans.filter(p=>p.remaining>0),closed:plans.filter(p=>p.closed),straight:(data?.transactions||[]).filter(row=>own(row)&&String(row.type).toLowerCase()!=='installment').length};
}
function profilePayoffTotals(plans){const paid=plans.reduce((n,p)=>n+p.paid,0),remaining=plans.reduce((n,p)=>n+p.remaining,0),original=plans.reduce((n,p)=>n+p.original,0),principal=plans.reduce((n,p)=>n+p.principal,0),closed=plans.filter(p=>p.closed).length;return {paid,remaining,original,principal,closed,count:plans.length,percent:paid+remaining?Math.round(100*paid/(paid+remaining)):0};}
function profilePayoffRows(plans){return plans.flatMap(p=>p.rows).filter(r=>r.remaining>0).sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999')||a.id.localeCompare(b.id));}
function profilePayoffSchedule(rows,today){
 const start=profilePayoffMonth(today),months=new Map();let total=0,undated=0,end=0;
 for(const row of rows){total+=row.remaining;const due=profilePayoffMonth(row.due);if(due===null||start===null){undated+=row.remaining;continue;}const offset=Math.max(0,due-start);if(offset>1200){undated+=row.remaining;continue;}end=Math.max(end,offset);months.set(offset,(months.get(offset)||0)+row.remaining);}
 return {start,months,total,undated,end,average:total&&!undated?Math.ceil(total/(end+1)):null};
}
function profilePayoffProjection(schedule,lump=0,extra=0){
 const upfront=Math.min(schedule.total,Math.max(0,Math.round(lump))),monthly=Math.max(0,Math.round(extra));
 let balance=schedule.total-upfront;const points=[balance];if(!balance)return {points,finish:0,upfront,balance,monthly};
 if(schedule.undated)return {points,finish:null,upfront,balance,monthly};
 for(let i=0;i<=schedule.end;i++){balance=Math.max(0,balance-(schedule.months.get(i)||0)-monthly);points.push(balance);if(!balance)return {points,finish:i,upfront,balance,monthly};}
 return {points,finish:null,upfront,balance,monthly};
}
function profilePayoffTarget(total,months){
 const count=Math.max(1,Math.min(120,Math.round(Number(months)||1))),monthly=Math.ceil(total/count),points=[total];
 for(let i=1;i<=count;i++)points.push(Math.max(0,total-monthly*i));
 return {count,monthly,final:Math.max(0,total-monthly*(count-1)),points};
}
function profilePayoffPace(rows,today,range='six'){
 const start=profilePayoffMonth(today),count=range==='ytd'?start%12+1:6,first=start-count+1,periods=Array.from({length:count},(_,i)=>({key:profilePayoffMonthKey(first+i),paid:0,target:0,matured:0,onTime:0,unknown:0})),byMonth=new Map(periods.map(p=>[p.key,p]));
 for(const r of rows){
  const due=byMonth.get(r.due.slice(0,7)),paid=byMonth.get(r.paidDate.slice(0,7)),verified=r.status==='paid'&&r.paidDate&&r.paidDate<=today;
  if(verified&&paid)paid.paid+=r.paid;
  if(!due)continue;due.target+=r.original;
  if(!r.due||r.due>today||(r.due===today&&!verified))continue;
  if(r.status==='paid'&&!verified){due.unknown++;continue;}
  due.matured++;if(verified&&r.paidDate<=r.due)due.onTime++;
 }
 const sum=key=>periods.reduce((n,p)=>n+p[key],0),matured=sum('matured'),onTime=sum('onTime');let streak=0;
 for(const p of [...periods].reverse()){if(!p.matured&&!p.unknown)continue;if(p.unknown||p.onTime!==p.matured)break;streak++;}
 return {periods,total:sum('paid'),average:Math.round(sum('paid')/count),matured,onTime,unknown:sum('unknown'),percent:matured?Math.round(100*onTime/matured):null,streak,met:periods.filter(p=>p.target>0&&p.paid>=p.target).length,scheduled:periods.filter(p=>p.target>0).length,peak:Math.max(0,...periods.map(p=>p.paid))};
}
// PROFILE PAYOFF UI — no ledger mutations or requests from simulator.

let profilePayoffState={owner:null,view:'overview',includePaid:false,range:'six',plan:'all',mode:'extra',months:18,percent:25,extra:0,lump:0,limit:3,goal:null};
function profilePayoffSession(){
 const owner=stagingData?.user?.id||null;
 if(profilePayoffState.owner!==owner){
  if(profilePayoffState.owner&&profilePayoffState.message){chatDraft='';if(pendingChatAttachment?.payoffOwner===profilePayoffState.owner)pendingChatAttachment=null;}
  profilePayoffState={owner,view:'overview',includePaid:false,range:'six',plan:'all',mode:'extra',months:18,percent:25,extra:0,lump:0,limit:3,goal:null};
 }
 return profilePayoffState;
}
function profilePayoffMoney(cents){return new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP',minimumFractionDigits:2,maximumFractionDigits:2}).format(cents/100);}
function profilePayoffMonthLabel(index){if(index==null)return 'Unavailable';return new Intl.DateTimeFormat('en-PH',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(profilePayoffMonthKey(index)+'-01T00:00:00Z'));}
function profilePayoffDateLabel(day){return day?new Intl.DateTimeFormat('en-PH',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(day+'T00:00:00Z')):'Not recorded';}
function profilePayoffRing(percent,label){const p=Math.max(0,Math.min(100,Number(percent)||0));return '<div class="pp-ring" role="img" aria-label="'+htmlSafe(label+' '+(percent??'unavailable')+(percent==null?'':' percent'))+'" style="--pp-progress:'+p+'%"><span><b>'+(percent==null?'—':p+'%')+'</b><small>'+htmlSafe(label)+'</small></span></div>';}
function profilePayoffSection(title,body,extra=''){return '<section class="pp-card '+extra+'"><h3>'+htmlSafe(title)+'</h3>'+body+'</section>';}
function profilePayoffPair(label,value){return '<div class="pp-pair"><span>'+htmlSafe(label)+'</span><b>'+htmlSafe(value)+'</b></div>';}
function profilePayoffButton(label,action,active=false){return '<button type="button" class="pp-segment" aria-pressed="'+active+'" '+action+'>'+htmlSafe(label)+'</button>';}
function profilePayoffHeader(title,subtitle){return '<button class="screen-back" type="button" onclick="profilePayoffOpen(\'overview\')">‹ Loan Profile</button>'+head(title,subtitle);}
function profilePayoffHero(title,value,sub,tiles=[],badge='',ring=null){return '<section class="pp-hero">'+(badge?'<span class="pp-badge">'+htmlSafe(badge)+'</span>':'')+'<div class="pp-hero-main"><div><small>'+htmlSafe(title)+'</small><strong>'+htmlSafe(value)+'</strong><p>'+htmlSafe(sub)+'</p></div>'+(ring?profilePayoffRing(ring.percent,ring.label):'')+'</div>'+(tiles.length?'<div class="pp-tiles">'+tiles.map(([a,b])=>'<div><small>'+htmlSafe(a)+'</small><b>'+htmlSafe(b)+'</b></div>').join('')+'</div>':'')+'</section>';}
function profilePayoffGoalKey(plans){return JSON.stringify(plans.map(p=>[p.id,p.remaining]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))));}
function profilePayoffOverview(model){
 const state=profilePayoffSession(),plans=state.includePaid?model.plans:model.plans.filter(p=>!p.closed),t=profilePayoffTotals(plans),all=profilePayoffTotals(model.plans),active=plans.filter(p=>p.remaining>0).length,closed=t.count?Math.round(t.closed/t.count*100):0,other=t.count-active-t.closed;
 const goal=state.goal,goalPlans=goal&&(goal.plan==='all'?model.active:model.active.filter(p=>p.id===goal.plan));
 const goalHTML=goal?'<div class="pp-goal"><b>Session payoff goal</b><small>'+htmlSafe(goal.key===profilePayoffGoalKey(goalPlans)?goal.summary:'Balances may have changed. Recalculate your goal.')+'</small>'+(goal.document?'<button type="button" class="pp-link pp-goal-download" onclick="profilePayoffDownloadSavedGoal()">Download saved PDF</button> ':'')+'<button type="button" class="pp-link" onclick="profilePayoffClearGoal()">Clear goal</button></div>':'';
 const progress='<section class="pp-card pp-overview" id="loan-profile-progress"><div class="pp-heading"><div><h3>Loan Progress</h3><small>Overall installment repayment standing</small></div><div class="pp-segments" role="group" aria-label="Loan progress view">'+profilePayoffButton('Progress','onclick="profilePayoffOpen(\'overview\')"',true)+profilePayoffButton('Pace','onclick="profilePayoffOpen(\'pace\')"')+'</div></div>'+
 '<label class="pp-switch-row"><span><b>Include fully paid loans</b><small>'+plans.length+' plans · '+plans.filter(p=>p.remaining>0).length+' active · '+t.closed+' paid</small></span><input type="checkbox" role="switch" aria-label="Include fully paid loans" '+(state.includePaid?'checked':'')+' onchange="profilePayoffToggle(this.checked)"></label>'+
 '<div class="pp-progress-grid">'+profilePayoffRing(t.paid+t.remaining?t.percent:null,'Paid off')+'<dl><div><dt><i class="pp-dot paid"></i> Paid to date</dt><dd>'+htmlSafe(profilePayoffMoney(t.paid))+'</dd></div><div><dt><i class="pp-dot remaining"></i> Remaining balance</dt><dd>'+htmlSafe(profilePayoffMoney(t.remaining))+'</dd></div></dl></div>'+
 '<div class="pp-completion"><div><b>Plan completion</b><span>'+t.closed+' of '+t.count+' plans closed</span></div><div class="pp-meter" role="progressbar" aria-label="Plans closed" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+closed+'"><i style="width:'+closed+'%"></i></div><div><small>'+t.closed+' fully paid ('+closed+'%)</small><small>'+active+' in progress'+(other>0?' · '+other+' no balance':'')+'</small></div></div>'+
 '<small class="pp-note">Posted installment amounts only; excludes cancelled/refunded items and straight transactions.</small>'+goalHTML+
 '<div class="pp-cta-row"><span>Want to pay off faster?</span><button type="button" class="pp-link" '+(!model.active.length?'disabled':'')+' onclick="profilePayoffOpen(\'simulate\')">Simulate payoff ›</button></div></section>';
 const hero='<section class="loan-profile-hero pp-profile-hero"><div class="loan-profile-top"><span class="loan-profile-icon">₱</span><span class="loan-active-chip">'+all.count+' installment plans</span></div><small>TOTAL ORIGINAL INSTALLMENT AMOUNT</small><h2>'+htmlSafe(profilePayoffMoney(all.original))+'</h2><p>'+model.active.length+' active · '+all.closed+' fully paid · '+model.straight+' straight transactions</p><span class="pp-principal">Original principal: '+htmlSafe(profilePayoffMoney(all.principal))+'</span></section>';
 return {hero,progress};
}
function profilePayoffToggle(checked){
 const state=profilePayoffSession();state.includePaid=!!checked;
 const section=document.getElementById('loan-profile-progress');if(!section||page!=='loanProfile'){render();return;}
 const temp=document.createElement('div');temp.innerHTML=profilePayoffOverview(profilePayoffModel(stagingData)).progress;
 const replaceText=(selector)=>{const old=section.querySelector(selector),next=temp.querySelector(selector);if(old&&next)old.textContent=next.textContent;};
 replaceText('.pp-switch-row small');
 // Preserve the original switch input and progress meter, so their CSS transitions do not restart.
 section.querySelector('.pp-progress-grid').replaceWith(temp.querySelector('.pp-progress-grid'));
 replaceText('.pp-completion>div:first-child span');replaceText('.pp-completion>div:last-child small:first-child');replaceText('.pp-completion>div:last-child small:last-child');
 const meter=section.querySelector('.pp-meter'),nextMeter=temp.querySelector('.pp-meter');
 meter.setAttribute('aria-valuenow',nextMeter.getAttribute('aria-valuenow'));meter.querySelector('i').style.width=nextMeter.querySelector('i').style.width;
}
function profilePayoffOpen(view){if(page!=='loanProfile'||!['overview','pace','simulate'].includes(view))return;const state=profilePayoffSession();state.view=view;state.limit=3;render();const root=document.querySelector('#app');if(root)root.scrollTop=0;scrollTo({top:0,behavior:'instant'});}
function profilePayoffClearGoal(){profilePayoffSession().goal=null;render();}
function profilePayoffPaceHTML(model){
 const state=profilePayoffSession(),rows=model.plans.flatMap(p=>p.rows),data=profilePayoffPace(rows,localToday(),state.range),period=data.periods;
 const ceiling=Math.max(1,...period.map(p=>Math.max(p.paid,p.target))),label=p=>new Intl.DateTimeFormat('en-PH',{month:'short',timeZone:'UTC'}).format(new Date(p.key+'-01T00:00:00Z'));
 const range='<div class="pp-segments" role="group" aria-label="Repayment period">'+profilePayoffButton('6M','onclick="profilePayoffRange(\'six\')"',state.range==='six')+profilePayoffButton('YTD','onclick="profilePayoffRange(\'ytd\')"',state.range==='ytd')+'</div>';
 const bars='<ul class="pp-velocity" style="--pp-columns:'+period.length+'">'+period.map(p=>'<li><div class="pp-bar-track" title="'+htmlSafe(label(p)+': '+profilePayoffMoney(p.paid)+' verified; '+profilePayoffMoney(p.target)+' scheduled')+'"><i style="height:'+100*p.paid/ceiling+'%"></i>'+(p.target?'<b style="bottom:'+100*p.target/ceiling+'%"></b>':'')+'</div><span>'+htmlSafe(label(p))+'</span><span class="pp-sr">'+htmlSafe(label(p)+': '+profilePayoffMoney(p.paid)+' verified; '+profilePayoffMoney(p.target)+' scheduled')+'</span></li>').join('')+'</ul>';
 const streak='<ul class="pp-streak">'+period.slice(-6).map(p=>{const met=p.matured>0&&p.onTime===p.matured&&!p.unknown;return '<li><i class="'+(met?'met':'')+'" aria-label="'+(met?'On time':p.unknown?'Date missing':p.matured?'Late or unpaid':'No dues')+'">'+(met?'✓':p.unknown?'?':p.matured?'!':'—')+'</i><small>'+htmlSafe(label(p))+'</small></li>';}).join('')+'</ul>';
 return '<div class="pp-screen">'+profilePayoffHeader('Repayment Pace','Monthly payment velocity and on-time streak')+
 profilePayoffHero('VERIFIED REPAYMENT PACE',data.percent==null?'No rate yet':data.percent+'% On-Time',data.streak+' consecutive scheduled months on time · '+data.onTime+' of '+data.matured+' dated dues on time',[['Avg monthly verified',profilePayoffMoney(data.average)],['Total verified ('+(state.range==='six'?'6M':'YTD')+')',profilePayoffMoney(data.total)]],data.matured&&data.percent===100?'On Track':data.matured?'Recorded payment history':'No matured dated dues',{percent:data.percent,label:'On time'})+
 '<section class="pp-card"><div class="pp-heading"><h3>Monthly Velocity</h3>'+range+'</div><small>Fully paid installments by recorded payment date · dashed marks are scheduled amounts</small>'+bars+'<div class="pp-cta-row"><span>Peak: '+htmlSafe(profilePayoffMoney(data.peak))+'</span><b>'+data.met+' of '+data.scheduled+' months met target</b></div></section>'+
 profilePayoffSection('Payment Streak',streak+'<div class="pp-completion">'+profilePayoffPair('Plans completed',model.closed.length+' of '+model.plans.length)+profilePayoffPair('Verified due dates',data.onTime+' on time · '+(data.matured-data.onTime)+' late/unpaid')+'</div><small class="pp-note">Missing payment dates ('+data.unknown+' in this period) are excluded from the on-time rate. Partial applications are not counted as fully verified installments.</small>')+
 '<button class="primary pp-primary" type="button" onclick="profilePayoffOpen(\'simulate\')" '+(!model.active.length?'disabled':'')+'>Simulate Faster Payoff →</button></div>';
}
function profilePayoffRange(range){if(!['six','ytd'].includes(range))return;profilePayoffSession().range=range;render();}
function profilePayoffSelection(model,state){
 const plan=state.plan==='all'?null:model.active.find(p=>p.id===state.plan);if(!plan)state.plan='all';
 return plan?[plan]:model.active;
}
function profilePayoffScenario(model,state,today){
 const plans=profilePayoffSelection(model,state),rows=profilePayoffRows(plans),schedule=profilePayoffSchedule(rows,today),base=profilePayoffProjection(schedule),total=schedule.total;
 const name=state.plan==='all'?'All active installment plans':plans[0]?.label||'Selected plan';
 let upfront=0,extra=0,target=null,projection=null,monthly=null,finish=null;
 if(state.mode==='target'){target=profilePayoffTarget(total,state.months);monthly=target.monthly;finish=target.count;projection={points:target.points,finish:finish};}
 else if(state.mode==='full'){upfront=total;finish=0;projection=profilePayoffProjection(schedule,upfront,0);}
 else{upfront=state.mode==='percent'?Math.round(total*state.percent/100):Math.min(total,profilePayoffCents(state.lump));extra=state.mode==='extra'?profilePayoffCents(state.extra):0;projection=profilePayoffProjection(schedule,upfront,extra);finish=projection.finish;monthly=schedule.average==null?null:Math.min(total,Math.max(0,schedule.average+extra));}
 return {plans,rows,schedule,base,total,name,upfront,extra,target,projection,monthly,finish};
}
function profilePayoffChart(s){
 const base=s.base,sim=s.projection;if(base.finish===null||sim.finish===null)return '<p class="pp-note">Balance trajectory is unavailable because one or more scheduled due dates are missing. A fixed target or settlement estimate is still available.</p>';
 const length=Math.max(base.points.length,sim.points.length,2),max=Math.max(1,s.total),x=i=>14+272*i/(length-1),y=v=>10+94*(1-v/max);
 const path=points=>Array.from({length},(_,i)=>x(i).toFixed(1)+','+y(points[Math.min(i,points.length-1)]||0).toFixed(1)).join(' ');
 const b=path(base.points),p=path(sim.points),end=profilePayoffMonthLabel(s.schedule.start+base.finish),projected=profilePayoffMonthLabel(s.schedule.start+sim.finish);
 return '<div class="pp-chart-legend"><span>··· Current schedule</span><span>━ Simulated pace</span></div><svg class="pp-trajectory" viewBox="0 0 300 122" role="img" aria-label="'+htmlSafe('Remaining balance falls from '+profilePayoffMoney(s.total)+' to zero. Current payoff '+end+'; simulated payoff '+projected)+'"><defs><linearGradient id="pp-chart-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a9986" stop-opacity=".19"/><stop offset="1" stop-color="#0a9986" stop-opacity="0"/></linearGradient></defs><path d="M14 104H286" stroke="#94a3b8" stroke-opacity=".55"/><polygon points="'+p+' 286,104 14,104" fill="url(#pp-chart-fill)"/><polyline points="'+b+'" fill="none" stroke="#215bb5" stroke-width="2" stroke-dasharray="6 4"/><polyline points="'+p+'" fill="none" stroke="#07897a" stroke-width="2.6"/><circle cx="'+x(Math.min(length-1,sim.points.length-1))+'" cy="104" r="4" fill="#07897a"/><circle cx="'+x(Math.min(length-1,base.points.length-1))+'" cy="104" r="3.6" fill="#215bb5"/></svg><div class="pp-chart-axis"><span>'+htmlSafe(profilePayoffMonthLabel(s.schedule.start))+'</span><span>'+htmlSafe(end)+'</span></div>';
}
function profilePayoffControls(s,state){
 const maxMonths=120,monthKey=profilePayoffMonthKey(s.schedule.start+state.months);
 if(state.mode==='target')return '<section class="pp-card"><label class="pp-control-label" for="pp-months">Finish Within <output id="pp-months-label">'+state.months+' months</output></label><input id="pp-months" class="pp-slider" type="range" min="1" max="'+maxMonths+'" value="'+state.months+'" data-pp-key="months" oninput="profilePayoffInput(this)"><div class="pp-presets">'+[6,12,18,24].map(n=>'<button type="button" class="pp-preset" onclick="profilePayoffPreset(\'months\','+n+')">'+n+' mos</button>').join('')+'</div><label class="pp-control-label" for="pp-date">Target month<input type="month" id="pp-date" min="'+profilePayoffMonthKey(s.schedule.start+1)+'" max="'+profilePayoffMonthKey(s.schedule.start+maxMonths)+'" value="'+monthKey+'" onchange="profilePayoffTargetDate(this)"></label></section>';
 if(state.mode==='percent')return '<section class="pp-card"><label class="pp-control-label" for="pp-percent">Pay this portion of remaining balance today <output id="pp-percent-label">'+state.percent+'%</output></label><input id="pp-percent" type="range" class="pp-slider" min="1" max="100" value="'+state.percent+'" data-pp-key="percent" oninput="profilePayoffInput(this)"><div class="pp-presets">'+[10,25,50,75,100].map(n=>'<button type="button" class="pp-preset" onclick="profilePayoffPreset(\'percent\','+n+')">'+n+'%</button>').join('')+'</div></section>';
 if(state.mode==='full')return '';
 const maxExtra=Math.max(10000,Math.ceil(s.total/100/1000)*1000),maxLump=Math.max(1,s.total/100);
 const control=(key,title,max,steps)=>'<div class="pp-extra-control"><label class="pp-control-label" for="pp-'+key+'">'+title+'<span class="pp-number"><span>₱</span><input id="pp-'+key+'-number" type="number" min="0" max="'+max+'" step=".01" value="'+state[key]+'" data-pp-key="'+key+'" onchange="profilePayoffInput(this)" aria-label="'+title+' amount"></span></label><input id="pp-'+key+'" class="pp-slider" type="range" min="0" max="'+max+'" step="1" value="'+Math.min(max,state[key])+'" data-pp-key="'+key+'" oninput="profilePayoffInput(this)"><div class="pp-presets">'+steps.map(n=>'<button type="button" class="pp-preset" onclick="profilePayoffPreset(\''+key+'\','+n+')">₱'+n.toLocaleString('en-PH')+'</button>').join('')+'</div></div>';
 return '<section class="pp-card">'+control('extra','Extra Monthly Payment',maxExtra,[2000,5000,10000])+control('lump','One-Time Lump Sum',maxLump,[0,25000,50000,100000])+'</section>';
}
function profilePayoffCovered(s,state){
 const rows=s.rows.slice(0,state.limit);
 return profilePayoffSection('Covered Transactions','<div class="pp-heading pp-covered-heading"><small>'+s.rows.length+' outstanding installments in selected plans</small>'+(s.rows.length>state.limit?'<button type="button" class="pp-link" onclick="profilePayoffMore()">View more ›</button>':'')+'</div>'+rows.map(r=>'<article class="pp-covered"><div><b>'+htmlSafe(r.label)+'</b><small>'+htmlSafe(r.loanLabel)+'</small><small>Txn Date: '+htmlSafe(profilePayoffDateLabel(r.txnDate))+'</small><small>Due Date: '+htmlSafe(profilePayoffDateLabel(r.due))+'</small></div><strong>'+htmlSafe(profilePayoffMoney(r.remaining))+'</strong></article>').join('')+'<small class="pp-note">Original outstanding rows are shown; the simulation does not change their due dates or amounts.</small>');
}
function profilePayoffResult(s,state){
 const M=profilePayoffMoney,date=s.finish==null?'Unavailable':s.finish===0?(s.upfront===s.total?'Today':'Current month'):profilePayoffMonthLabel(s.schedule.start+s.finish);
 const baseDate=s.base.finish==null?'Unavailable':profilePayoffMonthLabel(s.schedule.start+s.base.finish),saving=s.finish==null||s.base.finish==null?null:s.base.finish-s.finish;
 let hero,breakdown,chart='',button='Save simulation goal';
 if(state.mode==='target'){
  hero=profilePayoffHero('REQUIRED MONTHLY PAYMENT',M(s.monthly),'Estimated '+s.target.count+' equal monthly payments, starting next month',[['Extra vs avg schedule',s.schedule.average==null?'Unavailable':M(Math.max(0,s.monthly-s.schedule.average))],['New payoff date',date]],'Target date estimate');
  breakdown=profilePayoffPair('Remaining installment balance',M(s.total))+profilePayoffPair('Estimated monthly payment',M(s.monthly))+profilePayoffPair('Final payment (rounded)',M(s.target.final))+profilePayoffPair('Total you pay',M(s.total));
 }else if(state.mode==='full'){
  hero=profilePayoffHero('ESTIMATED FULL SETTLEMENT',M(s.total),s.name,[['Outstanding installments',String(s.rows.length)],['As of',profilePayoffDateLabel(localToday())]],'Not a lender-issued quote');
  breakdown=profilePayoffPair('Remaining installment balance',M(s.total))+profilePayoffPair('Early settlement fee / waiver','Not confirmed')+profilePayoffPair('Estimated total (before adjustments)',M(s.total));button='Review settlement with lender';
 }else if(state.mode==='percent'){
  hero=profilePayoffHero('UPFRONT PAYMENT ESTIMATE',M(s.upfront),state.percent+'% of the selected remaining balance',[['Remaining after upfront',M(s.total-s.upfront)],['Projected payoff',date]],'Percentage payoff');
  breakdown=profilePayoffPair('Remaining installment balance',M(s.total))+profilePayoffPair('Upfront payment',M(s.upfront))+profilePayoffPair('Remaining after upfront',M(s.total-s.upfront))+profilePayoffPair('Total you pay',M(s.total));
  chart=profilePayoffSection('Balance Trajectory',profilePayoffChart(s));
 }else{
  hero=profilePayoffHero('PROJECTED PAYOFF DATE',date,s.name,[['Remaining installment balance',M(s.total)],['Original scheduled payoff',baseDate]],saving===null?'Estimate only':saving>0?saving+' mo'+(saving===1?'':'s')+' earlier':'Current schedule',saving!=null&&s.base.finish>0?{percent:Math.max(0,Math.round(100*saving/s.base.finish)),label:'Earlier'}:null);
  breakdown=profilePayoffPair('Remaining installment balance',M(s.total))+profilePayoffPair('Lump sum today',M(s.upfront))+profilePayoffPair('Extra monthly payment',M(s.extra))+profilePayoffPair('Average scheduled + extra',s.monthly==null?'Unavailable':M(s.monthly));
  chart=profilePayoffSection('Balance Trajectory','<small>Starting from '+htmlSafe(M(s.total))+' remaining</small>'+profilePayoffChart(s));
 }
 return hero+chart+profilePayoffControls(s,state)+profilePayoffSection(state.mode==='full'?'Settlement Breakdown':'Payoff Breakdown',breakdown)+profilePayoffCovered(s,state)+
 '<p class="pp-disclaimer">Simulation only. Assumes the recorded installment balance is unchanged and payments are applied to it. Future fees, financing changes, account credits, settlement discounts and straight transactions are not included. Current dues remain payable on their original dates; confirm any revised schedule or settlement with the lender.</p>'+
 '<button class="primary pp-primary" type="button" onclick="'+(state.mode==='full'?'profilePayoffNotify()':'profilePayoffSaveGoal()')+'">'+htmlSafe(button)+' →</button>'+
 '<button class="secondary pp-download-report" type="button" onclick="profilePayoffDownloadCurrent()">Download payoff PDF</button><section class="pp-card pp-notify"><div><span aria-hidden="true">✉</span><div><h3>Notify Lender</h3><small>Prepare an editable message with the detailed payoff PDF attached. Nothing is sent until you select Send.</small></div></div><button class="secondary" type="button" onclick="profilePayoffNotify()">Review message to lender</button></section>';
}
function profilePayoffSimulator(model){
 const state=profilePayoffSession(),s=profilePayoffScenario(model,state,localToday());
 const modes=[['extra','Extra Payments'],['target','Target Date'],['percent','By %'],['full','Full Settle']];
 const select='<label class="pp-plan-picker">Select loan plan<select id="pp-plan-select" onchange="profilePayoffChoosePlan(this.value)"><option value="all" '+(state.plan==='all'?'selected':'')+'>All Active ('+model.active.length+')</option>'+model.active.map(p=>'<option value="'+htmlSafe(p.id)+'" '+(state.plan===p.id?'selected':'')+'>'+htmlSafe(p.label+' · '+profilePayoffMoney(p.remaining))+'</option>').join('')+'</select></label>';
 return '<div class="pp-screen">'+profilePayoffHeader(state.mode==='extra'?'Payoff Simulator':'Early Payoff Calculator','Explore estimated repayment options without changing your ledger')+(model.active.length?'<div class="pp-mode-tabs" role="group" aria-label="Payoff method">'+modes.map(([value,label])=>profilePayoffButton(label,'onclick="profilePayoffMode(\''+value+'\')"',state.mode===value)).join('')+'</div>'+select+'<div id="pp-results">'+profilePayoffResult(s,state)+'</div>':'<section class="pp-card"><h3>No active installment balances</h3><p>Your eligible installment plans have no outstanding positive balance to simulate.</p></section>')+'</div>';
}
function profilePayoffMode(mode){if(!['extra','target','percent','full'].includes(mode))return;const state=profilePayoffSession();state.mode=mode;state.limit=3;render();}
function profilePayoffChoosePlan(id){const model=profilePayoffModel(stagingData),state=profilePayoffSession();state.plan=model.active.some(p=>p.id===id)?id:'all';state.lump=0;state.limit=3;render();}
function profilePayoffInput(input){
 const state=profilePayoffSession(),key=input.dataset.ppKey;if(!['months','percent','extra','lump'].includes(key))return;
 const value=Number(input.value);if(!Number.isFinite(value))return;
 const s=profilePayoffScenario(profilePayoffModel(stagingData),state,localToday());
 const max=key==='months'?120:key==='percent'?100:key==='lump'?s.total/100:Math.max(10000,Math.ceil(s.total/100/1000)*1000);
 const min=['months','percent'].includes(key)?1:0;
 state[key]=Math.min(max,Math.max(min,key==='months'||key==='percent'?Math.round(value):Math.round(value*100)/100));
 profilePayoffUpdateResults(input);
}
function profilePayoffPreset(key,value){const state=profilePayoffSession();if(!['months','percent','extra','lump'].includes(key))return;const result=profilePayoffScenario(profilePayoffModel(stagingData),state,localToday());state[key]=Math.max(key==='months'||key==='percent'?1:0,Math.min(key==='months'?120:key==='percent'?100:key==='lump'?result.total/100:Math.max(10000,Math.ceil(result.total/100/1000)*1000),value));profilePayoffUpdateResults();}
function profilePayoffTargetDate(input){const start=profilePayoffMonth(localToday()),target=profilePayoffMonth(input.value+'-01');if(target!==null&&target>start&&target<=start+120){profilePayoffSession().months=target-start;profilePayoffUpdateResults();}}
function profilePayoffUpdateResults(focused){
 const state=profilePayoffSession(),root=document.getElementById('pp-results');if(!root||page!=='loanProfile')return;
 const s=profilePayoffScenario(profilePayoffModel(stagingData),state,localToday());
 // Preserve the controls being dragged/edited; replace only result cards and sync their values.
 const temp=document.createElement('div');temp.innerHTML=profilePayoffResult(s,state);
 const oldControls=root.querySelector('.pp-slider')?.closest('.pp-card'),newControls=temp.querySelector('.pp-slider')?.closest('.pp-card');
 if(oldControls&&newControls){
  for(const old of oldControls.querySelectorAll('input,output')){const next=newControls.querySelector('#'+old.id);if(!next)continue;if(old.tagName==='OUTPUT')old.textContent=next.textContent;else if(old!==focused||old.type==='number')old.value=next.value;}
  const before=[],after=[];let seen=false;
  for(const child of [...temp.childNodes]){if(child===newControls){seen=true;continue;}(seen?after:before).push(child);}
  while(root.firstChild&&root.firstChild!==oldControls)root.firstChild.remove();
  while(oldControls.nextSibling)oldControls.nextSibling.remove();
  oldControls.before(...before);oldControls.after(...after);
 }else root.replaceChildren(...temp.childNodes);
}
function profilePayoffMore(){profilePayoffSession().limit+=10;profilePayoffUpdateResults();}
function profilePayoffSummary(s,state){const M=profilePayoffMoney,finish=s.finish==null?'unavailable':s.finish===0?'current month':profilePayoffMonthLabel(s.schedule.start+s.finish);if(state.mode==='full')return 'Estimated full settlement: '+M(s.total)+' before lender-confirmed adjustments.';if(state.mode==='target')return 'Target: '+M(s.monthly)+' per month for '+s.target.count+' months; estimated payoff '+finish+'.';if(state.mode==='percent')return state.percent+'% upfront ('+M(s.upfront)+'); remaining '+M(s.total-s.upfront)+', estimated payoff '+finish+'.';return 'Extra '+M(s.extra)+' per month plus '+M(s.upfront)+' upfront; estimated payoff '+finish+'.';}

// PAYOFF REPORT — one deterministic document per exact scenario, generated entirely in the borrower browser.
function profilePayoffReportData(s,state,today,borrower,account){
 const mode=({extra:'Extra payments',target:'Target date',percent:'Percentage upfront',full:'Full settlement'})[state.mode];
 const M=cents=>'PHP '+(cents/100).toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2});
 const date=s.finish==null?'Unavailable':s.finish===0?(s.upfront===s.total?'Today / '+today:'Current month'):profilePayoffMonthLabel(s.schedule.start+s.finish);
 const base=s.base.finish==null?'Unavailable':profilePayoffMonthLabel(s.schedule.start+s.base.finish);
 const fields=[['Simulation method',mode],['Selected loan scope',s.name],['Remaining installment balance',M(s.total)],['Current scheduled payoff',base],['Estimated payoff',date]];
 if(state.mode==='target')fields.push(['Target timeframe',s.target.count+' months'],['Required monthly payment',M(s.monthly)],['Final payment (rounded)',M(s.target.final)],['Extra vs average schedule',s.schedule.average==null?'Unavailable':M(Math.max(0,s.monthly-s.schedule.average))]);
 if(state.mode==='percent')fields.push(['Upfront percentage',state.percent+'%'],['Upfront estimated payment',M(s.upfront)],['Balance after upfront payment',M(s.total-s.upfront)]);
 if(state.mode==='extra')fields.push(['One-time lump sum',M(s.upfront)],['Extra monthly payment',M(s.extra)],['Average scheduled + extra',s.monthly==null?'Unavailable':M(s.monthly)]);
 if(state.mode==='full')fields.push(['Estimated settlement due',M(s.total)],['Settlement fees / waivers','Not confirmed']);
 fields.push(['Total estimated payment before adjustments',M(s.total)],['Outstanding installments',String(s.rows.length)]);
 const schedule=[];
 if(s.upfront>0)schedule.push({period:'Today / '+today,payment:s.upfront,balance:s.total-s.upfront});
 const points=s.projection.points||[];
 if(s.finish!==null)for(let i=1;i<points.length;i++){
  const payment=points[i-1]-points[i];if(payment<=0)continue;
  schedule.push({period:profilePayoffMonthLabel(s.schedule.start+i-(state.mode==='target'?0:1)),payment,balance:points[i]});
 }
 return {mode:state.mode,title:state.mode==='full'?'Full Settlement Estimate':'Payoff Simulation Report',today,borrower:String(borrower||'Borrower'),account:String(account||''),owner:state.owner,fields,total:s.total,plans:s.plans.map(p=>({id:p.id,label:p.label,txnDate:p.txnDate,original:p.original,paid:p.paid,remaining:p.remaining})),rows:s.rows.map(r=>({id:r.id,loanId:r.loanId,label:r.label,loanLabel:r.loanLabel,txnDate:r.txnDate,due:r.due,original:r.original,paid:r.paid,remaining:r.remaining})),schedule,scheduleKnown:s.finish!==null,assumptions:'Simulation only. This is not a lender-issued quote, an invoice, an approval, a payment receipt, or authorization to change the ledger. The estimate uses the recorded installment balances and assumes no new charges or financing changes. Account credits, straight transactions, future fees and settlement discounts are excluded. Current dues remain payable on their original dates. Confirm actual settlement amounts and any revised schedule with your lender.'};
}
function profilePayoffPdfSource(report){
 const M=cents=>'PHP '+(cents/100).toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2});
 const navy='0.055 0.18 0.29',blue='0.10 0.30 0.55',teal='0.035 0.45 0.39',muted='0.28 0.34 0.41',pages=[];
 let content='',y=0;
 // Conservative proportional-font wrapping, including long IDs without spaces.
 const width=(str,size)=>[...String(str)].reduce((n,ch)=>n+('MW@%#'.includes(ch)?.92:'ilI.,:;! |'.includes(ch)?.28:.60)*size,0);
 function wrap(value,max,size=9){const lines=[];let line='';for(const word of String(value??'').replace(/\s+/g,' ').trim().split(' ')){if(!word)continue;const candidate=line?line+' '+word:word;if(width(candidate,size)<=max){line=candidate;continue;}if(line){lines.push(line);line='';}for(const ch of word){if(line&&width(line+ch,size)>max){lines.push(line);line='';}line+=ch;}}if(line)lines.push(line);return lines.length?lines:['-'];}
 const text=(x,at,size,value,bold=false,color=navy)=>{content+=pdfText(x,at,size,value,bold,color);};
 const rule=at=>{content+='0.84 0.89 0.92 RG 36 '+at+' m 559 '+at+' l S\n';};
 const rect=(x,at,w,h,fill)=>{content+=fill+' rg '+x+' '+at+' '+w+' '+h+' re f\n';};
 function finish(){text(36,33,8,'LoanLedger PH | Simulation only | Page '+(pages.length+1),false,muted);rect(0,0,595,9,teal);pages.push(content);}
 function start(){content='';rect(0,792,595,50,navy);rect(0,789,595,3,teal);text(36,811,18,'LOANLEDGER PH',true,'1 1 1');text(36,768,17,report.title,true,navy);text(36,751,9,'As of '+report.today+' | Not a lender-issued quote',false,muted);rule(740);y=722;}
 function space(height){if(y-height<60){finish();start();}}
 function heading(title){space(35);text(36,y,11,title,true,teal);rule(y-7);y-=23;}
 function para(value){for(const line of wrap(value,523,9)){space(14);text(36,y,9,line,false,muted);y-=13;}y-=8;}
 function pair(label,value){const ll=wrap(label,218,9),vv=wrap(value,290,9),h=Math.max(ll.length,vv.length)*13+10;space(h);ll.forEach((line,i)=>text(42,y-i*13,9,line,false,muted));vv.forEach((line,i)=>text(268,y-i*13,9,line,true));y-=h;rule(y+5);}
 function tableHeader(title,headers){space(45);heading(title);rect(36,y-7,523,20,navy);headers.forEach(([label,x])=>text(x,y,8,label,true,'1 1 1'));y-=25;}
 function tableRow(cells,header,title,continued){
  const wrapped=cells.map(([value,x,w,size,bold])=>({lines:wrap(value,w,size),x,size,bold}));
  const height=Math.max(...wrapped.map(c=>c.lines.length))*12+11;
  if(y-height<65){finish();start();tableHeader(continued||title,header);}
  for(const cell of wrapped)cell.lines.forEach((line,i)=>text(cell.x,y-i*12,cell.size,line,cell.bold));
  y-=height;rule(y+5);
 }
 start();
 heading('BORROWER AND SCENARIO');pair('Borrower',report.borrower);if(report.account)pair('Borrower account',report.account);
 for(const [label,value] of report.fields)pair(label,value);
 heading('IMPORTANT ASSUMPTIONS');para(report.assumptions);
 let headers=[['LOAN PLAN / RECORD ID',42],['ORIGINAL',270],['PAID TO DATE',374],['REMAINING',473]];
 tableHeader('SELECTED LOAN PLANS',headers);
 for(const p of report.plans)tableRow([[p.label+' / '+p.id,42,220,9,true],[M(p.original),270,94,8,false],[M(p.paid),374,90,8,false],[M(p.remaining),473,80,8,true]],headers,'SELECTED LOAN PLANS','SELECTED LOAN PLANS (CONTINUED)');
 headers=[['TRANSACTION / LOAN ID',42],['TXN / DUE DATE',268],['APPLIED',380],['OUTSTANDING',473]];
 tableHeader('COVERED TRANSACTIONS - ORIGINAL LEDGER DUES',headers);
 for(const r of report.rows)tableRow([[r.label+' / '+r.id+' / '+r.loanId,42,218,8,true],[(r.txnDate||'Not recorded')+' / '+(r.due||'Not recorded'),268,104,8,false],[M(r.paid),380,85,8,false],[M(r.remaining),473,80,8,true]],headers,'COVERED TRANSACTIONS','COVERED TRANSACTIONS (CONTINUED)');
 space(34);pair('Total selected outstanding balance',M(report.total));
 headers=[['ESTIMATED PAYMENT PERIOD',42],['PAYMENT',320],['BALANCE AFTER PAYMENT',450]];
 tableHeader('SIMULATED PAYMENT SCHEDULE',headers);
 if(!report.schedule.length)para('No dated payment schedule can be produced from the available information.');
 for(const p of report.schedule)tableRow([[p.period,42,260,9,false],[M(p.payment),320,120,9,true],[M(p.balance),450,104,8,true]],headers,'SIMULATED PAYMENT SCHEDULE','SIMULATED PAYMENT SCHEDULE (CONTINUED)');
 if(!report.scheduleKnown)para('The remaining payment projection is unavailable because one or more scheduled due dates are missing. Any upfront amount is shown separately.');
 else{space(35);pair('Total projected payments',M(report.schedule.reduce((n,p)=>n+p.payment,0)));}
 para('Prepared from the borrower loan profile. No ledger changes or payments have been made.');
 finish();
 const objects=[null,'<< /Type /Catalog /Pages 2 0 R >>','','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'],kids=[];
 for(const stream of pages){const id=objects.length;kids.push(id+' 0 R');objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(id+1)+' 0 R >>');objects.push('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');}
 objects[2]='<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+pages.length+' >>';
 let output='%PDF-1.4\n',offsets=[0];for(let i=1;i<objects.length;i++){offsets[i]=output.length;output+=i+' 0 obj\n'+objects[i]+'\nendobj\n';}
 const xref=output.length;output+='xref\n0 '+objects.length+'\n0000000000 65535 f \n';for(let i=1;i<objects.length;i++)output+=String(offsets[i]).padStart(10,'0')+' 00000 n \n';
 return output+'trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
}
function profilePayoffDocument(s,state){
 const report=profilePayoffReportData(s,state,localToday(),stagingData?.user?.name,typeof borrowerAccountNumber==='function'?borrowerAccountNumber():'');
 const key=JSON.stringify(report);if(state.document?.key===key)return state.document;
 const source=profilePayoffPdfSource(report),blob=new Blob([source],{type:'application/pdf'}),name='LoanLedger-'+(state.mode==='full'?'Settlement-Estimate':'Payoff-'+state.mode)+'-'+report.today+'.pdf';
 return state.document={key,source,blob,name,owner:state.owner};
}
function profilePayoffDownloadDocument(doc){
 if(!doc||doc.owner!==profilePayoffSession().owner)return false;
 return downloadAppFile(doc.blob,doc.name,'application/pdf',null,()=>doc.owner===profilePayoffSession().owner);
}
function profilePayoffDownloadCurrent(){
 const state=profilePayoffSession(),s=profilePayoffScenario(profilePayoffModel(stagingData),state,localToday());if(page!=='loanProfile'||!state.owner||!s.total)return;
 try{return profilePayoffDownloadDocument(profilePayoffDocument(s,state));}catch{toast('Unable to generate the payoff PDF. Please try again.');}
}
function profilePayoffDownloadSavedGoal(){return profilePayoffDownloadDocument(profilePayoffSession().goal?.document);}
function profilePayoffSaveGoal(){
 const state=profilePayoffSession(),s=profilePayoffScenario(profilePayoffModel(stagingData),state,localToday());if(page!=='loanProfile'||!state.owner||!s.total)return;
 try{const doc=profilePayoffDocument(s,state);state.goal={plan:state.plan,key:profilePayoffGoalKey(s.plans),summary:s.name+' · '+profilePayoffSummary(s,state),document:doc};toast('Simulation goal saved for this session. Your loan schedule is unchanged.');return profilePayoffDownloadDocument(doc);}
 catch{toast('Unable to generate the payoff PDF. Please try again.');}
}
function profilePayoffNotify(){
 const state=profilePayoffSession(),s=profilePayoffScenario(profilePayoffModel(stagingData),state,localToday());if(page!=='loanProfile'||!state.owner||!s.total)return;
 try{
  const doc=profilePayoffDocument(s,state);
  if(doc.blob.size>5*1024*1024){toast('This report exceeds the 5 MB attachment limit. Download it or select an individual plan.');return;}
  const data='data:application/pdf;base64,'+btoa(doc.source);
  if(pendingChatAttachment&&(pendingChatAttachment.data!==data)&&!confirm('Replace the existing attachment in your lender draft with this payoff PDF?'))return;
  cancelTaskLoading(chatLoadingTask);chatLoadingTask=null;chatAttachmentGeneration++;
  pendingChatAttachment={name:doc.name,type:'application/pdf',size:doc.blob.size,sizeLabel:doc.blob.size<1024*1024?Math.max(1,Math.round(doc.blob.size/1024))+' KB':(doc.blob.size/1024/1024).toFixed(1)+' MB',data,payoffOwner:state.owner};
  const message='Hello, I would like to review an early payoff estimate for '+s.name+'. '+profilePayoffSummary(s,state)+' I have attached the detailed payoff PDF. Please confirm the actual amount, any fees or discounts, and the payment schedule. Thank you.';
  const draft=String(chatDraft||'').trim();chatDraft=draft.includes(message)?draft:(draft?draft+'\n\n'+message:message);state.message=message;chatNotice='';
  if(typeof pawMessagesMode!=='undefined')pawMessagesMode='lender';
  go('messages');setTimeout(()=>document.querySelector('#chatDraft')?.focus(),0);toast('Payoff PDF attached. Review your draft and select Send when ready.');
 }catch{toast('Unable to attach the payoff PDF. Please try again.');}
}
const loanProfileBeforePayoff=loanProfile;
loanProfile=()=>{
 const state=profilePayoffSession();
 if(!state.owner)return loanProfileBeforePayoff();
 const model=profilePayoffModel(stagingData);
 if(state.view==='pace')return profilePayoffPaceHTML(model);
 if(state.view==='simulate')return profilePayoffSimulator(model);
 const parts=profilePayoffOverview(model);
 return loanProfileBeforePayoff().replace(/<section class="loan-profile-hero">[\s\S]*?<\/section>/,()=>parts.hero+parts.progress);
};
const renderBeforeProfilePayoff=render;
render=()=>{const state=profilePayoffSession();if(page!=='loanProfile')state.view='overview';renderBeforeProfilePayoff();};
