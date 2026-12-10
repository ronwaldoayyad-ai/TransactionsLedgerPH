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
 if(!stagingData?.retroProofAvailable)return current;
 const start=current.indexOf('<div class="glass pad payment-card">');
 if(start<0)return current;
 return current.slice(0,start)+'<div class="filter" aria-label="Payment proof type"><button type="button" class="sel" aria-pressed="true" onclick="showPaidProofTab(false)">Current dues</button><button type="button" aria-pressed="false" onclick="showPaidProofTab(true)">Paid items</button></div><div id="currentProofPanel">'+current.slice(start)+'</div><section id="paidProofPanel" class="glass pad" hidden><h2>Attach proof to paid items</h2><label class="field">Description<input id="paidProofSearch" type="search" oninput="renderPaidProofItems()"></label><label class="field">Due Date<input id="paidProofDue" type="date" onchange="renderPaidProofItems()"></label><label class="field">Paid Date<input id="paidProofDate" type="date" onchange="renderPaidProofItems()"></label><div id="paidProofItems"></div><p id="paidProofTotal" role="status"></p><button type="button" class="primary" id="paidProofReview" onclick="stagingSend({type:\'retro-proof-open\',itemIds:[...paidProofSelection]})">Review selected items</button></section>';
};
}
let paidProofSelection=new Set(),paidProofOwner=null,paidProofTab=false;
let paidProofFilters={};
if(typeof window!=='undefined')window.addEventListener('loanledger-screen-rendered',()=>{
 if(page!=='payment'){paidProofTab=false;return;}
 if(paidProofTab&&$('#paidProofPanel'))showPaidProofTab(true);
});
function showPaidProofTab(paid){
 if(paidProofOwner!==stagingData?.user.id){paidProofOwner=stagingData?.user.id;paidProofSelection.clear();paidProofFilters={};}
 paidProofTab=paid;
 $('#currentProofPanel').hidden=paid;$('#paidProofPanel').hidden=!paid;
 const tabs=$('#currentProofPanel').previousElementSibling;
 [...tabs.querySelectorAll('button')].forEach((button,index)=>{button.classList.toggle('sel',index===Number(paid));button.setAttribute('aria-pressed',String(index===Number(paid)));});
 if(paid){
  for(const [id,value] of Object.entries(paidProofFilters))$(id).value=value;
  renderPaidProofItems();
 }
}
function renderPaidProofItems(){
 const due=$('#paidProofDue').value,paid=$('#paidProofDate').value,query=$('#paidProofSearch').value.trim().toLowerCase();
 paidProofFilters={'#paidProofDue':due,'#paidProofDate':paid,'#paidProofSearch':$('#paidProofSearch').value};
 const rows=stagingRows().filter(row=>row.status==='paid'&&TransactionGroups.transactionGroup(row)!=='adjustments');
 const visible=rows.filter(row=>(!due||row.dueDate===due)&&(!paid||row.datePaid===paid)&&row.description.toLowerCase().includes(query));
 const host=$('#paidProofItems');
 host.replaceChildren();
 if(!visible.length)host.textContent='No matching paid transactions.';
 for(const row of visible){
  const label=document.createElement('label');label.className='checkrow';label.style.minHeight='44px';
  const box=document.createElement('input');box.type='checkbox';box.checked=paidProofSelection.has(row.id);
  box.onchange=()=>{if(!box.checked)paidProofSelection.delete(row.id);else if(paidProofSelection.size<100)paidProofSelection.add(row.id);else box.checked=false;updatePaidProofTotal(rows);};
  const title=document.createElement('span');title.textContent=row.description+' · '+cash(row.originalAmount??row.amount)+' · Due '+stagingDate(row.dueDate)+' · Paid '+stagingDate(row.datePaid);
  label.append(box,title);host.append(label);
 }
 updatePaidProofTotal(rows);
}
function updatePaidProofTotal(rows){
 const selected=rows.filter(row=>paidProofSelection.has(row.id));paidProofSelection=new Set(selected.map(row=>row.id));
 const cents=selected.reduce((sum,row)=>sum+Math.round(Number(row.originalAmount??row.amount)*100),0);
 $('#paidProofTotal').textContent=selected.length+' selected · Total '+cash(cents/100);
 $('#paidProofReview').disabled=!selected.length;
}
