// Download the saved submission confirmation without opening the submission popup or emitting a new event.
function savedPaymentConfirmation(id,owner=paymentConfirmationOwner()){
 if(!owner||owner!==paymentConfirmationOwner())throw Error('This submission confirmation is no longer available.');
 const record=stagingData?.payments?.find(payment=>String(payment.id)===String(id));
 if(!record||record.userId&&record.userId!==owner)throw Error('This submission confirmation is no longer available.');
 const receipt=recentPayments.find(payment=>String(payment.id)===String(id))?.acknowledgement?.number;
 return paymentConfirmationModel({...record,receiptNumber:record.receiptNumber||receipt||''});
}
async function downloadPaymentConfirmation(id){
 const owner=paymentConfirmationOwner(),isCurrent=()=>!!owner&&owner===paymentConfirmationOwner()&&stagingData?.payments?.some(payment=>String(payment.id)===String(id)&&(!payment.userId||payment.userId===owner));
 try{
  const model=savedPaymentConfirmation(id,owner);
  const unchanged=()=>isCurrent()&&JSON.stringify(savedPaymentConfirmation(id,owner))===JSON.stringify(model);
  const filename='Payment-submission-'+(model.receipt||displayRecordReference(model.id,'PAY')).replace(/[^a-z0-9_-]/gi,'-').slice(0,90)+'.png';
  return await downloadAppFile(async()=>{
   if(!unchanged())throw Error('This submission confirmation changed. Please download it again.');
   const image=await paymentConfirmationImage(model);
   if(!isCurrent())throw Error('This submission confirmation is no longer available.');
   return image;
  },filename,'image/png',null,unchanged);
 }catch{toast('Unable to prepare this submission confirmation. Please try again.');return false;}
}
const documentActionPaths={
 share:'<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="5" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8 11 8-5m-8 7 8 5"/>',
 download:'<path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>'
};
function documentActionButton(action,label,iconOnly=action==='close',className=''){
 const presentation=iconOnly?' document-action-icon-only" aria-label="'+label+'"':'"';
 return '<button type="button" class="secondary document-action'+(className?' '+className:'')+presentation+' data-file-action="'+action+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+documentActionPaths[action]+'</svg>'+(iconOnly?'':'<span>'+label+'</span>')+'</button>';
}
async function shareBorrowerDocument(blob,name){
 const file=new File([blob],name,{type:blob.type||'application/octet-stream'});
 const payload={files:[file]};
 try{
  if(typeof navigator.share!=='function'||!navigator.canShare?.(payload)){toast('File sharing is unavailable in this browser. Download the file to share it.');return false;}
  await navigator.share(payload);return true;
 }catch(error){if(error.name!=='AbortError')toast('Could not open sharing. You can download the file instead.');return false;}
}
let paymentDocumentDialog=null;
const paymentDocumentStyle=document.createElement('style');
paymentDocumentStyle.textContent=`
.payment-document-dialog{box-sizing:border-box;width:min(36rem,calc(100% - 24px));max-height:calc(100% - 32px);padding:16px;border:1px solid var(--line);border-radius:20px;background:var(--surface,#fff);color:var(--ink,#14233d);overflow:auto}
.payment-document-dialog:not(.is-preview){max-width:22rem}
.payment-document-dialog::backdrop{background:#0b1729aa}
.payment-document-heading,.payment-document-options,.payment-document-pages{display:flex;gap:10px;align-items:center}
.payment-document-heading{justify-content:space-between;margin-bottom:12px}
.payment-document-heading h2{margin:0;font-size:18px}
.payment-document-heading button,.payment-document-pages button{min-height:40px;margin:0}
.payment-document-options button{flex:1;min-height:44px;margin:0}
.payment-document-content:empty,.payment-document-dialog [hidden]{display:none}
.payment-document-content :is(img,canvas){display:block;width:100%;height:auto;border-radius:8px}
.payment-document-toolbar{display:grid;grid-template-columns:repeat(2,minmax(0,1fr)) auto;gap:5px;margin:0 0 10px}
.document-action{display:inline-flex;justify-content:center;align-items:center;gap:4px;min-height:42px;min-width:0;padding:5px;font-size:11px;white-space:nowrap}
.document-action svg{width:16px;height:16px;flex:none}
.payment-document-dialog .document-action-icon-only{flex:none;width:44px;min-height:44px;padding:0}
.payment-document-dialog .document-action-icon-only svg{width:20px;height:20px}
.payment-document-pages{justify-content:space-between;margin-bottom:10px}
`;
document.head.append(paymentDocumentStyle);
function paymentDocumentIsCurrent(state){
 return paymentDocumentDialog===state&&state.owner===paymentConfirmationOwner()&&page===state.page&&
  stagingData?.payments?.some(p=>String(p.id)===state.id&&(!p.userId||p.userId===state.owner));
}
function closePaymentDocument(){
 const state=paymentDocumentDialog;if(!state)return;
 paymentDocumentDialog=null;state.abort.abort();state.renderTask?.cancel();
 if(state.pdfTask)state.pdfTask.destroy().catch(()=>{});
 if(state.url)URL.revokeObjectURL(state.url);
 state.dialog.close();state.dialog.remove();
 if(state.trigger.isConnected&&state.owner===paymentConfirmationOwner())state.trigger.focus({preventScroll:true});
}
async function renderPaymentProofPage(state,number){
 const {pdf,pages,canvas,status,previous,next}=state;
 previous.disabled=true;next.disabled=true;
 try{
  const sheet=await pdf.getPage(number);if(!paymentDocumentIsCurrent(state))return;
  const original=sheet.getViewport({scale:1}),viewport=sheet.getViewport({scale:Math.min(2,1400/Math.max(original.width,original.height))});
  canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
  state.renderTask=sheet.render({canvasContext:canvas.getContext('2d'),viewport});
  await state.renderTask.promise;if(!paymentDocumentIsCurrent(state))return;
  state.number=number;status.textContent='Page '+number+' of '+pdf.numPages;
  pages.hidden=pdf.numPages===1;previous.disabled=number===1;next.disabled=number===pdf.numPages;sheet.cleanup();
 }catch{if(paymentDocumentIsCurrent(state))status.textContent='This PDF page could not be previewed.';}
}
async function previewPaymentDocument(state){
 const {dialog,id,owner,kind,content}=state;
 dialog.classList.add('is-preview');dialog.querySelector('.payment-document-options').hidden=true;
 content.textContent='Loading preview…';
 const toolbar=dialog.querySelector('.payment-document-toolbar');
 toolbar.hidden=false;dialog.querySelector('.payment-document-heading>button').hidden=true;
 const [share,download,close]=toolbar.querySelectorAll('button');
 share.disabled=true;download.disabled=true;close.onclick=closePaymentDocument;close.focus({preventScroll:true});
 try{
  const model=kind==='confirmation'?savedPaymentConfirmation(id,owner):null;
  const file=model?{blob:await paymentConfirmationImage(model),name:'Payment-submission-'+(model.receipt||model.id).replace(/[^a-z0-9_-]/gi,'-').slice(0,90)+'.png'}:await fetchSavedPaymentProof(id,state.abort.signal);
  if(!paymentDocumentIsCurrent(state))return;
  share.disabled=false;download.disabled=false;
  share.onclick=()=>{if(paymentDocumentIsCurrent(state))shareBorrowerDocument(file.blob,file.name);};
  download.onclick=()=>downloadAppFile(file.blob,file.name,file.blob.type,null,()=>paymentDocumentIsCurrent(state));
  const mime=file.blob.type.toLowerCase(),extension=file.name.split('.').pop().toLowerCase();
  if(mime==='application/pdf'||extension==='pdf'){
   const library=await loadProofLibrary('pdfjsLib','/assets/ocr/pdf.min.mjs');
   if(!paymentDocumentIsCurrent(state))return;
   library.GlobalWorkerOptions.workerSrc='/assets/ocr/pdf.worker.min.mjs';
   const data=new Uint8Array(await file.blob.arrayBuffer());
   if(!paymentDocumentIsCurrent(state))return;
   state.pdfTask=library.getDocument({data,isEvalSupported:false,cMapUrl:'/assets/ocr/pdf/cmaps/',cMapPacked:true,standardFontDataUrl:'/assets/ocr/pdf/standard_fonts/',wasmUrl:'/assets/ocr/pdf/wasm/'});
   state.pdf=await state.pdfTask.promise;if(!paymentDocumentIsCurrent(state))return;
   content.innerHTML='<div class="payment-document-pages"><button class="secondary" type="button">Previous</button><span role="status">Loading page…</span><button class="secondary" type="button">Next</button></div><canvas aria-label="Payment proof PDF page"></canvas>';
   state.pages=content.querySelector('.payment-document-pages');state.canvas=content.querySelector('canvas');state.status=content.querySelector('span');
   [state.previous,state.next]=state.pages.querySelectorAll('button');
   state.previous.onclick=()=>renderPaymentProofPage(state,state.number-1);
   state.next.onclick=()=>renderPaymentProofPage(state,state.number+1);
   await renderPaymentProofPage(state,1);
  }else{
   const image=document.createElement('img');image.alt=kind==='proof'?'Uploaded payment proof':'Payment submission confirmation';
   state.url=URL.createObjectURL(file.blob);
   image.addEventListener('error',()=>{if(paymentDocumentIsCurrent(state))content.textContent='This image could not be previewed.';},{once:true});
   image.src=state.url;content.replaceChildren(image);
  }
 }catch{if(paymentDocumentIsCurrent(state))content.textContent='This file could not be previewed. Use Download to save a copy.';}
}
function openPaymentDocument(trigger){
 const {paymentDocument:kind}=trigger.dataset,id=trigger.closest('.recent-payment-row')?.dataset.paymentId,owner=paymentConfirmationOwner();
 if(!id||!owner)return;
 closePaymentDocument();
 const dialog=document.createElement('dialog');
 dialog.className='payment-document-dialog';dialog.setAttribute('aria-labelledby','paymentDocumentHeading');
 dialog.innerHTML='<div class="payment-document-heading"><h2 id="paymentDocumentHeading">'+(kind==='proof'?'Payment proof':'Payment confirmation')+'</h2>'+documentActionButton('close','Close')+'</div><div class="payment-document-options"><button type="button" class="primary">View</button><button type="button" class="secondary">Download</button></div><div class="payment-document-toolbar" hidden>'+documentActionButton('share','Share')+documentActionButton('download','Download')+documentActionButton('close','Close')+'</div><div class="payment-document-content" aria-live="polite"></div>';
 const state={dialog,trigger,id,owner,kind,page,content:dialog.querySelector('.payment-document-content'),abort:new AbortController()};
 paymentDocumentDialog=state;
 if(!paymentDocumentIsCurrent(state)){closePaymentDocument();toast('This payment file is no longer available.');return;}
 const [close,view,download]=dialog.querySelectorAll('button');
 close.onclick=closePaymentDocument;
 view.onclick=async()=>{
  if(kind!=='confirmation'){close.focus({preventScroll:true});previewPaymentDocument(state);return;}
  if(!paymentDocumentIsCurrent(state))return;
  try{
   const record=stagingData.payments.find(payment=>String(payment.id)===id);
   const receipt=recentPayments.find(payment=>String(payment.id)===id)?.acknowledgement?.number;
   closePaymentDocument();
   const shown=await showPaymentConfirmation({...record,receiptNumber:record.receiptNumber||receipt||''},owner,null,null,true);
   if(!shown&&owner===paymentConfirmationOwner())toast('This confirmation is no longer available.');
  }catch{toast('Unable to preview this confirmation. Please try again.');}
 };
 download.onclick=()=>{closePaymentDocument();if(kind==='proof')downloadRecentPayment(id);else downloadPaymentConfirmation(id);};
 dialog.addEventListener('cancel',event=>{event.preventDefault();closePaymentDocument();});
 document.body.append(dialog);dialog.showModal();view.focus();
}
document.addEventListener('click',event=>{
 const trigger=event.target.closest?.('[data-payment-document]');
 if(!trigger)return;
 event.preventDefault();event.stopImmediatePropagation();openPaymentDocument(trigger);
},true);
window.addEventListener('loanledger-screen-rendered',()=>{if(paymentDocumentDialog&&!paymentDocumentIsCurrent(paymentDocumentDialog))closePaymentDocument();});
function decorateConfirmationDownloads(){
 const records=new Map((stagingData?.payments||[]).map(payment=>[String(payment.id),payment]));
 document.querySelectorAll('.recent-payment-row').forEach(row=>{
  const actions=row.querySelector('.recent-actions'),proof=actions?.querySelector('[onclick^="downloadRecentPayment"]');
  const id=proof?.getAttribute('onclick')?.match(/'([^']+)'/)?.[1];
  if(!actions||!proof||!id)return;
  row.dataset.paymentId=id;
  const record=records.get(id),details=row.querySelector('.recent-payment-file');
  if(record){
   const badge=row.querySelector('.recent-status'),label=borrowerProofStatusLabel(record);
   if(label&&badge){
    badge.replaceChildren(document.createElement('i'),document.createTextNode(label));
    badge.dataset.proofStatus=proofStatusKey(label);
   }
  }
  if(record&&details){
   const submitted=paymentConfirmationSubmissionDate(record);
   const approved=proofStatusKey(record.status)==='approved'&&!record.retractedAt;
   const approval=approved?paymentConfirmationApprovalDate(record):'';
   details.textContent=submitted?'Submitted on '+submitted:'';
   if(approval){
    details.append((submitted?' · ':'')+'Approved on ');
    const stamp=document.createElement('span');stamp.dataset.approvalReceipt=String(record.id);
    stamp.textContent=approval;details.append(stamp);
   }
  }
  let group=actions.querySelector('.recent-downloads');
  if(!group){group=document.createElement('div');group.className='recent-downloads';group.setAttribute('role','group');group.setAttribute('aria-label','Payment downloads');actions.prepend(group);}
  let receipt=actions.querySelector('[onclick^="downloadAcknowledgement"]');
  if(!receipt){receipt=document.createElement('button');receipt.type='button';receipt.disabled=true;receipt.setAttribute('onclick','downloadAcknowledgement('+JSON.stringify(id)+')');receipt.setAttribute('aria-label','Receipt unavailable for this payment');}
  let confirmation=actions.querySelector('[onclick^="downloadPaymentConfirmation"]');
  if(!confirmation){confirmation=document.createElement('button');confirmation.type='button';confirmation.setAttribute('onclick','downloadPaymentConfirmation('+JSON.stringify(id)+')');confirmation.setAttribute('aria-label','Download submission confirmation');}
  confirmation.disabled=!paymentConfirmationOwner()||!stagingData?.payments?.some(payment=>String(payment.id)===String(id)&&(!payment.userId||payment.userId===paymentConfirmationOwner()));
  for(const [button,kind,label] of [[proof,'proof','Proof options'],[confirmation,'confirmation','Confirmation options']]){
   button.dataset.paymentDocument=kind;button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-label',label);
  }
  group.append(proof,receipt,confirmation);
 });
 decoratePaymentDownloads();
}
const recentBeforeConfirmationDownloads=renderRecentPayments;
renderRecentPayments=()=>{recentBeforeConfirmationDownloads();decorateConfirmationDownloads();};
decorateConfirmationDownloads();

