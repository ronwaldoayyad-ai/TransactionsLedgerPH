// Presentation adapter for the approved v4.12.24 document. Auth stays in React.
let stagingData=null,stagingBusy=false,stagingSnapshotKey=null;
const stagingSend=payload=>parent.postMessage({channel:'loanledger-v41224',...payload},location.origin);
function hasAvailableAccountCredit(value){const amount=Number(value);return Number.isFinite(amount)&&Math.round(amount*100)>0;}
function stagingAccountCreditHTML(){return hasAvailableAccountCredit(stagingData?.user.creditBalance)?'<p class="account-credit-summary" style="font-size:12px;padding:10px 14px;margin:10px 0;border-radius:12px;background:rgba(126,171,255,.12);line-height:1.5">Available account credit: '+cash(stagingData.user.creditBalance)+' · The amount will be credited to dues after lender review.</p>':'';}
const stagingDashboard=dashboard;
dashboard=()=>stagingDashboard().replace('</div><div class="balance-foot">',stagingAccountCreditHTML()+'</div><div class="balance-foot">');
const stagingDateFormat=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric'}),stagingDateCache=new Map();
const stagingDate=value=>{if(!value)return '—';const key=String(value).slice(0,10);if(!stagingDateCache.has(key))stagingDateCache.set(key,stagingDateFormat.format(new Date(key+'T00:00:00')));return stagingDateCache.get(key);};
const stagingOwed=t=>!['paid','refunded','cancelled'].includes(t.status);
const stagingRows=()=>stagingData?.transactions||[];
const isStagingInstallment=row=>String(row.type).toLowerCase()==='installment';
let stagingIndexSource=null,stagingCachedIndex=null;
function stagingIndex(){
  if(stagingIndexSource===stagingData&&stagingCachedIndex)return stagingCachedIndex;
  const byLoan=new Map();for(const row of stagingRows()){if(!isStagingInstallment(row))continue;if(!byLoan.has(row.loanId))byLoan.set(row.loanId,[]);byLoan.get(row.loanId).push(row);}
  const loans=(stagingData?.loans||[]).filter(l=>l.txnType!=='straight'&&byLoan.has(l.id));
  stagingIndexSource=stagingData;return stagingCachedIndex={byLoan,loans,loanIds:new Set(loans.map(l=>l.id)),loanIndexes:new Map(loans.map((l,i)=>[l.id,i]))};
}
const stagingLoans=()=>stagingIndex().loans;
const stagingStatus=t=>t.status==='unpaid'?(t.dueDate<localToday()?'Past Due':'Upcoming'):({paid:'Paid',past_due:'Past Due',refunded:'Refunded',cancelled:'Cancelled'}[t.status]||t.status);
const stagingGroups=()=>stagingLoans().map(l=>{const rows=stagingIndex().byLoan.get(l.id)||[],paid=rows.filter(t=>t.status==='paid').length;return [htmlSafe(l.label),cash(l.principal),`${l.durationMonths||rows.length} months · ${paid} of ${rows.length} payments verified`,rows.length?Math.floor(paid/rows.length*100):0,stagingDate(l.txnDate),l.id]});
const stagingDue=(view=mode)=>{
  const owed=stagingRows().filter(stagingOwed),override=stagingData?.overrides[0];
  if(view)return owed.filter(t=>(override?.nextDueDates||[]).includes(t.dueDate));
  if(override?.dueDates.length)return owed.filter(t=>override.dueDates.includes(t.dueDate));
  const future=owed.filter(t=>t.dueDate>=localToday()).map(t=>t.dueDate).sort()[0];
  return owed.filter(t=>t.dueDate<localToday()||t.dueDate===future);
};
const stagingTotal=(view=mode)=>stagingDue(view).reduce((sum,t)=>sum+t.amount,0);
function paymentConfirmationDate(value,time=false){if(!value)return '';if(time&&/^\d{4}-\d{2}-\d{2}$/.test(String(value)))time=false;const date=new Date(time?value:String(value).slice(0,10)+'T00:00:00');if(!Number.isFinite(date.getTime()))return '';return date.toLocaleString('en-PH',time?{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Asia/Manila'}:{month:'short',day:'numeric',year:'numeric'});}
function paymentProofEventDate(record,dates){
 const exact=dates.find(value=>/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(String(value))&&Number.isFinite(Date.parse(value)));
 if(exact)return paymentConfirmationDate(exact,true);
 const date=dates.map(value=>paymentConfirmationDate(value)).find(Boolean);
 const receipt=String(record.receiptTransactionAt||'').replace(' ','T');
 const clock=receipt.match(/T(\d\d:\d\d(?::\d\d)?)/)?.[1]||record.receiptTransactionTime;
 if(clock&&/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(clock)){
  const time=new Date('2000-01-01T'+clock+'+08:00').toLocaleTimeString('en-PH',{hour:'numeric',minute:'2-digit',...(clock.length===8&&{second:'2-digit'}),timeZone:'Asia/Manila'});
  const transferDate=receipt?paymentConfirmationDate(receipt):'';
  const day=date||transferDate;
  if(day)return day+' at '+time;
 }
 return date||'';
}
function paymentConfirmationApprovalDate(record){
 return paymentProofEventDate(record,[record.reviewedAt,record.approvedAt,record.postedAt]);
}
function paymentConfirmationSubmissionDate(record){
 return paymentProofEventDate(record,[record.submittedAt]);
}
function borrowerProofStatusLabel(proof){
  if(proof.status==='approved'&&!proof.retractedAt){
    return 'Approved';
  }
  if(proof.status==='pending'&&proof.manualReviewReason&&!proof.retractedAt)return 'Pending manual review';
  return '';
}
function proofSubmissionActivityDetails(proof){
 const submission=paymentConfirmationSubmissionDate(proof);
 const submitted=submission?'Submitted on '+htmlSafe(submission):'';
  if(proof.retractedAt||proof.status!=='approved')return submitted;
 const approval=paymentConfirmationApprovalDate(proof);
 return approval?submitted+(submitted?'<br>':'')+'<span>Approved on</span> <span data-approval-receipt="'+htmlSafe(proof.id)+'">'+htmlSafe(approval)+'</span>':submitted;
}
function proofSubmissionActivityRow(proof,icon='▣'){
  const approved=!proof.retractedAt&&proof.status==='approved';
  const label=proof.retractedAt?'Withdrawn':borrowerProofStatusLabel(proof)||({pending:'Pending review',rejected:'Rejected'}[proof.status]||'Submitted');
  const tone=approved?'status-paid proof-activity-approved':proof.retractedAt||proof.status==='rejected'?'status-cancelled':'status-upcoming';
  const pill='<span class="transaction-status-tag proof-activity-status '+tone+'">'+htmlSafe(label)+'</span>';
  return transactionItem(icon,'Payment Proof Submitted',proofSubmissionActivityDetails(proof),proof.amount,'','Proof submission')
    .replace('</small></div>','</small></div>'+pill)
    .replace(/^<(div|button)\b/,'<$1 data-payment-proof-id="'+htmlSafe(proof.id)+'"');
}
const expandableBeforeRecentActivity=expandableRowsHTML;
expandableRowsHTML=(key,rows,limit)=>{
 if(key!=='dashboardRecentActivity'||!rows.length)return expandableBeforeRecentActivity(key,rows,limit);
 const groups=new Map();
 for(const row of rows){
  const month=row.match(/data-activity-month="(\d{4}-\d{2})"/)?.[1]||'';
  if(!groups.has(month))groups.set(month,[]);
  groups.get(month).push(row);
 }
 const formatter=new Intl.DateTimeFormat('en-PH',{month:'long',year:'numeric',timeZone:'UTC'});
 return [...groups].sort(([a],[b])=>b.localeCompare(a)).map(([month,items],index)=>{
  const name=month?formatter.format(new Date(month+'-01T00:00:00Z')):'Date not recorded';
  return '<details class="pad" data-dashboard-activity-group'+(index===0?' open':'')+'><summary style="cursor:pointer;font-weight:700">'+htmlSafe(name)+' · '+items.length+'</summary>'+items.join('')+'</details>';
 }).join('');
};

function stagingRecentActivity(){
  const activity=stagingRows().filter(t=>['paid','refunded'].includes(t.status)).map(t=>({date:t.datePaid||t.txnDate,markup:()=>transactionItem(t.status==='paid'?'✓':'↩',htmlSafe(t.description),stagingDate(t.datePaid),t.amount,t.status==='paid'?'green':'purple',t.status==='paid'?'Payment Received':'Refund Processed').replace(/<(div|button) /,'<$1 data-staging-transaction-id="'+htmlSafe(t.id)+'" ')}));
  (stagingData?.payments||[]).forEach(p=>activity.push({date:p.submittedAt,markup:()=>proofSubmissionActivityRow(p)}));
  return activity.sort((a,b)=>(b.date||'').localeCompare(a.date||'')).map(a=>a.markup().replace(/<(div|button) /,'<$1 data-activity-month="'+htmlSafe(/^\d{4}-\d\d/.test(a.date||'')?a.date.slice(0,7):'')+'" '));
}
const stagingPending=()=>toast('This action is not connected yet. No submission or change has been saved.');

// Reset all demonstration state before the first authenticated render.
recentPayments=[];mostRecentPayment=null;chatMessages=[];loanRequests=[];invoiceGenerated=[];
personalInfo={fullName:'',preferredDisplayName:'',email:'',phone:'',birthDate:'',address:'',occupation:''};
profilePhotoData='';notificationItems=[];disbursementRecords=[];supportTicketsMemory=[];
accountSupportTickets=()=>[];currentProfileAvatar=()=>null;
const stagingOriginalLogin=login;
login=()=>stagingOriginalLogin().replace('<div class="checkrow">','<div id="stagingLoginError" class="login-inline-error" role="alert" aria-live="polite"></div><div class="checkrow">');
function stagingLoginError(message){stagingBusy=false;const target=$('#stagingLoginError')||$('#loginError');if(target)target.textContent=message;$('#loginError')?.replaceChildren(document.createTextNode(message));document.querySelectorAll('#loginEmailFields .primary').forEach(b=>{b.disabled=false;b.textContent='→　Sign In'});}
signin=()=>{
  if(stagingBusy)return;
  const email=$('#email')?.value.trim()||'',password=$('#password')?.value||'';
  if(!email||!$('#email').checkValidity()){stagingLoginError('Enter a valid email address.');$('#email')?.focus();return;}
  if(!password){stagingLoginError('Enter your password.');$('#password')?.focus();return;}
  stagingBusy=true;$('#stagingLoginError').textContent='';const button=$('#loginEmailFields .primary');button.disabled=true;button.textContent='Signing in…';
  stagingSend({type:'login',email,password});
};
signinWithToken=()=>{const value=$('#loginToken')?.value||'';$('#loginError').textContent=/^\d{6}$/.test(value)?'Lender-issued token login is still being integrated. Use your local email and password for this viewing stage.':'Enter the 6-digit code provided by your lender or administrator.';};
completeDemoSignIn=stagingPending;
const stagingOriginalGo=go;
go=p=>{resetBorrowerAccountDisplays();if(p==='login'&&stagingData){stagingSend({type:'logout'});return;}if(!stagingData&&!['login','support','faq','privacy','terms','about'].includes(p))return;stagingOriginalGo(p);};
installmentGroupData=stagingGroups;
installmentPastDueCount=group=>(stagingIndex().byLoan.get(group[5])||[]).filter(t=>stagingStatus(t)==='Past Due').length;
borrowerPayableRecords=()=>stagingRows().filter(stagingOwed).map(t=>[htmlSafe(t.description),'Due '+stagingDate(t.dueDate),t.amount,t.dueDate,t.id]);
dashboardBalanceRecords=(view=mode)=>stagingDue(view).map(t=>[htmlSafe(t.description),'Due '+stagingDate(t.dueDate),t.amount,t.dueDate,t.id]);
dashboardDueListHTML=()=>{
  const dates=[...new Set(stagingDue().map(t=>t.dueDate))].sort(),shown=dashboardDuesExpanded?dates:dates.slice(0,2);
  return '<div class="balance-due-list" aria-label="Due dates">'+shown.map(d=>'<div class="balance-due-row '+(d<localToday()?'past-due':'')+'"><span class="balance-due-dot"></span><span class="balance-due-label">'+(mode?'Next due':d<localToday()?'Past due':'Current due')+'</span><b>'+stagingDate(d)+'</b></div>').join('')+'</div>'+(dates.length>shown.length?'<button type="button" class="balance-due-toggle" onclick="toggleDashboardDues()">Show '+countLabel(dates.length-shown.length,'more due date')+'</button>':'');
};
transactionBreakdownItems=()=>(page==='balance'?stagingRows().filter(stagingOwed):stagingDue()).map(t=>{const index=(isStagingInstallment(t)?(stagingIndex().loanIndexes.get(t.loanId)??-1):-1);return payableBreakdownItem(htmlSafe(t.description),'Due '+stagingDate(t.dueDate),cash(t.amount),t.dueDate,'',index<0?null:index,'▣');});
transactionRecords=()=>stagingRows().map(t=>{const status=stagingStatus(t),paid=['Paid','Refunded'].includes(status);return [status==='Paid'?'✓':status==='Past Due'?'!':'◷',htmlSafe(t.description),(paid?'Paid '+stagingDate(t.datePaid):'Due '+stagingDate(t.dueDate)),t.amount,status==='Paid'?'green':'orange',status==='Past Due'?'Past Dues':status,isStagingInstallment(t)&&stagingIndex().loanIds.has(t.loanId)?'installment':'straight',Date.parse(t.txnDate),t.id];});
historyPaymentRecords=()=>stagingRows().filter(t=>t.status==='paid').map(t=>{const index=(isStagingInstallment(t)?(stagingIndex().loanIndexes.get(t.loanId)??-1):-1);return ['✓',htmlSafe(t.description),'Paid '+stagingDate(t.datePaid)+' · Due '+stagingDate(t.dueDate),t.amount,'green','Payments',index>=0?'installment':'straight',stagingDate(t.txnDate),Date.parse(t.datePaid||t.txnDate),index,t.id];});
historyAccountRecords=historyPaymentRecords;
const stagingOriginalStraight=straightTransactions;
straightTransactions=()=>head('Straight Transactions','Your direct transactions')+'<div class="glass">'+expandableRowsHTML('straight-real',transactionRecords().filter(r=>r[6]==='straight').sort(stagingCompareTransactions).map(r=>transactionItem(r[0],r[1],r[2],r[3],r[4],r[1],r[5],'transaction-row',stagingTransactionDate(r[7]))),5)+'</div>';
loanDisclosureData=(index=selectedInstallmentIndex)=>{
  const loan=stagingLoans()[index];if(!loan)return null;
  const installments=stagingIndex().byLoan.get(loan.id)||[];
  const rows=[...installments].sort((a,b)=>(a.n||0)-(b.n||0)||a.dueDate.localeCompare(b.dueDate)).map((t,i)=>({number:t.n||i+1,description:t.description,title:t.description+(t.paidAmount>0&&t.remainingAmount>0?' · Applied '+cash(t.paidAmount)+' · Remaining '+cash(t.remainingAmount):''),dueDate:t.dueDate,amount:t.originalAmount??t.amount,status:stagingStatus(t),paidDate:t.datePaid||''}));
  return {id:loan.id,name:loan.label,borrower:stagingData.user.name,account:borrowerAccountNumber(),transactionDate:loan.txnDate,principal:loan.principal,months:rows.length,verified:rows.filter(r=>r.status==='Paid').length,rate:loan.monthlyRate,firstPaymentDate:loan.firstPaymentDate,dst:loan.dst,processing:loan.processingFee,notarial:loan.notarialFee,feeTotal:loan.dst+loan.processingFee+loan.notarialFee,netProceeds:loan.disclosure?.netProceeds??loan.principal,totalRepayment:rows.reduce((n,r)=>n+r.amount,0),status:installmentGroupState(loan,installments,localToday()),penaltyRate:3,latePaymentFee:1500,rows};
};
const stagingOriginalBalance=balance;
balance=()=>stagingOriginalBalance().replace(cash(67158.99),cash(stagingRows().filter(stagingOwed).reduce((n,t)=>n+t.amount,0))).replace('7 items · Current due Oct 25, 2026 · Past due Sep/Aug 2026',countLabel(stagingRows().filter(stagingOwed).length,'outstanding item'));
viewRecentPayment=id=>stagingSend({type:'proof',id});
downloadRecentPayment=id=>stagingSend({type:'proof',id});
disbursementAcceptance=r=>r.acceptedAt;
refreshDisbursements=()=>{stagingSend({type:'refresh'});toast('Refreshing local records…');};
invoiceRows=()=>stagingRows().filter(t=>t.dueDate===dueKey(invoiceDueDates()[invoiceDueIndex]||new Date())).map(t=>({title:t.description,transactionDate:t.txnDate,amount:t.amount,status:stagingStatus(t),paidDate:t.datePaid||'',dueDate:t.dueDate}));
invoiceDueDates=()=>[...new Set(stagingRows().map(t=>t.dueDate))].sort().map(d=>new Date(d+'T00:00:00'));

// Keep the approved controls and validation UI without simulated persistence.
[ 'submitproof','removeRecentPayment','retractRecentPayment','submitLoanRequest','submitSupportRequest','savePersonalInformation','submitPasswordChange','sendChatMessage','generateInvoice','showAcknowledgement','acceptDisbursement','confirmDisbursement','deleteChatMessage','toggleNotificationRead','markAllNotificationsRead' ].forEach(name=>{if(typeof window[name]==='function')window[name]=event=>{event?.preventDefault?.();stagingPending();};});
const stagingRender=render;
render=()=>{
  resetBorrowerAccountDisplays();
  stagingRender();
  if(page==='dashboard'&&stagingData){
    const value=$('.balance-amount-value');if(value)value.textContent=cash(stagingTotal());
    const count=$('.balance-count b');if(count)count.textContent=stagingDue().length;
    const foot=$('.balance-foot>span:first-child');if(foot)foot.innerHTML=borrowerAccountDisplayHTML();
  }
  if(page==='profile'&&stagingData){const next=$('.profile-overview div b');if(next)next.textContent=stagingDue(1).length?stagingDate(stagingDue(1)[0].dueDate)+' · '+cash(stagingTotal(1)):'No next due dates set';}
};
window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==parent||event.data?.channel!=='loanledger-v41224')return;
  const message=event.data;
  if(message.type==='error'){stagingLoginError(message.message);if(page!=='login')toast(message.message);}
  if(message.type==='session'){
    // The initial signed-out handshake must not reset a form already being
    // filled. A real logout still clears the previously authenticated data.
    if(message.state==='signed-out'&&!stagingData&&page==='login')return;
    if(message.state==='signed-out'){stagingSnapshotKey=null;stagingData=null;recentPayments=[];mostRecentPayment=null;chatMessages=[];loanRequests=[];notificationItems=[];disbursementRecords=[];page='login';stagingBusy=false;render();}
    if(message.state==='blocked')stagingLoginError('This account is disabled. Contact your lender.');
    if(message.state==='error')stagingLoginError('Local records could not be loaded. Start local Supabase, then retry.');
  }
  if(message.type==='snapshot'){
    if(stagingData?.user.id===message.data.user.id&&typeof preservePaymentSnapshot==='function'&&preservePaymentSnapshot(message.data))return;
    const key=JSON.stringify(message.data);if(key===stagingSnapshotKey)return;stagingSnapshotKey=key;
    const sameOwner=stagingData?.user.id===message.data.user.id,focused=document.activeElement;
    const focus=sameOwner&&focused?.id?{id:focused.id,start:focused.selectionStart,end:focused.selectionEnd}:null;
    const scroll=sameOwner?['.phone-screen','#app','#chatMessages','.quick-access-section .quickgrid'].map(selector=>({selector,top:document.querySelector(selector)?.scrollTop||0,left:document.querySelector(selector)?.scrollLeft||0})):[];
    const previousUser=stagingData?.user.id;stagingData=message.data;
    const user=stagingData.user;
    if(!personalInfoEditing||previousUser!==user.id)personalInfo={fullName:[user.firstName,user.lastName].filter(Boolean).join(' ')||user.name,preferredDisplayName:user.nickname||'',email:user.email,phone:user.phone,birthDate:'',address:'',occupation:''};profilePhotoData=user.avatarUrl||'';
    recentPayments=stagingData.payments.map(p=>({id:p.id,amount:p.amount,submittedAt:p.submittedAt,paidDate:stagingDate(p.submittedAt),dueDate:'See lender allocation',reference:p.reference,proofName:p.fileName,method:p.method,status:p.status[0].toUpperCase()+p.status.slice(1),reviewedDate:stagingDate(p.reviewedAt),format:p.fileType==='pdf'?'PDF':'IMAGE',note:p.note}));
    mostRecentPayment=recentPayments.find(p=>p.id===mostRecentPayment?.id)||null;
    chatMessages=stagingData.messages.map(m=>({id:m.id,sender:m.fromAdmin?'lender':'borrower',body:m.body,time:new Date(m.createdAt).toLocaleTimeString('en-PH',{hour:'numeric',minute:'2-digit'}),replyTo:null,reactions:[]}));
    notificationItems=stagingData.notifications.map(n=>({id:n.id,kind:({payment:'Payment',document:'Loan',account:'Account',general:'Account'}[n.category]||'Account'),icon:'♧',title:htmlSafe(n.title),detail:htmlSafe(n.body),time:new Date(n.createdAt).toLocaleString('en-PH')}));
    disbursementRecords=stagingData.disbursements.map(d=>({id:d.disbursementNumber,loanRef:d.reference,date:d.disbursementDate,issued:d.valueDate||d.disbursementDate,agreementDate:d.agreementDate,borrower:user.name,gross:d.grossAmount,deductions:d.deductionItems,acceptedAt:d.acknowledgedAt,release:d.status,mode:d.disbursementMode,receiving:[d.bankName,d.bankAccountNumber,d.bankAccountName].filter(Boolean).join(' · '),receivingBank:{bankName:d.bankName,accountNumber:d.bankAccountNumber,accountName:d.bankAccountName}}));
    loanRequests=stagingData.requests.map(r=>({...r,id:r.requestNumber||r.id,amount:r.amount,term:r.termMonths,rate:r.monthlyRate,bank:r.bankName,accountNumber:r.bankAccountNumber,accountName:r.bankAccountName,status:r.status,createdAt:r.createdAt,fees:{processing:r.processingFee,dst:r.dst,notarial:r.notarialFee},schedule:(r.schedule||[]).map(row=>({month:row.month,payment:row.totalPayment,remaining:row.remainingBalance}))}));
    if(previousUser!==user.id||page==='login'){dashboardGreetingChoice=null;dashboardGreetingLanguage=null;dashboardGreetingTranslation=null;finderCompact=true;page='dashboard';previousPage='login';}
    stagingBusy=false;render();
    for(const saved of scroll){const target=document.querySelector(saved.selector);if(target){target.scrollTop=saved.top;target.scrollLeft=saved.left;}}
    if(focus){const target=document.getElementById(focus.id);if(target){target.focus({preventScroll:true});try{target.setSelectionRange(focus.start,focus.end)}catch{}}}
  }
  if(message.type==='proof'&&message.url){const url=new URL(message.url);if(url.origin!=='http://127.0.0.1:54321')return;closeRecentProofModal();const modal=document.createElement('div');modal.id='recentProofModal';modal.className='recent-proof-overlay';modal.innerHTML='<div class="recent-proof-dialog" role="dialog" aria-modal="true"><button class="recent-proof-close" onclick="closeRecentProofModal()">×</button><h2>Payment proof</h2>'+(message.mime==='pdf'?'<iframe class="proof-real-preview" title="Payment proof"></iframe>':'<img class="proof-real-preview" alt="Payment proof">')+'</div>';modal.querySelector('iframe,img').src=url.href;document.body.appendChild(modal);}
});
render();stagingSend({type:'ready'});

