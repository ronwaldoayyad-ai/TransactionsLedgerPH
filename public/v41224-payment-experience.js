function proofCandidateError(candidate){
 if(!candidate)return '';
 if(!candidate.size)return 'This file is empty. Choose a JPG, PNG, WebP or PDF.';
 if(candidate.size>5242880)return 'File exceeds 5 MB. Choose a smaller file.';
 if(!['image/jpeg','image/png','image/webp','application/pdf'].includes(candidate.type))return 'Choose a JPG, PNG, WebP or PDF.';
 return '';
}
// Browser integration: validate replacements before the old picker clears the draft.
function refreshChangeProof(){
 const input=$('#proof');if(!input)return;
 if(!file&&$('#filemeta'))$('#filemeta').textContent='JPG, PNG, WebP or PDF · Max 5 MB';
 let button=$('#changePaymentProof');
 if(!button){button=document.createElement('button');button.id='changePaymentProof';button.type='button';button.className='secondary';button.style.cssText='margin-top:10px;min-height:42px;width:100%';button.onclick=()=>input.click();input.closest('label')?.after(button);if(!button.isConnected)input.parentElement.after(button);}
 button.textContent=preferredLanguage==='Filipino'?'Palitan ang patunay':'Change uploaded image';button.hidden=!file;button.disabled=mobileProofSubmitting;
}
const experiencePick=pick;
pick=async input=>{const error=proofCandidateError(input.files?.[0]);if(error){input.value='';$('#paymentError').textContent=error;refreshChangeProof();return;}const pending=experiencePick(input);refreshChangeProof();try{await pending;}finally{refreshChangeProof();}};
const experienceRestore=restorePaymentDraft;restorePaymentDraft=()=>{experienceRestore();refreshChangeProof();};
const experienceClear=clearPaymentProof;clearPaymentProof=()=>{experienceClear();refreshChangeProof();};
const experienceBusy=setPaymentDraftBusy;setPaymentDraftBusy=busy=>{experienceBusy(busy);refreshChangeProof();};
const experienceRender=render;render=()=>{experienceRender();if(page==='payment')refreshChangeProof();};
refreshChangeProof();

const paidProofReasons=[
 'Receipt shows a different payment date',
 'Previously recorded date was incorrect',
 'Bank or e-wallet timestamp differs from the recorded date',
 'Replacing an unreadable or incomplete proof',
 'Replacing an incorrect proof with the correct receipt',
];
const paidProofReasonOptions='<option value="">Select a reason</option>'+paidProofReasons.map(reason=>'<option>'+reason+'</option>').join('');
const paidProofFields=['paidProofFile','paidProofAmount','paidProofTimestamp','paidProofReference','paidProofReason'];
const paidProofManilaDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'});
function paidValidationMessage(id){
 return '<span class="paid-proof-field-error" id="'+id+'Error" aria-live="polite" hidden></span>';
}

