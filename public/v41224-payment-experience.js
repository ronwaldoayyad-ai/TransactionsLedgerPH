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
 const paid=stagingData?.retroProofAvailable?'<section id="paidProofPanel" role="tabpanel" aria-labelledby="payment-tab-paidProofPanel" class="glass pad" hidden><h2>Attach proof to paid items</h2><div class="payment-step"><span>1</span><h2>Select due dates</h2></div><div id="paidProofDue" class="filter" role="group" aria-label="Paid items due dates" style="flex-wrap:wrap"></div><div class="payment-step"><span>2</span><h2>Choose transactions</h2></div><div id="paidProofItems"></div><p id="paidProofTotal" role="status"></p><label class="checkrow"><input id="paidProofConfirm" type="checkbox" onchange="confirmPaidAllocation(this.checked)"> Confirm Allocation</label><fieldset id="paidProofDetails" disabled><div class="payment-step"><span>3</span><h2>Upload proof of payment</h2></div><label class="field">Proof file<input id="paidProofFile" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onchange="scanPaidProof(this)"></label><p class="muted" id="paidProofFileName"></p><div class="payment-step"><span>4</span><h2>Verify receipt details</h2></div><label class="field">Amount Paid<input id="paidProofAmount" inputmode="decimal" oninput="changePaidReceipt(this)"></label><label class="field">Transaction Date and Time<input id="paidProofTimestamp" type="datetime-local" step="1" oninput="changePaidReceipt(this)"></label><p class="muted" id="paidProofDatePreview"></p><label class="field">Reference Number<input id="paidProofReference" maxlength="80" oninput="changePaidReceipt(this)"></label><label class="field" id="paidProofReasonField" hidden>Reason for changing Date Paid or replacing proof<textarea id="paidProofReason" maxlength="2000" oninput="changePaidReceipt(this)"></textarea></label></fieldset><p id="paidProofStatus" role="status"></p><p id="paidProofError" role="alert"></p><button type="button" class="primary payment-submit" id="paidProofSubmit" onclick="submitPaidProof()">Submit Proof of Payment</button><div id="paidProofDocuments"></div><div id="paidProofArchive"></div></section>':'';
 return current.slice(0,start)+strip+'<div id="currentProofPanel" role="tabpanel" aria-labelledby="payment-tab-currentProofPanel">'+currentPanel+'</div>'+paid+'<section id="recentProofPanel" role="tabpanel" aria-labelledby="payment-tab-recentProofPanel" class="glass pad payment-card" hidden><div id="recentPaymentPanel"></div><div id="recentPaymentsPanel"></div></section>';
};
}
function paymentScreenTabs(){
 return [['currentProofPanel','Current Dues'],...(stagingData?.retroProofAvailable?[['paidProofPanel','Paid Dues']]:[]),['recentProofPanel','Recent Payments']];
}
let paidProofSelection=new Set(),paidProofOwner=null,paymentScreenTab='currentProofPanel';
let paidDueDates=new Set(),paidProofConfirmed=false;
let paidProofDraft={},paidProofSaved=null,paidProofWorking=false;
function invalidatePaidAllocation(){
 paidProofConfirmed=false;paidProofDraft.review=null;paidProofDraft.inspection=null;paidProofDraft.key=null;paidProofDraft.error='';
}
function paidProofRows(){return stagingRows().filter(row=>row.status==='paid'&&TransactionGroups.transactionGroup(row)!=='adjustments');}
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
  }
  renderPaidProofItems();
 }
}
function paymentScreenTabKey(event){
 const tabs=paymentScreenTabs(),index=tabs.findIndex(([id])=>'payment-tab-'+id===event.currentTarget.id);
 const next={ArrowLeft:(index+tabs.length-1)%tabs.length,ArrowRight:(index+1)%tabs.length,Home:0,End:tabs.length-1}[event.key];
 if(next===undefined)return;
 event.preventDefault();
 const [id]=tabs[next];showPaymentScreenTab(id);$('#payment-tab-'+id).focus();
}
function renderPaidProofItems(){
 const rows=paidProofRows(),dateHost=$('#paidProofDue'),focusedDate=document.activeElement?.dataset.paidDue;
 dateHost.replaceChildren();
 for(const date of [...new Set(rows.map(row=>row.dueDate).filter(Boolean))].sort().reverse()){
  const button=document.createElement('button');button.type='button';button.textContent=stagingDate(date);button.dataset.paidDue=date;
  button.classList.toggle('sel',paidDueDates.has(date));button.setAttribute('aria-pressed',String(paidDueDates.has(date)));
  button.disabled=paidProofWorking;button.onclick=()=>togglePaidDue(date);dateHost.append(button);
  if(date===focusedDate)button.focus({preventScroll:true});
 }
 const visible=rows.filter(row=>paidDueDates.has(row.dueDate));
 const host=$('#paidProofItems');
 host.replaceChildren();
 if(!visible.length)host.textContent=!rows.length?'No paid transactions.':paidDueDates.size?'No matching paid transactions.':'Select one or more due dates.';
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
function paidProofReady(draft){
 return paidProofConfirmed&&draft.review&&draft.file&&!draft.scanning&&!paidProofWorking&&
  /^\d{1,10}(?:\.\d{1,2})?$/.test(draft.paidProofAmount||'')&&Number(draft.paidProofAmount)>0&&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?$/.test(draft.paidProofTimestamp||'')&&
  !!draft.paidProofReference?.trim()&&(!paidReceiptNeedsReason(draft)||!!draft.paidProofReason?.trim());
}
function renderPaidProofDetails(){
 if(!$('#paidProofDetails'))return;
 const draft=paidProofDraft;
 for(const id of ['paidProofAmount','paidProofTimestamp','paidProofReference','paidProofReason']){
  const input=$('#'+id),value=draft[id]||'';if(input.value!==value)input.value=value;
 }
 $('#paidProofDetails').disabled=!paidProofConfirmed||!draft.review||paidProofWorking;
 $('#paidProofReasonField').hidden=!paidReceiptNeedsReason(draft);
 $('#paidProofFileName').textContent=draft.file?.name||'JPG, PNG, WebP or PDF · Max 5 MB';
 $('#paidProofDatePreview').textContent=draft.paidProofTimestamp?'Date Paid will be set to '+stagingDate(draft.paidProofTimestamp.slice(0,10))+' for the selected items.':'Confirm the date read from the receipt, or enter it manually.';
 $('#paidProofError').textContent=draft.error||'';
 $('#paidProofStatus').textContent=draft.scanning?'Reading your receipt…':paidProofWorking?'Working…':draft.notice||'';
 $('#paidProofSubmit').disabled=!paidProofReady(draft);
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
  const review=await mobileCall('paid-proof-inspect',{itemIds});
  if(draft!==paidProofDraft||owner!==stagingData?.user.id||draft.inspection!==request||!paidProofConfirmed||itemIds.join('\n')!==[...paidProofSelection].sort().join('\n'))return;
  draft.review=review;
 }catch(error){if(draft.inspection===request){paidProofConfirmed=false;draft.error=error.message;}}
 if($('#paidProofPanel'))updatePaidProofTotal(paidProofRows());
}
function changePaidReceipt(input){
 paidProofDraft[input.id]=input.value;paidProofDraft.key=null;
 if(input.id!=='paidProofReason'&&paidProofDraft.scanning)paidProofDraft.manual=true;
 renderPaidProofDetails();
}
async function scanPaidProof(input){
 const candidate=input.files?.[0],draft=paidProofDraft;
 draft.file=null;draft.key=null;draft.error='';draft.notice='';draft.manual=false;
 draft.scannedTimestamp='';draft.paidProofTimestamp='';draft.paidProofAmount='';draft.paidProofReference='';
 const error=proofCandidateError(candidate);
 if(error||!candidate){input.value='';draft.scanning=false;draft.error=error||'';renderPaidProofDetails();return;}
 draft.file=candidate;draft.scanning=true;renderPaidProofDetails();
 try{
  const details=await mobileCall('paid-proof-scan',{file:candidate,key:crypto.randomUUID()});
  if(draft===paidProofDraft&&draft.file===candidate&&!draft.manual){
   draft.scannedTimestamp=details.timestamp;draft.paidProofTimestamp=details.timestamp;
   draft.paidProofAmount=details.amount;draft.paidProofReference=details.reference;
  }
  if(draft.file===candidate)draft.notice='Review the scanned receipt details. Enter any missing values manually.';
 }catch{if(draft.file===candidate)draft.notice='Automatic reading was unavailable. Enter the details shown on your receipt.';}
 finally{if(draft.file===candidate){draft.scanning=false;if(draft===paidProofDraft)renderPaidProofDetails();}}
}
async function submitPaidProof(){
 const draft=paidProofDraft,owner=paidProofOwner;
 if(!paidProofReady(draft))return;
 paidProofWorking=true;draft.error='';draft.key||=crypto.randomUUID();
 const itemIds=[...paidProofSelection].sort(),file=draft.file;
 renderPaidProofItems();
 let result;
 try{
  result=await mobileCall('paid-proof-submit',{key:draft.key,itemIds,file,timestamp:draft.paidProofTimestamp,
   source:draft.scannedTimestamp===draft.paidProofTimestamp?'extracted':'manual',
   reason:draft.paidProofReason||'',receipt:{amount:draft.paidProofAmount,reference:draft.paidProofReference.trim()},
   expected:draft.review.rows.map(({id,paid_date,current_proof})=>({id,paid_date,current_proof}))});
 }catch(error){if(draft===paidProofDraft)draft.error=error.message;}
 finally{if(draft===paidProofDraft)paidProofWorking=false;}
 if(draft!==paidProofDraft||owner!==stagingData?.user.id)return;
 if(!result){if($('#paidProofPanel'))renderPaidProofItems();return;}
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
 if($('#paidProofPanel'))renderPaidProofItems();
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
body.dark .payment-screen-tabs{--payment-tab-ink:#85d6af;--payment-tab-rail:#3d5063}
@media(prefers-reduced-motion:reduce){.payment-screen-tab-track::after{transition:none}}
`;
 document.head.append(tabStyle);
}