const releaseVideo='/assets/updates/loanledger-payment-update.mp4';
const aboutVideo='/assets/updates/loanledger-overview.mp4';
const aboutVideoPoster='/assets/updates/loanledger-overview.jpg';
const borrowerReleaseClips=[
 {title:'Paid Dues and payment history',file:releaseVideo+'#t=5,17',poster:'/assets/updates/loanledger-paid-dues.jpg'},
 {title:'Q.Access menu sheet',file:'/assets/updates/loanledger-qaccess.mp4',poster:'/assets/updates/loanledger-qaccess.jpg'},
 {title:'My Invoices and statements',file:'/assets/updates/loanledger-invoices.mp4',poster:'/assets/updates/loanledger-invoices.jpg'},
 {title:'History by month',file:'/assets/updates/loanledger-history.mp4',poster:'/assets/updates/loanledger-history.jpg'},
];
let releaseClip=0,releaseCarouselTimer;
function releaseVideoHTML(){
 return '<video class="borrower-release-video" controls playsinline preload="none" poster="'+aboutVideoPoster+'" aria-label="LoanLedger PH app overview"><source src="'+aboutVideo+'" type="video/mp4"></video>';
}
function releaseClipHTML(index){
 const clip=borrowerReleaseClips[index];
 const position=releaseClipPosition(index);
 return '<article class="release-clip" data-release-clip="'+index+'" data-position="'+position+'"'+(position==='active'?'':' inert')+'><h3>'+clip.title+'</h3><video class="borrower-release-video" controls playsinline preload="none" poster="'+clip.poster+'" aria-label="'+clip.title+'"><source src="'+clip.file+'" type="video/mp4"></video></article>';
}
function releaseClipPosition(index){
 const offset=(index-releaseClip+borrowerReleaseClips.length)%borrowerReleaseClips.length;
 return offset===0?'active':offset===1?'next':offset===borrowerReleaseClips.length-1?'previous':'back';
}
quickAccessSectionHTML=()=>'<section class="section" id="borrowerWhatsNew"><div class="sectiontitle"><h2>What’s New</h2></div><div class="release-carousel" role="region" tabindex="0" aria-label="What’s New videos. Swipe or use arrow keys to switch." onkeydown="if(event.target===this && [\'ArrowLeft\',\'ArrowRight\'].includes(event.key)){event.preventDefault();switchReleaseClip(event.key===\'ArrowLeft\'?-1:1)}">'+borrowerReleaseClips.map((_,index)=>releaseClipHTML(index)).join('')+'</div></section>';
function switchReleaseClip(direction){
 const host=$('#borrowerWhatsNew');
 if(!host)return;
 releaseClip=(releaseClip+direction+borrowerReleaseClips.length)%borrowerReleaseClips.length;
 host.querySelectorAll('[data-release-clip]').forEach(clip=>{
  const position=releaseClipPosition(Number(clip.dataset.releaseClip));
  clip.dataset.position=position;
  clip.inert=position!=='active';
  if(clip.inert)clip.querySelector('video').pause();
 });
 scheduleReleaseClip(host);
}
function scheduleReleaseClip(host){
 clearTimeout(releaseCarouselTimer);
 if(!host)return;
 releaseCarouselTimer=setTimeout(()=>{
  if(!host.isConnected)return;
  const video=host.querySelector('[data-position="active"] video');
  if(document.hidden||document.activeElement===video||video&&!video.paused){scheduleReleaseClip(host);return;}
  switchReleaseClip(1);
 },5000);
}
const dashboardBeforeReleaseCarousel=dashboard;
dashboard=()=>dashboardBeforeReleaseCarousel().replace('<button class="link" onclick="go(\'history\')">View all</button>','');
const aboutBeforeReleaseVideo=aboutScreen;
aboutScreen=()=>aboutBeforeReleaseVideo().replace('<div class="about-version">',releaseVideoHTML()+'<div class="about-version">');
window.addEventListener('loanledger-screen-rendered',()=>{
 const host=$('#borrowerWhatsNew');scheduleReleaseClip(host);
 if(!host)return;
 let start;
 host.addEventListener('touchstart',event=>{const touch=event.touches[0];start=event.touches.length===1?{x:touch.clientX,y:touch.clientY}:null;},{passive:true});
 host.addEventListener('touchend',event=>{
  if(!start)return;
  const touch=event.changedTouches[0],x=touch.clientX-start.x,y=touch.clientY-start.y;start=null;
  if(Math.abs(x)>45&&Math.abs(x)>Math.abs(y)*1.5)switchReleaseClip(x<0?1:-1);
 },{passive:true});
 host.addEventListener('touchcancel',()=>{start=null;},{passive:true});
});