function openBalancePayment(){
 const owner=stagingData?.user?.id,items=new Set(stagingBalanceRows().map(row=>row.id));
 go('payment');
 requestAnimationFrame(()=>{
  if(page!=='payment'||owner!==stagingData?.user?.id||!$('#currentProofPanel'))return;
  showPaymentScreenTab('currentProofPanel');
  const payable=borrowerPayableRecords();
  paymentDueKeys=new Set(payable.filter(row=>items.has(row[4])&&paymentItemSelectable(row)).map(row=>row[3]));
  paymentRows=payable.filter(row=>paymentDueKeys.has(row[3]));
  paymentSelected=new Set(paymentRows.flatMap((row,index)=>items.has(row[4])&&paymentItemSelectable(row)?[index]:[]));
  $('#allocationConfirm').checked=false;
  renderPaymentDates();renderPaymentItems();paymentAllocationChanged();capturePaymentDraft();
 });
}
if(typeof payment==='function'){
const paymentBeforePaidTabs=payment;
payment=()=>{
 const current=paymentBeforePaidTabs();
 const start=current.indexOf('<div class="glass pad payment-card">');
 if(start<0)return current;
 const tabs=paymentScreenTabs();
 const controls=tabs.map(([id,label],index)=>'<button type="button" role="tab" id="payment-tab-'+id+'" aria-controls="'+id+'" aria-selected="'+(index===0)+'" tabindex="'+(index===0?0:-1)+'" onclick="showPaymentScreenTab(\''+id+'\')" onkeydown="paymentScreenTabKey(event)">'+label+'</button>').join('');
 const strip='<div class="payment-screen-tabs" role="tablist" aria-label="My Payment" style="--payment-tab-count:'+tabs.length+'">'+controls+'<span class="payment-screen-tab-track" aria-hidden="true"></span></div>';
 const currentPanel=current.slice(start).replace('<div id="recentPaymentPanel"></div>','').replace('<div id="recentPaymentsPanel"></div>','');
 const paid=stagingData?.retroProofAvailable?'<section id="paidProofPanel" role="tabpanel" aria-labelledby="payment-tab-paidProofPanel" class="glass pad" hidden><h2>Attach proof to paid items</h2><button type="button" id="paidProofMode" class="secondary" onclick="togglePaidProofMode()" hidden>Manage existing proofs</button><p id="paidCoverageStatus" role="status"></p><button id="paidCoverageRetry" type="button" class="secondary" onclick="loadPaidProofCoverage()" hidden>Retry loading paid items</button><div class="payment-step" id="paidProofDueHeading"><span>1</span><h2>Select due dates</h2></div><div id="paidProofDueSummary" class="invoice-date-summary"><div id="paidProofSelectedDates" class="invoice-date-current"></div><button type="button" id="paidProofDateToggle" class="invoice-date-expand due-select-beacon" onclick="togglePaidProofDates()" aria-expanded="false" aria-controls="paidProofDue" aria-label="Show applicable paid due dates"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="4"/><path d="M8 3v4m8-4v4M4 10h16m-11 4 3 3 3-3"/></svg></button></div><div id="paidProofDue" class="invoice-date-grid" role="group" aria-label="Paid items due dates" hidden></div><div class="payment-step"><span id="paidProofChooseStep">2</span><h2>Choose transactions</h2></div><div id="paidProofItems"></div><p id="paidProofTotal" role="status"></p><label class="checkrow"><input id="paidProofConfirm" type="checkbox" onchange="confirmPaidAllocation(this.checked)"> Confirm Allocation</label><fieldset id="paidProofDetails" hidden disabled><div class="payment-step"><span id="paidProofUploadStep">3</span><h2>Upload proof of payment</h2></div><button type="button" class="upload paid-proof-upload" id="paidProofUploadButton" onclick="document.getElementById(&quot;paidProofFile&quot;).click()" aria-describedby="paidProofFileError"><strong id="paidProofUploadTitle">Tap to upload proof</strong><small id="paidProofFileName">JPG, PNG, WebP or PDF · Max 5 MB</small></button><input id="paidProofFile" type="file" aria-label="Proof file" accept="image/jpeg,image/png,image/webp,application/pdf" onchange="scanPaidProof(this)" required aria-describedby="paidProofFileName paidProofFileError" hidden>'+paidValidationMessage('paidProofFile')+'<section id="paidProofReview" hidden><div class="payment-step"><span id="paidProofReviewStep">4</span><h2>Verify receipt details</h2></div><label class="checkrow" id="paidProofManualCheck" hidden><input id="paidProofManualVerified" type="checkbox" onchange="setPaidProofManualConfirmation(this.checked)"> I checked that this file shows a completed funds transfer or payment.</label><p class="paid-proof-field-error" id="paidProofManualError" role="status" hidden></p><label class="field">Amount Paid<input id="paidProofAmount" inputmode="decimal" oninput="changePaidReceipt(this)" required aria-describedby="paidProofAmountError"></label>'+paidValidationMessage('paidProofAmount')+'<label class="field">Transaction Date and Time<input id="paidProofTimestamp" type="datetime-local" step="1" oninput="changePaidReceipt(this)" required aria-describedby="paidProofDatePreview paidProofTimestampError"></label>'+paidValidationMessage('paidProofTimestamp')+'<p class="muted" id="paidProofDatePreview"></p><label class="field">Reference Number<input id="paidProofReference" maxlength="80" oninput="changePaidReceipt(this)" required aria-describedby="paidProofReferenceError"></label>'+paidValidationMessage('paidProofReference')+'<div id="paidProofReasonField" hidden><label class="field">Reason for changing Date Paid or replacing proof<select id="paidProofReason" onchange="changePaidReceipt(this)" aria-describedby="paidProofReasonError">'+paidProofReasonOptions+'</select></label>'+paidValidationMessage('paidProofReason')+'</div></section></fieldset><p id="paidProofStatus" role="status"></p><p id="paidProofError" role="alert"></p><button type="button" class="primary payment-submit" id="paidProofSubmit" onclick="submitPaidProof()">Submit Proof of Payment</button><div id="paidProofDocuments"></div><div id="paidProofArchive"></div></section>':'';
 return current.slice(0,start)+strip+'<div id="currentProofPanel" role="tabpanel" aria-labelledby="payment-tab-currentProofPanel">'+currentPanel+'</div>'+paid+'<section id="recentProofPanel" role="tabpanel" aria-labelledby="payment-tab-recentProofPanel" class="glass pad payment-card" hidden><div id="recentPaymentPanel"></div><div id="recentPaymentsPanel"></div></section>';
};
}
function paymentScreenTabs(){
 return [['currentProofPanel','Current Dues'],...(stagingData?.retroProofAvailable?[['paidProofPanel','Paid Dues']]:[]),['recentProofPanel','Recent Payments']];
}
let paidProofSelection=new Set(),paidProofOwner=null,paymentScreenTab='currentProofPanel';
let paidDueDates=new Set(),paidProofConfirmed=false,paidProofDatesExpanded=false,paidProofDatesShown=6;
function togglePaidProofDates(){
 paidProofDatesExpanded=!paidProofDatesExpanded;
 renderPaidProofItems();
}
let paidProofCoverage=null,paidProofCoverageRequest=null,paidProofCoverageError='',paidProofCoverageAt=0,paidProofReplacement=false;
let paidProofLastReview=null;
let paymentSwipe=null;
function togglePaidProofMode(){
 paidProofReplacement=!paidProofReplacement;
 paidProofSelection.clear();paidDueDates.clear();paidProofDraft={};paidProofConfirmed=false;
 $('#paidProofFile').value='';
 renderPaidProofItems();
}
async function loadPaidProofCoverage(){
 const owner=paidProofOwner;
 if(!owner||paidProofCoverageRequest)return;
 const request={};paidProofCoverageRequest=request;paidProofCoverageError='';
 if($('#paidProofPanel'))renderPaidProofItems();
 try{
  const {coveredIds}=await mobileCall('paid-proof-coverage',{});
  if(request===paidProofCoverageRequest&&owner===stagingData?.user.id){paidProofCoverage=new Set(coveredIds);paidProofCoverageAt=Date.now();}
 }catch{
  if(request===paidProofCoverageRequest)paidProofCoverageError='Could not check which paid items already have proof.';
 }finally{
  if(request===paidProofCoverageRequest){
   paidProofCoverageRequest=null;
   if($('#paidProofPanel'))renderPaidProofItems();
  }
 }
}
let paidProofDraft={},paidProofSaved=null,paidProofWorking=false;
function invalidatePaidAllocation(){
 paidProofConfirmed=false;paidProofDraft.review=null;paidProofDraft.inspection=null;paidProofDraft.key=null;paidProofDraft.error='';
}
function paidProofRows(){
 if(!paidProofCoverage)return [];
 return stagingRows().filter(row=>row.status==='paid'&&TransactionGroups.transactionGroup(row)!=='adjustments'&&
  paidProofCoverage.has(row.id)===paidProofReplacement);
}
function togglePaidDue(date){
 const matching=paidProofRows().filter(row=>row.dueDate===date);
 if(paidDueDates.has(date)){
  paidDueDates.delete(date);matching.forEach(row=>paidProofSelection.delete(row.id));
 }else{
  const additions=matching.filter(row=>!paidProofSelection.has(row.id));
  if(paidProofSelection.size+additions.length>100){toast('A proof can cover up to 100 selected items. Unselect items before adding this date.');return;}
  paidDueDates.add(date);additions.forEach(row=>paidProofSelection.add(row.id));
 }
 invalidatePaidAllocation();
 renderPaidProofItems();
}
if(typeof window!=='undefined')window.addEventListener('loanledger-screen-rendered',()=>{
 if(page!=='payment'){paymentScreenTab='currentProofPanel';return;}
 if($('#currentProofPanel'))showPaymentScreenTab(paymentScreenTab);
});
function showPaymentScreenTab(id){
 const tabs=paymentScreenTabs();
 if(!tabs.some(([panel])=>panel===id))id='currentProofPanel';
 if(!$('#'+id))return;
 const entered=id!==paymentScreenTab;
 paymentScreenTab=id;
 tabs.forEach(([panel],index)=>{
  $('#'+panel).hidden=panel!==id;
  const button=$('#payment-tab-'+panel);
  button.setAttribute('aria-selected',String(panel===id));
  button.tabIndex=panel===id?0:-1;
  if(panel===id)button.parentElement.style.setProperty('--payment-tab-index',index);
 });
 if(id==='paidProofPanel'){
  if(paidProofOwner!==stagingData?.user.id){
   paidProofOwner=stagingData?.user.id;paidProofSelection.clear();paidDueDates.clear();paidProofConfirmed=false;paidProofDraft={};paidProofSaved=null;paidProofWorking=false;
   paidProofCoverage=null;paidProofCoverageAt=0;paidProofLastReview=null;paidProofCoverageRequest=null;paidProofCoverageError='';paidProofReplacement=false;paidProofDatesExpanded=false;paidProofDatesShown=6;
  }
  renderPaidProofItems();
  if((entered&&Date.now()-paidProofCoverageAt>=120000)||(!paidProofCoverage&&!paidProofCoverageError))void loadPaidProofCoverage();
 }
}
function paymentScreenTabKey(event){
 const tabs=paymentScreenTabs(),index=tabs.findIndex(([id])=>'payment-tab-'+id===event.currentTarget.id);
 const next={ArrowLeft:(index+tabs.length-1)%tabs.length,ArrowRight:(index+1)%tabs.length,Home:0,End:tabs.length-1}[event.key];
 if(next===undefined)return;
 event.preventDefault();
 const [id]=tabs[next];showPaymentScreenTab(id);$('#payment-tab-'+id).focus();
}
if(typeof document!=='undefined'){
document.addEventListener('touchstart',event=>{
 paymentSwipe=null;
 if(page!=='payment'||event.touches.length!==1||!event.target.closest('.payment-screen-tabs,#currentProofPanel,#paidProofPanel,#recentProofPanel')||
  event.target.closest('input,select,textarea,button,label,summary,a,[contenteditable],iframe'))return;
 const touch=event.touches[0];
 paymentSwipe={x:touch.clientX,y:touch.clientY,id:touch.identifier,tab:paymentScreenTab};
},{passive:true});
document.addEventListener('touchcancel',()=>{paymentSwipe=null;},{passive:true});
document.addEventListener('touchend',event=>{
 const start=paymentSwipe;paymentSwipe=null;
 if(!start||page!=='payment'||start.tab!==paymentScreenTab||event.touches.length)return;
 const touch=Array.from(event.changedTouches).find(item=>item.identifier===start.id);
 if(!touch)return;
 const x=touch.clientX-start.x,y=touch.clientY-start.y;
 if(Math.abs(x)<55||Math.abs(x)<Math.abs(y)*1.5)return;
 const tabs=paymentScreenTabs(),index=tabs.findIndex(([id])=>id===start.tab);
 const next=tabs[index+(x<0?1:-1)];
 if(next)showPaymentScreenTab(next[0]);
},{passive:true});
}
function renderPaidProofItems(){
 const rows=paidProofRows(),dateHost=$('#paidProofDue'),focusedDate=document.activeElement?.dataset.paidDue;
 const eligibleDates=[...new Set(rows.map(row=>row.dueDate).filter(Boolean))].sort().reverse();
 paidDueDates=new Set([...paidDueDates].filter(date=>eligibleDates.includes(date)));
 dateHost.replaceChildren();
 dateHost.hidden=paidProofReplacement||!paidProofDatesExpanded;
 $('#paidProofDueSummary').hidden=paidProofReplacement;
 const picked=[...paidDueDates].sort(),dateToggle=$('#paidProofDateToggle');
 $('#paidProofSelectedDates').textContent=picked.length?picked.slice(0,2).map(stagingDate).join(' · ')+(picked.length>2?' · +'+(picked.length-2)+' more':''):'Select one or more due dates';
 dateToggle.disabled=!eligibleDates.length||paidProofWorking;
 dateToggle.setAttribute('aria-expanded',String(paidProofDatesExpanded));
 dateToggle.setAttribute('aria-label',paidProofDatesExpanded?'Hide paid due dates':'Show applicable paid due dates');
 dateToggle.classList.toggle('needs-selection',!picked.length&&!paidProofDatesExpanded&&eligibleDates.length>0);
 $('#paidProofDueHeading').hidden=paidProofReplacement;
 $('#paidProofChooseStep').textContent=paidProofReplacement?'1':'2';
 $('#paidProofUploadStep').textContent=paidProofReplacement?'2':'3';
 $('#paidProofReviewStep').textContent=paidProofReplacement?'3':'4';
 const mode=$('#paidProofMode');
 mode.hidden=!paidProofCoverage?.size&&!paidProofReplacement;
 mode.disabled=paidProofWorking;
 mode.textContent=paidProofReplacement?'Back to items without proof':'Manage existing proofs';
 $('#paidCoverageStatus').textContent=paidProofCoverageError||(!paidProofCoverage?'Checking which paid items already have proof…':'');
 $('#paidCoverageRetry').hidden=!paidProofCoverageError;
 for(const date of paidProofReplacement?[]:eligibleDates.slice(0,paidProofDatesShown)){
  const day=new Date(date+'T00:00:00'),button=document.createElement('button');
  button.type='button';button.className='due-pill';button.dataset.paidDue=date;button.setAttribute('aria-label',stagingDate(date));
  const month=document.createElement('small'),number=document.createElement('b');
  month.textContent=day.toLocaleString('en',{month:'short'})+' '+day.getFullYear();number.textContent=day.getDate();
  button.append(month,number);
  button.classList.toggle('active',paidDueDates.has(date));button.setAttribute('aria-pressed',String(paidDueDates.has(date)));
  button.disabled=paidProofWorking;button.onclick=()=>togglePaidDue(date);dateHost.append(button);
  if(date===focusedDate)button.focus({preventScroll:true});
 }
 if(!paidProofReplacement&&eligibleDates.length>paidProofDatesShown){
  const more=document.createElement('button');more.type='button';more.className='date-show-more';
  more.textContent='Show '+Math.min(6,eligibleDates.length-paidProofDatesShown)+' more due dates ＋';
  more.disabled=paidProofWorking;more.onclick=()=>{const first=eligibleDates[paidProofDatesShown];paidProofDatesShown+=6;renderPaidProofItems();dateHost.querySelector('[data-paid-due="'+first+'"]')?.focus();};dateHost.append(more);
 }
 const visible=paidProofReplacement?rows:rows.filter(row=>paidDueDates.has(row.dueDate));
 const host=$('#paidProofItems');
 host.replaceChildren();
 if(!visible.length&&paidProofCoverage)host.textContent=paidProofReplacement?'No paid items with proof.':!eligibleDates.length?'No paid due dates with items awaiting proof.':'Select one or more due dates.';
 for(const row of visible){
  const label=document.createElement('label');label.className='checkrow';label.style.minHeight='44px';
  const box=document.createElement('input');box.type='checkbox';box.disabled=paidProofWorking;box.checked=paidProofSelection.has(row.id);
  box.onchange=()=>{if(!box.checked)paidProofSelection.delete(row.id);else if(paidProofSelection.size<100)paidProofSelection.add(row.id);else box.checked=false;invalidatePaidAllocation();updatePaidProofTotal(rows);};
  const title=document.createElement('span');title.textContent=row.description+' · '+cash(row.originalAmount??row.amount)+' · Due '+stagingDate(row.dueDate)+' · Paid '+stagingDate(row.datePaid);
  label.append(box,title);host.append(label);
 }
 updatePaidProofTotal(rows);
}
function updatePaidProofTotal(rows){
 const selected=rows.filter(row=>paidProofSelection.has(row.id));
 if(selected.length!==paidProofSelection.size)invalidatePaidAllocation();
 paidProofSelection=new Set(selected.map(row=>row.id));
 const cents=selected.reduce((sum,row)=>sum+Math.round(Number(row.originalAmount??row.amount)*100),0);
 $('#paidProofTotal').textContent=selected.length+' selected · Selected Payment Total '+cash(cents/100);
 const confirm=$('#paidProofConfirm');
 confirm.checked=paidProofConfirmed&&selected.length>0;
 confirm.disabled=!selected.length||paidProofWorking;
 renderPaidProofDetails();
}