let borrowerShareDialog=null;
function chooseBorrowerDocument(title,loadFile,{iconOnlyClose=true,preview=false}={}){
 if(document.querySelector('dialog[open]'))return false;
 const owner=paymentConfirmationOwner(),origin=page,trigger=document.activeElement;
 const dialog=document.createElement('dialog');
 dialog.className='payment-document-dialog';dialog.setAttribute('aria-labelledby','borrowerShareHeading');
 dialog.innerHTML='<div class="payment-document-heading"><h2 id="borrowerShareHeading">'+htmlSafe(title)+'</h2>'+documentActionButton('close','Close',iconOnlyClose)+'</div><div class="payment-document-options">'+documentActionButton('share','Share')+documentActionButton('download','Download')+'</div><p role="status">Preparing file…</p>';
 const [close,share,download]=dialog.querySelectorAll('button'),notice=dialog.querySelector('[role="status"]');
 let previewUrl=null;
 const current=()=>borrowerShareDialog===dialog&&dialog.open&&owner===paymentConfirmationOwner()&&origin===page;
 dialog.dataset.owner=owner||'';dialog.dataset.page=origin;
 borrowerShareDialog=dialog;share.disabled=true;download.disabled=true;
 close.onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{
  if(borrowerShareDialog===dialog)borrowerShareDialog=null;
  if(previewUrl)URL.revokeObjectURL(previewUrl);
  dialog.remove();if(trigger?.isConnected&&owner===paymentConfirmationOwner())trigger.focus({preventScroll:true});
 },{once:true});
 document.body.append(dialog);dialog.showModal();
 Promise.resolve().then(loadFile).then(({blob,name})=>{
  if(!current())return;
  if(!(blob instanceof Blob)||!blob.size)throw Error();
  notice.hidden=true;share.disabled=false;download.disabled=false;
  if(preview){
   const link=document.createElement('a');link.className='secondary document-action';link.textContent='Preview';link.target='_blank';link.rel='noopener noreferrer';
   previewUrl=URL.createObjectURL(blob);link.href=previewUrl;dialog.querySelector('.payment-document-options').prepend(link);
  }
  share.onclick=()=>{if(current())shareBorrowerDocument(blob,name);};
  download.onclick=async()=>{if(current()&&await downloadAppFile(blob,name,blob.type,null,current))dialog.close();};
 }).catch(()=>{if(current())notice.textContent='Unable to prepare this file. Close and try again.';});
 return true;
}
window.addEventListener('loanledger-screen-rendered',()=>{
 if(borrowerShareDialog?.open&&(borrowerShareDialog.dataset.page!==page||borrowerShareDialog.dataset.owner!==(paymentConfirmationOwner()||'')))borrowerShareDialog.close();
});
downloadAcknowledgement=id=>{
 const receipt=recentPayments.find(row=>row.id===id)?.acknowledgement;
 if(receipt)chooseBorrowerDocument('Acknowledgement receipt',()=>({blob:acknowledgementPdf(receipt),name:receipt.number+'.pdf'}));
 else toast('This acknowledgement is no longer available.');
};
downloadLoanDisclosure=()=>chooseBorrowerDocument('Loan summary',()=>{
 const data=loanDisclosureData();return {blob:loanDisclosurePdf(data),name:data.id+'-Loan-Disclosure.pdf'};
});
downloadDisbursement=id=>{
 const record=disbursementRecord(id);
 if(record)chooseBorrowerDocument('Loan disbursement',()=>({blob:disbursementPdf(record),name:id+'.pdf'}));
 else toast('This document is unavailable.');
};
downloadInvoice=id=>chooseBorrowerDocument('Invoice statement',async()=>{
 const issued=stagingData?.invoices?.find(invoice=>invoice.invoiceNumber===id);
 if(issued){
  const url=mobileInvoiceUrls.get(id)||(await mobileCall('issued-invoice',{id:issued.id})).url;
  const response=await fetch(url);if(!response.ok)throw Error();
  return {blob:await response.blob(),name:id+'.pdf'};
 }
 const statement=invoiceGenerated.find(invoice=>invoice.id===id);if(!statement)throw Error();
 return {blob:statement.blob||invoicePdf(statement,statement.rows||[]),name:id+'.pdf'};
},{iconOnlyClose:false});

const confirmationToolbarStyle=document.createElement('style');confirmationToolbarStyle.textContent='.confirmation-top-toolbar{position:sticky;top:0;z-index:3;margin:0;padding:8px;background:var(--surface,#fff)}';document.head.append(confirmationToolbarStyle);