const originalInstallmentDetail=installmentDetail;
const installmentLayoutStyle=document.createElement('style');
installmentLayoutStyle.textContent=`
.loan-plan{display:grid;gap:14px;min-width:0}
.loan-plan [hidden]{display:none!important}
.loan-plan h2,.loan-plan h3,.loan-plan p,.loan-plan dl,.loan-plan dd{margin:0}
.loan-plan .loan-plan-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.loan-plan-shuffle{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;padding:6px 12px;border:1px solid #a8deed55;border-radius:999px;background:linear-gradient(145deg,#07192d,#2a697e);color:#fff;line-height:1.2;font-family:inherit;font-size:.76rem;font-weight:700;cursor:pointer}
.loan-plan[data-card-theme="1"] .loan-plan-shuffle{background:linear-gradient(145deg,#131b39,#4b6299)}
.loan-plan[data-card-theme="2"] .loan-plan-shuffle{background:linear-gradient(145deg,#081f2b,#287b79)}
.loan-plan-shuffle span{font-size:1rem}
.loan-plan-shuffle:active{transform:scale(.97)}
.loan-plan[data-card-theme="1"] .loan-plan-hero{background:radial-gradient(ellipse at 80% 10%,#4b6299,transparent 55%),linear-gradient(145deg,#131b39,#263d76)}
.loan-plan[data-card-theme="2"] .loan-plan-hero{background:radial-gradient(ellipse at 85% 15%,#287b79,transparent 58%),linear-gradient(145deg,#081f2b,#143e58)}
.loan-plan[data-card-theme="1"] .loan-plan-card,.loan-plan[data-card-theme="1"] .loan-plan-row{background:linear-gradient(135deg,#698cd421,transparent 75%),var(--surface,#fff)}
.loan-plan[data-card-theme="2"] .loan-plan-card,.loan-plan[data-card-theme="2"] .loan-plan-row{background:linear-gradient(135deg,#48af9624,transparent 75%),var(--surface,#fff)}
.loan-plan-segments{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:5px;margin:10px 0}
.loan-plan-segments span{height:8px;border-radius:999px;background:var(--line,#d7e4ed)}
.loan-plan-segments .paid{background:#168879}
.loan-plan-segments .late{background:#b54a49}
.loan-plan-segments .next{background:#7b9cca}
.loan-plan-next{display:block;padding:7px 9px;border-radius:9px;background:var(--surface,#fff)}
.loan-plan-ring{position:relative;isolation:isolate}
.loan-plan-ring::before{content:'';position:absolute;inset:-4px;border-radius:inherit;background:conic-gradient(#bde8e1 var(--plan-percent,100%),#8fc4e740 0);mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));z-index:-1}
.loan-plan .loan-plan-ring{border-color:transparent}
.loan-plan #loan-plan-disclosure .loan-plan-card{border-style:dashed}
.loan-plan #loan-plan-disclosure dl>div:last-child{font-weight:700}
.loan-plan-card dt,.loan-plan-card dd,.loan-plan-row>b{font-variant-numeric:tabular-nums}
.loan-plan-tabs{display:grid;grid-template-columns:1fr 1fr;gap:5px;padding:4px;border-radius:999px;background:var(--line,#e7eef4)}
.loan-plan-tabs button{min-height:40px;border:0;border-radius:999px;background:transparent;color:var(--ink);font:inherit;font-size:.8rem;font-weight:700}
.loan-plan-tabs button[aria-pressed=true]{background:var(--surface,#fff);color:var(--blue);box-shadow:0 1px 5px #172c471a}
.loan-plan-pane{display:grid;gap:12px;min-width:0}
.loan-plan-hero{color:#fff;border-radius:22px;padding:clamp(14px,4vw,24px);background:radial-gradient(ellipse at 85% 8%,#2a697e 0,transparent 49%),radial-gradient(ellipse at 60% 115%,#216486 0,transparent 62%),linear-gradient(145deg,#07192d,#122e5d);box-shadow:0 6px 14px #0b274124}
.loan-plan-hero-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
.loan-plan-hero strong{display:block;font-size:clamp(1.25rem,5.1vw,2rem);overflow-wrap:anywhere}
.loan-plan-hero small{display:block;color:#d1e5f7;font-weight:700}
.loan-plan-badge{display:inline-block;margin-bottom:7px;padding:3px 8px;border-radius:999px;background:#e4f5ff24;font-size:.72rem;font-weight:700}
.loan-plan-ring{width:54px;height:54px;flex:none;display:grid;place-items:center;border:4px solid #bde8e1;border-radius:50%;font-size:.75rem;font-weight:800}
.loan-plan-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px}
.loan-plan-tiles div{padding:8px 10px;border:1px solid #c3e4ff38;border-radius:12px;background:#edf8ff18;overflow-wrap:anywhere;font-size:.88rem}
.loan-plan-card,.loan-plan-row{border:1px solid var(--line,#d7e4ed);border-radius:16px;padding:12px;background:linear-gradient(135deg,#559d9a12,transparent 60%),var(--surface,#fff);min-width:0}
.loan-plan-card h3{font-size:1rem;margin-bottom:8px}
.loan-plan-card dl>div{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;padding:8px 0;border-bottom:1px solid var(--line,#d7e4ed);font-size:.85rem}
.loan-plan-card dl>div:last-child{border-bottom:0}
.loan-plan-card dd{text-align:right;font-weight:750;overflow-wrap:anywhere}
.loan-plan-meter{height:8px;margin:10px 0;border-radius:20px;background:var(--line,#d7e4ed);overflow:hidden}
.loan-plan-meter span{display:block;height:100%;background:#168879;border-radius:inherit}
.loan-plan-row{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:9px;align-items:start;margin-bottom:8px;font-size:.8rem}
.loan-plan-row small{display:block;overflow-wrap:anywhere;color:var(--muted);margin-top:4px}
.loan-plan-row .schedule-status{display:table;margin-top:5px}
.loan-plan-row.is-next{border-color:#779bd0}
.loan-plan-icon{display:grid;place-items:center;width:25px;height:25px;border-radius:50%;background:#dceafe;color:#224878;font-weight:800}
.loan-plan .loan-summary-button{width:100%;border-radius:999px}
.loan-plan button:focus-visible{outline:2px solid var(--blue);outline-offset:2px}

.loan-plan :is(.loan-plan-hero,.loan-plan-card),:is(.pp-profile-hero,.pp-hero,.pp-card),#app:has(> .pp-profile-hero)>.section>.glass{position:relative;isolation:isolate;overflow:hidden}
.loan-plan :is(.loan-plan-hero,.loan-plan-card)::before,:is(.pp-profile-hero,.pp-hero,.pp-card)::before,#app:has(> .pp-profile-hero)>.section>.glass::before{content:'';position:absolute;z-index:-1;inset:0;pointer-events:none;
 background:
 radial-gradient(ellipse 110% 55% at 78% 121%,transparent 79%,var(--plan-wave-line) 80%,transparent 82%),
 radial-gradient(ellipse 110% 74% at 19% -45%,transparent 79%,var(--plan-wave-line) 80%,var(--plan-wave-fill) 83%,transparent 92%),
 radial-gradient(ellipse 100% 105% at 98% 133%,transparent 60%,var(--plan-wave-fill) 70%,var(--plan-wave-line) 72%,transparent 80%),
 linear-gradient(142deg,transparent 44%,var(--plan-wave-fill) 65%,transparent 78%);
}
.loan-plan .loan-plan-hero,.pp-profile-hero,.pp-hero{--plan-wave-fill:#59b9c42e;--plan-wave-line:#a6dfff51}
.loan-plan .loan-plan-card,.pp-card,#app:has(> .pp-profile-hero)>.section>.glass{--plan-wave-fill:#75beb51a;--plan-wave-line:#75a0a82e}
.loan-plan[data-card-theme="1"] :is(.loan-plan-card,.loan-plan-hero){--plan-wave-fill:#87aaff27;--plan-wave-line:#88aefe4e}
.loan-plan[data-card-theme="2"] :is(.loan-plan-card,.loan-plan-hero){--plan-wave-fill:#42bc9a29;--plan-wave-line:#6fd7be49}
.loan-plan .loan-plan-list-heading{display:flex;align-items:baseline;justify-content:space-between;gap:6px;padding-bottom:6px}
.loan-plan .loan-plan-list-heading h3{margin:0}
.loan-plan .loan-plan-list-heading small{font-size:.69rem;color:var(--muted);text-align:right}
.loan-plan .loan-plan-row{margin:0;padding:9px 0;border:0;border-radius:0;background:none;gap:8px}
.loan-plan .loan-plan-row+.loan-plan-row{border-top:1px solid var(--line,#d7e4ed)}
.loan-plan .loan-plan-row small{margin-top:2px;line-height:1.25}
.loan-plan .loan-plan-row-label{min-width:0;overflow-wrap:anywhere}
.loan-plan .loan-plan-row-value{display:grid;justify-items:end;gap:3px;text-align:right;align-self:start}
.loan-plan .loan-plan-row-value b{font-variant-numeric:tabular-nums;white-space:nowrap}
.loan-plan .loan-plan-row .schedule-status{margin:0;padding:2px 6px;font-size:.66rem;border-radius:999px;line-height:1.2}
.loan-plan .schedule-status.due-next{background:#e1ecff;color:#204783}
.loan-plan .schedule-status.scheduled{background:#eaf0f3;color:#344554}
.loan-plan .loan-plan-icon.paid{background:#d7f4e5;color:#126048}
.loan-plan .loan-plan-icon.late,.loan-plan .loan-plan-icon.past-due{background:#ffe3e0;color:#a72d2b}
.loan-plan-meter:has(+.loan-plan-segments){position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden}

.loan-plan{touch-action:pan-y pinch-zoom}
.loan-plan .loan-plan-tabs{position:relative;grid-template-columns:repeat(3,minmax(0,1fr));gap:0;padding:5px 4px 13px;border-radius:17px 17px 0 0;background:var(--surface,#fff)}
.loan-plan .loan-plan-tabs button{min-height:48px;padding:4px 3px;line-height:1.2;font-size:clamp(.68rem,2.9vw,.78rem)}
.loan-plan .loan-plan-tabs button[aria-selected=true]{color:#15765f}
.dark .loan-plan .loan-plan-tabs button[aria-selected=true]{color:#96e5cc}
.loan-plan-tabs::before,.loan-plan-tabs::after{content:'';position:absolute;bottom:7px;left:4px;width:calc(100% - 8px);height:4px;border-radius:4px;background:var(--line,#d7e4ed);pointer-events:none}
.loan-plan-tabs::after{width:calc((100% - 8px)/3);transform:translateX(calc(var(--loan-plan-tab,0)*100%));background:#15765f;transition:transform .2s ease}
@media(prefers-reduced-motion:reduce){.loan-plan-tabs::after{transition:none}}
.loan-pace-range{display:flex;justify-content:flex-end;gap:6px}
.loan-pace-range button{min-height:36px;padding:4px 12px;border:1px solid var(--line);border-radius:999px;color:var(--ink);background:var(--surface,#fff);font-weight:700}
.loan-pace-range button[aria-pressed=true]{background:#d8f3ed;color:#15584a}
.loan-pace-bars,.loan-pace-streak{list-style:none;padding:0;margin:12px 0;display:grid;grid-auto-columns:minmax(0,1fr);grid-auto-flow:column;gap:4px;text-align:center;font-size:.69rem}
.loan-pace-bar-track{height:93px;position:relative;display:flex;align-items:end;justify-content:center}
.loan-pace-bar-track i{width:64%;border-radius:9px 9px 1px 1px;background:linear-gradient(#219888,#2857ab)}
.loan-pace-bar-track b{position:absolute;left:0;right:0;border-top:1px dashed #7893a6}
.loan-pace-streak i{display:grid;place-items:center;width:27px;height:27px;margin:0 auto 4px;border-radius:50%;background:var(--line,#e2ebf2);font-style:normal}
.loan-pace-streak i.met{background:#cbf4e4;color:#12694d}
.loan-pace-a11y{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}

.loan-plan #loan-plan-title{font-size:clamp(1.12rem,4.3vw,1.3rem);line-height:1.25}
.loan-plan #loan-plan-subtitle{font-size:.79rem}
.loan-plan #loan-plan-disclosure .loan-plan-card h3,.loan-plan .loan-plan-amortization h3{font-size:.9rem}
.loan-plan #loan-plan-disclosure .loan-plan-card dl>div{font-size:.78rem}
.loan-plan .loan-plan-amortization .loan-plan-row{font-size:.76rem}
`;
document.head.append(installmentLayoutStyle);