function paidReceiptNeedsReason(draft){
 return !!draft.review&&(draft.review.originals.length>0||draft.review.rows.some(row=>row.current_proof||(draft.paidProofTimestamp&&row.paid_date&&row.paid_date!==draft.paidProofTimestamp.slice(0,10))));
}
function paidProofFieldErrors(draft){
 const timestamp=draft.paidProofTimestamp||'';
 const instant=new Date(timestamp+'Z');
 const validDate=/^(?!0000)\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?$/.test(timestamp)&&
  Number.isFinite(+instant)&&instant.toISOString().startsWith(timestamp);
 return {
  paidProofFile:draft.fileError||(!draft.file?'Choose a proof file.':''),
  paidProofAmount:/^\d{1,10}(?:\.\d{1,2})?$/.test(draft.paidProofAmount||'')&&Number(draft.paidProofAmount)>0?'':'Enter a positive amount with up to two decimal places.',
  paidProofTimestamp:!validDate?'Enter the transaction date and time shown on your receipt.':timestamp.slice(0,10)>paidProofManilaDate.format()?'Date Paid cannot be in the future.':'',
  paidProofReference:draft.paidProofReference?.trim()?'':'Enter the reference number shown on your receipt.',
  paidProofReason:paidReceiptNeedsReason(draft)&&!paidProofReasons.includes(draft.paidProofReason)?'Select a reason.':'',
 };
}
function renderPaidProofDetails(){
 if(!$('#paidProofDetails'))return;
 const draft=paidProofDraft;
 for(const id of ['paidProofAmount','paidProofTimestamp','paidProofReference','paidProofReason']){
  const input=$('#'+id),value=draft[id]||'';if(input.value!==value)input.value=value;
 }
 $('#paidProofDetails').hidden=!paidProofConfirmed;
 $('#paidProofDetails').disabled=!paidProofConfirmed||!draft.review||paidProofWorking;
 $('#paidProofReview').hidden=!draft.file;
 $('#paidProofManualCheck').hidden=draft.fileClassification!=='inconclusive';
 const manual=$('#paidProofManualVerified');
 manual.checked=!!draft.manualVerified;
 const needsManual=draft.fileClassification==='inconclusive'&&!draft.manualVerified;
 $('#paidProofManualError').textContent=draft.validate&&needsManual?'Confirm the file shows a completed payment before submitting.':'';
 $('#paidProofManualError').hidden=!draft.validate||!needsManual;
 const needsReason=paidReceiptNeedsReason(draft);
 $('#paidProofReasonField').hidden=!needsReason;
 $('#paidProofReason').required=needsReason;
 const errors=paidProofFieldErrors(draft);
 for(const id of paidProofFields){
  const input=$('#'+(id==='paidProofFile'?'paidProofUploadButton':id)),message=$('#'+id+'Error');
  const error=!input.closest('[hidden]')&&(draft.validate||draft.touched?.has(id))?errors[id]:'';
  input.setAttribute('aria-invalid',String(!!error));
  message.textContent=error||'';message.hidden=!error;
 }
 $('#paidProofUploadTitle').textContent=draft.file?'Change uploaded proof':'Tap to upload proof';
 $('#paidProofFileName').textContent=draft.file?.name||'JPG, PNG, WebP or PDF · Max 5 MB';
 $('#paidProofDatePreview').textContent=draft.paidProofTimestamp?'Date Paid will be set to '+stagingDate(draft.paidProofTimestamp.slice(0,10))+' for the selected items.':'Confirm the date read from the receipt, or enter it manually.';
 $('#paidProofError').textContent=draft.error||'';
 $('#paidProofStatus').textContent=draft.scanning?'Reading your receipt…':paidProofWorking?'Working…':paidProofConfirmed&&!draft.review?'Checking the selected items…':draft.notice||'';
 $('#paidProofSubmit').hidden=!paidProofConfirmed;
 $('#paidProofSubmit').disabled=!paidProofConfirmed||!draft.review||draft.scanning||paidProofWorking;
 renderPaidProofDocuments();
 renderPaidProofArchive();
}
async function confirmPaidAllocation(confirmed){
 invalidatePaidAllocation();paidProofConfirmed=confirmed;
 const draft=paidProofDraft,owner=paidProofOwner,itemIds=[...paidProofSelection].sort(),request={};
 draft.inspection=request;
 renderPaidProofDetails();
 if(!confirmed||!itemIds.length)return;
 try{
  const signature=itemIds.join('\n');
  const cached=paidProofLastReview;
  const review=cached?.signature===signature&&Date.now()-cached.at<30000?cached.review:await mobileCall('paid-proof-inspect',{itemIds});
  if(draft!==paidProofDraft||owner!==stagingData?.user.id||draft.inspection!==request||!paidProofConfirmed||itemIds.join('\n')!==[...paidProofSelection].sort().join('\n'))return;
  draft.review=review;
  if(cached?.review!==review)paidProofLastReview={signature,review,at:Date.now()};
 }catch(error){if(draft.inspection===request){paidProofConfirmed=false;draft.error=error.message;}}
 if($('#paidProofPanel'))updatePaidProofTotal(paidProofRows());
}
function setPaidProofManualConfirmation(checked){
 paidProofDraft.manualVerified=checked;
 renderPaidProofDetails();
}
function changePaidReceipt(input){
 (paidProofDraft.touched??=new Set()).add(input.id);
 paidProofDraft[input.id]=input.value;paidProofDraft.key=null;
 if(input.id!=='paidProofReason'&&paidProofDraft.scanning)paidProofDraft.manual=true;
 renderPaidProofDetails();
}
async function scanPaidProof(input){
 const candidate=input.files?.[0],draft=paidProofDraft;
 draft.file=null;draft.key=null;draft.error='';draft.notice='';draft.fileClassification=null;draft.manualVerified=false;draft.manual=false;draft.validate=false;draft.touched=new Set(['paidProofFile']);
 draft.scannedTimestamp='';draft.paidProofTimestamp='';draft.paidProofAmount='';draft.paidProofReference='';
 const error=proofCandidateError(candidate);
 if(error||!candidate){input.value='';draft.scanning=false;draft.fileError=error;renderPaidProofDetails();return;}
 draft.fileError='';draft.file=candidate;draft.scanning=true;renderPaidProofDetails();
 try{
  const details=await mobileCall('paid-proof-scan',{file:candidate,key:crypto.randomUUID()});
  if(draft!==paidProofDraft||draft.file!==candidate)return;
  if(details.classification==='invalid'){
   draft.file=null;draft.fileError='This file appears to show a bill, a pending transaction, or a failed transfer. Upload confirmation of a completed payment.';input.value='';
   return;
  }
  draft.fileClassification=details.classification==='receipt'?'receipt':'inconclusive';
  if(!draft.manual){
   draft.scannedTimestamp=details.timestamp;draft.paidProofTimestamp=details.timestamp;
   draft.paidProofAmount=details.amount;draft.paidProofReference=details.reference;
  }
  draft.notice=draft.fileClassification==='receipt'?'Review the scanned receipt details. Enter any missing values manually.':'The file could not be confirmed by OCR. Check that it shows a completed payment and enter any missing details.';
 }catch(error){
  if(draft===paidProofDraft&&draft.file===candidate){
   draft.file=null;draft.fileError=error.message||'This file could not be read. Choose another proof.';input.value='';
  }
 }finally{
  if(draft===paidProofDraft&&(draft.file===candidate||!draft.file)){
   draft.scanning=false;renderPaidProofDetails();
  }
 }
}

async function submitPaidProof(){
 const draft=paidProofDraft,owner=paidProofOwner;
 if(!paidProofConfirmed||!draft.review||draft.scanning||paidProofWorking)return;
 if(draft.file&&draft.fileClassification==='inconclusive'&&!draft.manualVerified){
  draft.validate=true;renderPaidProofDetails();$('#paidProofManualVerified').focus();return;
 }
 const errors=paidProofFieldErrors(draft),first=paidProofFields.find(id=>errors[id]);
 if(first){draft.validate=true;renderPaidProofDetails();$('#'+(first==='paidProofFile'?'paidProofUploadButton':first)).focus();return;}
 paidProofWorking=true;draft.error='';draft.key||=crypto.randomUUID();
 const itemIds=[...paidProofSelection].sort(),file=draft.file;
 renderPaidProofItems();
 let result;
 try{
  result=await mobileCall('paid-proof-submit',{key:draft.key,itemIds,file,timestamp:draft.paidProofTimestamp,
   newProofOnly:!paidProofReplacement,source:draft.scannedTimestamp===draft.paidProofTimestamp?'extracted':'manual',
   reason:draft.paidProofReason||'',receipt:{amount:draft.paidProofAmount,reference:draft.paidProofReference.trim()},
   expected:draft.review.rows.map(({id,paid_date,current_proof})=>({id,paid_date,current_proof}))});
 }catch(error){if(draft===paidProofDraft){draft.error=error.message;paidProofLastReview=null;}}
 finally{if(draft===paidProofDraft)paidProofWorking=false;}
 if(draft!==paidProofDraft||owner!==stagingData?.user.id)return;
 if(!result){if($('#paidProofPanel'))renderPaidProofItems();return;}
 paidProofLastReview=null;
 itemIds.forEach(id=>paidProofCoverage?.add(id));
 paidProofConfirmed=false;paidProofSelection.clear();paidDueDates.clear();
 paidProofDraft={notice:'Proof of payment submitted. Date Paid updated to '+stagingDate(result.paidDate)+'.'};
 const details=result.receipt;
 const receiptNumber='RP-'+result.id;
 const submittedAt=new Date().toISOString();
 const record={id:result.id,retroactive:true,amount:details.amount,reference:details.reference,receiptNumber,paidDate:result.paidDate,submittedAt,allocations:details.items};
 const receipt={number:receiptNumber,issuedAt:submittedAt,borrower:stagingData.user.name,account:borrowerAccountNumber(),amount:details.amount,paidDate:stagingDate(result.paidDate),reference:details.reference,proofName:file.name,entryMode:'submitted',allocationsKnown:true,items:details.items.map((item,index)=>({title:item.description,transactionDate:stagingRows().find(row=>row.id===itemIds[index])?.txnDate||'',dueDate:stagingDate(item.dueDate),amount:item.amount})),notes:'Receipt attached to already-paid transactions.',status:'Recorded'};
 const model=paymentConfirmationModel(record);
 const [ack,image]=await Promise.allSettled([Promise.resolve().then(()=>acknowledgementPdf(receipt)),paymentConfirmationImage(model)]);
 if(owner!==stagingData?.user.id)return;
 paidProofSaved={owner,record,documents:[
  ['Payment Proof',()=>({blob:file,name:file.name})],
  ['Acknowledgement Receipt',()=>({blob:ack.status==='fulfilled'?ack.value:acknowledgementPdf(receipt),name:receiptNumber+'.pdf'})],
  ['Payment Confirmation',async()=>({blob:image.status==='fulfilled'?image.value:await paymentConfirmationImage(model),name:'Payment-confirmation-'+receiptNumber+'.png'})],
 ]};
 if($('#paidProofPanel')){$('#paidProofFile').value='';renderPaidProofItems();}
 if(page==='payment'&&paymentScreenTab==='paidProofPanel')await showPaymentConfirmation(record,owner,null,image.status==='fulfilled'?image.value:null);
}
function renderPaidProofArchive(){
 const host=$('#paidProofArchive'),review=paidProofDraft.review;
 if(!host)return;
 if(!review){host.replaceChildren();delete host.dataset.signature;return;}
 const ids=[...paidProofSelection].sort();
 const proofs=[...review.originals.map(proof=>({...proof,original:true})),...review.history];
 const signature=ids.join('|')+';'+proofs.map(p=>p.id).join('|');
 if(host.dataset.signature===signature)return;
 host.dataset.signature=signature;host.replaceChildren();
 if(!proofs.length)return;
 const title=document.createElement('h3');title.textContent='Previous proofs for selected items';host.append(title);
 for(const proof of proofs){
  const block=document.createElement('div'),label=document.createElement('p');label.textContent=proof.name||'Existing payment proof';block.append(label);
  const entries=[['Payment Proof',async()=>{
   const {url}=await mobileCall('paid-proof-open',{id:proof.id,itemIds:ids,original:proof.original===true});
   const response=await fetch(url);if(!response.ok)throw Error('Proof file unavailable.');
   return {blob:await response.blob(),name:proof.name||'payment-proof'};
  }]];
  const details=proof.receipt_details;
  if(details?.timestamp&&details.amount&&Array.isArray(details.items)){
   const receiptNumber='RP-'+proof.id,paidDate=details.timestamp.slice(0,10);
   entries.push(['Acknowledgement Receipt',()=>({name:receiptNumber+'.pdf',blob:acknowledgementPdf({
    number:receiptNumber,issuedAt:proof.created_at,borrower:stagingData.user.name,account:borrowerAccountNumber(),amount:details.amount,paidDate:stagingDate(paidDate),reference:details.reference,proofName:proof.name,entryMode:'submitted',allocationsKnown:true,items:details.items.map(item=>({title:item.description,dueDate:stagingDate(item.dueDate),amount:item.amount})),notes:'Receipt attached to already-paid transactions.',status:'Recorded'
   })})],['Payment Confirmation',async()=>({name:'Payment-confirmation-'+receiptNumber+'.png',blob:await paymentConfirmationImage(paymentConfirmationModel({id:proof.id,retroactive:true,amount:details.amount,reference:details.reference,receiptNumber,paidDate,submittedAt:proof.created_at,allocations:details.items}))})]);
  }
  appendPaidProofDocuments(block,entries);host.append(block);
 }
}
function appendPaidProofDocuments(host,entries){
 for(const [title,loadFile] of entries){
  const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent=title;
  button.onclick=()=>chooseBorrowerDocument(title,loadFile,{preview:true});host.append(button);
 }
}
function renderPaidProofDocuments(){
 const host=$('#paidProofDocuments');
 if(!host||!paidProofSaved||paidProofSaved.owner!==stagingData?.user.id||host.dataset.proofId===paidProofSaved.record.id)return;
 host.dataset.proofId=paidProofSaved.record.id;
 host.replaceChildren();
 appendPaidProofDocuments(host,paidProofSaved.documents);
}