let loanPlanTheme=0;
function shuffleLoanPlanCards(){
 loanPlanTheme=(loanPlanTheme+1)%3;
 const plan=document.querySelector('.loan-plan');
 if(plan)plan.dataset.cardTheme=String(loanPlanTheme);
}
const loanPlanTabs=['schedule','disclosure','pace'];
const loanPlanTabLabels=['Schedule','Disclosure','Repayment Pace'];
function selectLoanPlanTab(index,focus=false){
 const root=document.querySelector('.loan-plan');
 if(!root||!loanPlanTabs[index])return;
 root.dataset.activeTab=String(index);
 root.style.setProperty('--loan-plan-tab',index);
 loanPlanTabs.forEach((key,i)=>{
  root.querySelector('#loan-plan-'+key).hidden=i!==index;
  const tab=root.querySelector('#loan-plan-tab-'+key);
  tab.setAttribute('aria-selected',String(i===index));
  tab.tabIndex=i===index?0:-1;
  if(focus&&i===index)tab.focus();
 });
 root.querySelector('#loan-plan-title').textContent=['Installment Schedule','Disclosure Statement','Repayment Pace'][index];
 root.querySelector('#loan-plan-subtitle').textContent=[root.dataset.scheduleSubtitle,'Republic Act No. 3765 (Truth in Lending Act)','Monthly payments and on-time streak'][index];
 root.querySelector('#loan-plan-back').textContent=index?'‹ Installment Schedule':'‹ Back';
}
function backFromLoanPlan(){
 if(Number(document.querySelector('.loan-plan')?.dataset.activeTab))selectLoanPlanTab(0,true);
 else goBack();
}
function loanPlanTabKey(event){
 const index=Number(event.currentTarget.closest('.loan-plan').dataset.activeTab);
 const key=event.key;
 if(!['ArrowLeft','ArrowRight','Home','End'].includes(key))return;
 event.preventDefault();
 selectLoanPlanTab(key==='Home'?0:key==='End'?2:(index+(key==='ArrowRight'?1:2))%3,true);
}
let loanPlanSwipeStart;
function startLoanPlanSwipe(event){
 const target=event.target.closest('button,input,select,a,summary,[role="tablist"]');
 const touch=event.touches[0];
 loanPlanSwipeStart=(!target&&event.touches.length===1)?{x:touch.clientX,y:touch.clientY}:null;
}
function finishLoanPlanSwipe(event){
 const start=loanPlanSwipeStart;loanPlanSwipeStart=null;
 if(!start)return;
 const touch=event.changedTouches[0],dx=touch.clientX-start.x,dy=touch.clientY-start.y;
 if(Math.abs(dx)<50||Math.abs(dx)<1.5*Math.abs(dy))return;
 const index=Number(event.currentTarget.dataset.activeTab);
 selectLoanPlanTab(Math.max(0,Math.min(2,index+(dx<0?1:-1))));
}
function loanPaceData(rows,today){
 const validDay=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')&&Number.isFinite(Date.parse(value+'T00:00:00Z'));
 const months=new Map();
 const entry=key=>{
  if(!months.has(key))months.set(key,{paid:0,target:0,matured:0,onTime:0});
  return months.get(key);
 };
 for(const row of rows){
  if(['Cancelled','Refunded'].includes(row.status)||!validDay(row.dueDate))continue;
  const due=entry(row.dueDate.slice(0,7)),amount=Number(row.amount)||0;
  due.target+=amount;
  const paid=row.status==='Paid'&&validDay(row.paidDate)&&row.paidDate<=today;
  if(paid)entry(row.paidDate.slice(0,7)).paid+=amount;
  if(row.dueDate>today||(!paid&&row.status==='Paid'))continue;
  due.matured++;
  if(paid&&row.paidDate<=row.dueDate)due.onTime++;
 }
 return months;
}
function loanPacePeriods(months,today,range){
 const [year,month]=today.split('-').map(Number);
 const start=range==='ytd'?0:month-6;
 const label=new Intl.DateTimeFormat('en-PH',{month:'short',timeZone:'UTC'});
 return Array.from({length:month-start},(_,i)=>{
  const date=new Date(Date.UTC(year,start+i,1));
  const key=date.toISOString().slice(0,7);
  return {key,label:label.format(date),...months.get(key)};
 });
}
function loanPacePanel(periods,range){
 const total=periods.reduce((sum,m)=>sum+(m.paid||0),0);
 const matured=periods.reduce((sum,m)=>sum+(m.matured||0),0);
 const verified=periods.reduce((sum,m)=>sum+(m.onTime||0),0);
 const ratio=matured?Math.round(verified/matured*100):0;
 const peak=Math.max(0,...periods.map(m=>m.paid||0));
 const ceiling=Math.max(1,peak,...periods.map(m=>m.target||0));
 const scheduled=periods.filter(m=>m.target>0);
 const atTarget=scheduled.filter(m=>m.paid>=m.target).length;
 const status=matured?(verified===matured?'On Track':'Payment history'):'No dated installments yet';
 const hero=loanPlanHero('VERIFIED REPAYMENT PACE',total,status,matured?verified+'/'+matured:'—',[['Avg Monthly Paid',total/periods.length],['Total Verified ('+(range==='ytd'?'YTD':'6M')+')',total]],ratio,matured?ratio+'% On-Time':'No on-time rate yet');
 const bars=periods.map(m=>{
  const height=100*(m.paid||0)/ceiling,target=100*(m.target||0)/ceiling;
  return '<li><div class="loan-pace-bar-track" aria-hidden="true"><i style="height:'+height+'%"></i>'+(target?'<b style="bottom:'+target+'%"></b>':'')+'</div><span>'+htmlSafe(m.label)+'</span><span class="loan-pace-a11y">'+htmlSafe(m.key+': '+cash(m.paid||0)+' verified; '+cash(m.target||0)+' scheduled')+'</span></li>';
 }).join('');
 const streakPeriods=periods.slice(-6);
 let streak=0;
 for(const m of [...streakPeriods].reverse()){
  if(!m.matured)continue;
  if(m.onTime!==m.matured)break;
  streak++;
 }
 const streakItems=streakPeriods.map(m=>{
  const met=m.matured>0&&m.onTime===m.matured;
  return '<li><i class="'+(met?'met':'')+'" aria-hidden="true">'+(met?'✓':m.matured?'!':'—')+'</i><span>'+htmlSafe(m.label)+'</span><span class="loan-pace-a11y">'+(met?'On time':m.matured?'Missed or late':'No dated installment due')+'</span></li>';
 }).join('');
 return hero+'<section class="loan-plan-card"><h3>Monthly Velocity</h3><small>Verified payments by payment date · dashed marks show scheduled targets</small><ul class="loan-pace-bars">'+bars+'</ul><small>'+htmlSafe('Peak: '+cash(peak)+' · '+atTarget+' of '+scheduled.length+' scheduled months met target')+'</small></section><section class="loan-plan-card"><h3>Payment Streak</h3><small>'+htmlSafe(streak+' consecutive scheduled '+(streak===1?'month':'months')+' on time · latest six months shown')+'</small><ul class="loan-pace-streak">'+streakItems+'</ul></section>';
}
function selectLoanPaceRange(button){
 const pane=button.closest('#loan-plan-pace'),range=button.dataset.range;
 pane.querySelectorAll('[data-range]').forEach(control=>control.setAttribute('aria-pressed',String(control===button)));
 pane.querySelectorAll('[data-pace-range]').forEach(card=>{card.hidden=card.dataset.paceRange!==range;});
}
function loanPaceHTML(rows,today){
 const history=loanPaceData(rows,today);
 return '<div class="loan-pace-range" role="group" aria-label="Repayment period"><button type="button" data-range="six" aria-pressed="true" onclick="selectLoanPaceRange(this)">6M</button><button type="button" data-range="ytd" aria-pressed="false" onclick="selectLoanPaceRange(this)">YTD</button></div><div class="loan-plan-pane" data-pace-range="six">'+loanPacePanel(loanPacePeriods(history,today,'six'),'six')+'</div><div class="loan-plan-pane" data-pace-range="ytd" hidden>'+loanPacePanel(loanPacePeriods(history,today,'ytd'),'ytd')+'</div>';
}
function loanPlanFacts(title,rows){
 return '<section class="loan-plan-card"><h3>'+htmlSafe(title)+'</h3><dl>'+rows.map(([label,value])=>'<div><dt>'+htmlSafe(label)+loanFeeInfoButton(label)+'</dt><dd>'+htmlSafe(String(value??'—'))+'</dd></div>').join('')+'</dl></section>';
}
function loanPlanHero(label,amount,status,ring,tiles,percent=100,displayValue=cash(amount)){
 return '<section class="loan-plan-hero"><div class="loan-plan-hero-top"><div><span class="loan-plan-badge">'+htmlSafe(status)+'</span><small>'+label+'</small><strong>'+htmlSafe(displayValue)+'</strong></div><div class="loan-plan-ring" style="--plan-percent:'+percent+'%">'+htmlSafe(ring)+'</div></div><div class="loan-plan-tiles">'+tiles.map(([name,value])=>'<div><small>'+name+'</small><b>'+htmlSafe(cash(value))+'</b></div>').join('')+'</div></section>';
}
installmentDetail=()=>{
 const data=loanDisclosureData();
 if(!stagingData||!data)return originalInstallmentDetail();
 const total=data.rows.length;
 const loanRows=stagingIndex().byLoan.get(data.id)||[];
 const open=loanRows.filter(stagingOwed);
 const cents=n=>Math.round((Number(n)||0)*100);
 const remaining=open.reduce((sum,row)=>sum+cents(row.remainingAmount??row.amount),0)/100;
 const applied=loanRows.reduce((sum,row)=>sum+cents(row.paidAmount>0?row.paidAmount:row.status==='paid'?row.originalAmount??row.amount:0),0)/100;
 const next=data.rows.filter(row=>row.status==='Upcoming').sort((a,b)=>a.dueDate.localeCompare(b.dueDate))[0];
 const nextAmount=next?open.find(row=>row.n===next.number&&row.dueDate===next.dueDate)?.remainingAmount??next.amount:0;
 const rate=(Number(data.rate)*100).toFixed(4)+'%';
 const subtitle=data.name+' · '+countLabel(total,'month')+' payment plan';
 const summary='<button type="button" class="primary loan-summary-button" onclick="downloadLoanDisclosure()">↓ Download Loan Summary</button>';
 const scheduleRows=[...data.rows].sort((a,b)=>Number(a.status==='Paid')-Number(b.status==='Paid'));
 const schedule=scheduleRows.map(row=>{
  const paid=row.status==='Paid',late=row.status==='Past Due',isNext=row===next;
  const pillClass=paid?'paid':late?'past-due':isNext?'due-next':'scheduled';
  const label=paid?'Verified':isNext?'Due Next':row.status==='Upcoming'?'Scheduled':row.status;
  const dates='<small>Due Date: '+htmlSafe(stagingDate(row.dueDate))+'</small>'+
   (row.paidDate?'<small>Paid on '+htmlSafe(stagingDate(row.paidDate))+'</small>':'');
  return '<article class="loan-plan-row'+(isNext?' is-next':'')+'"><span class="loan-plan-icon '+pillClass+'" aria-hidden="true">'+(paid?'✓':late?'!':isNext?'▣':'◷')+'</span><div class="loan-plan-row-label"><b>'+htmlSafe(row.description||row.title)+'</b>'+dates+'</div><div class="loan-plan-row-value"><span class="schedule-status '+pillClass+'">'+htmlSafe(label)+'</span><b>'+htmlSafe(cash(row.amount))+'</b></div></article>';
 });
 const scheduleHero=loanPlanHero('TOTAL RECEIVED AMOUNT',applied,data.status+' · '+data.verified+' of '+total+' verified',data.verified+'/'+total,[['Principal Amount',data.principal],['Remaining Balance',remaining]],total?100*data.verified/total:0);
 const disclosureHero=loanPlanHero('NET PROCEEDS',data.netProceeds,data.status+' · '+data.name,total+' mos',[['Total Repayment',data.totalRepayment],['Fees & Deductions',data.feeTotal]]);
 const progressSegments=total<=12?data.rows.map(row=>'<span class="'+(row.status==='Paid'?'paid':row.status==='Past Due'?'late':row===next?'next':'')+'"></span>').join(''):'';
 const progress='<section class="loan-plan-card progress-card"><h3>Payment Progress</h3><small>'+htmlSafe(cash(applied)+' paid · '+cash(remaining)+' remaining · '+rate+' add-on')+'</small><div class="loan-plan-meter" role="progressbar" aria-label="Payments verified" aria-valuenow="'+data.verified+'" aria-valuemin="0" aria-valuemax="'+Math.max(total,1)+'"><span style="width:'+(total?Math.round(100*data.verified/total):0)+'%"></span></div>'+(progressSegments?'<div class="loan-plan-segments" aria-hidden="true">'+progressSegments+'</div>':'')+(next?'<small class="loan-plan-next">'+htmlSafe('Next Due: '+stagingDate(next.dueDate)+' · '+cash(nextAmount))+'</small>':'')+'</section>';
 const disclosures=loanPlanFacts('Loan Terms',[['Transaction Date',data.transactionDate],['Principal Amount',cash(data.principal)],['Monthly Add-on Rate',rate],['Duration',countLabel(total,'month')],['First Payment Date',data.firstPaymentDate]])+
 loanPlanFacts('Fees & Net Proceeds',[['Documentary Stamp Tax',cash(data.dst)],['Processing Fee',cash(data.processing)],['Notarial Fee',cash(data.notarial)],['Fees & Deductions (with 1st payment)',cash(data.feeTotal)],['Net Proceeds',cash(data.netProceeds)]])+
 loanPlanFacts('Repayment & Charges',[['Total Repayment Amount',cash(data.totalRepayment)],['Payments Verified',data.verified+' of '+total],['Monthly Late Payment Fee',cash(data.latePaymentFee)],['Monthly Finance Charge',data.penaltyRate+'% of Total Amount Due'],['Loan Status',data.status]]);
 return '<div class="loan-plan" data-active-tab="0" ontouchstart="startLoanPlanSwipe(event)" ontouchend="finishLoanPlanSwipe(event)" ontouchcancel="loanPlanSwipeStart=null" data-card-theme="'+loanPlanTheme+'" data-schedule-subtitle="'+htmlSafe(subtitle)+'"><div class="loan-plan-head"><button type="button" id="loan-plan-back" class="screen-back" onclick="backFromLoanPlan()" aria-label="Go back to previous screen">‹ Back</button><button type="button" class="loan-plan-shuffle" aria-label="Card style: cycle card backgrounds" title="Cycle card backgrounds" onclick="shuffleLoanPlanCards()"><span aria-hidden="true">⤨</span> Card style</button></div><header><h2 id="loan-plan-title" tabindex="-1">Installment Schedule</h2><p id="loan-plan-subtitle">'+htmlSafe(subtitle)+'</p></header><nav class="loan-plan-tabs" role="tablist" aria-label="Loan details" onkeydown="loanPlanTabKey(event)">'+loanPlanTabs.map((key,i)=>'<button type="button" role="tab" id="loan-plan-tab-'+key+'" aria-selected="'+(i===0)+'" tabindex="'+(i===0?0:-1)+'" aria-controls="loan-plan-'+key+'" onclick="selectLoanPlanTab('+i+')">'+loanPlanTabLabels[i]+'</button>').join('')+'</nav><section class="loan-plan-pane" role="tabpanel" aria-labelledby="loan-plan-tab-schedule" id="loan-plan-schedule">'+scheduleHero+progress+'<div class="loan-plan-card loan-plan-amortization"><div class="loan-plan-list-heading"><h3>Amortization Schedule</h3><small>'+data.verified+' of '+total+' verified</small></div>'+expandableRowsHTML('installmentSchedule',schedule,5)+'</div>'+summary+'</section><section class="loan-plan-pane" role="tabpanel" aria-labelledby="loan-plan-tab-disclosure" id="loan-plan-disclosure" hidden>'+disclosureHero+disclosures+summary+'</section><section class="loan-plan-pane" role="tabpanel" aria-labelledby="loan-plan-tab-pace" id="loan-plan-pace" hidden>'+loanPaceHTML(data.rows,localToday())+'</section></div>';
};