if(typeof document!=='undefined'&&document.head){
 const tabStyle=document.createElement('style');
 tabStyle.textContent=`
.payment-screen-tabs{--payment-tab-index:0;--payment-tab-ink:#28674f;--payment-tab-rail:#dce2e8;position:relative;display:grid;grid-template-columns:repeat(var(--payment-tab-count),minmax(0,1fr));padding:8px 12px 12px;margin:0 0 12px;border-radius:22px 22px 0 0;background:var(--surface,#fff)}
.payment-screen-tabs [role=tab]{appearance:none;min-width:0;min-height:52px;border:0;border-radius:8px;background:none;color:var(--muted,#5a6472);padding:6px 3px;font:700 clamp(11px,3.1vw,16px)/1.2 system-ui;text-wrap:balance;cursor:pointer}
.payment-screen-tabs [role=tab][aria-selected=true]{color:var(--payment-tab-ink)}
.payment-screen-tabs [role=tab]:focus-visible{outline:2px solid var(--payment-tab-ink);outline-offset:-3px}
.payment-screen-tab-track{position:absolute;inset:auto 12px 7px;height:4px;border-radius:6px;background:var(--payment-tab-rail);pointer-events:none}
.payment-screen-tab-track::after{content:'';display:block;width:calc(100% / var(--payment-tab-count));height:100%;border-radius:inherit;background:var(--payment-tab-ink);transform:translateX(calc(100% * var(--payment-tab-index)));transition:transform .2s ease}
#currentProofPanel,#paidProofPanel,#recentProofPanel,.payment-screen-tabs{touch-action:pan-y pinch-zoom}
#paidProofPanel [hidden]{display:none!important}
#paidProofDetails{box-sizing:border-box;min-width:0;width:100%;margin:14px 0;padding:14px;border:1px solid var(--line,#dce5ef);border-radius:18px}
#paidProofDetails .field{min-width:0}
#paidProofDetails :is(input,select){display:block;box-sizing:border-box;min-width:0;width:100%;max-width:100%;font-size:16px}
#paidProofTimestamp::-webkit-date-and-time-value{text-align:left;min-width:0}
#paidProofDetails [aria-invalid=true]{border-color:#be354e}
.paid-proof-field-error{display:block;margin-top:5px;color:#b32541;font-size:.85rem}
body.dark .paid-proof-field-error{color:#ff98ab}
#paidProofDueSummary{margin-bottom:10px}
#paidProofDue{margin-bottom:14px}
#paidProofDetails .paid-proof-upload{display:grid;width:100%;color:inherit;font:inherit}
.recent-payment-month{min-width:0}
.recent-payment-month summary{cursor:pointer;font-weight:700;padding:12px 10px;min-height:44px}
body.dark .payment-screen-tabs{--payment-tab-ink:#85d6af;--payment-tab-rail:#3d5063}
@media(prefers-reduced-motion:reduce){.payment-screen-tab-track::after{transition:none}}
`;
 document.head.append(tabStyle);
}
