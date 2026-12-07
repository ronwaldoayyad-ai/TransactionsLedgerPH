// Durable local flow bridge. Only confirmed server results are presented as saved.
let mobileCallSeq=0,mobileCalls=new Map(),mobileBusy=new Set(),mobileKeys=new Map(),mobileCorrection=null,mobileDeletedId=null,mobileProofSubmitting=false;
const mobileFile=async blob=>({name:blob.name||'profile.jpg',data:await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob)})});
const mobileKey=(action,payload)=>{const fingerprint=action+JSON.stringify(payload);if(!mobileKeys.has(fingerprint))mobileKeys.set(fingerprint,crypto.randomUUID());return mobileKeys.get(fingerprint);};
function mobileCall(action,payload={},options={}){
 const requestId='call-'+(++mobileCallSeq),key=payload.key||mobileKey(action,payload);
 const timeout=Math.max(1000,Math.min(45000,Number(options.timeoutMs)||45000));
 return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{mobileCalls.delete(requestId);reject(Error('The request timed out. Retry with the same details.'))},timeout);mobileCalls.set(requestId,{resolve,reject,timer,fingerprint:action+JSON.stringify(payload)});stagingSend({type:'mobile-call',requestId,action,payload:{...payload,key}});});
}
window.addEventListener('message',event=>{if(event.origin!==location.origin||event.source!==parent||event.data?.channel!=='loanledger-v41224'||event.data.type!=='mobile-result')return;const m=event.data,call=mobileCalls.get(m.requestId);if(!call)return;clearTimeout(call.timer);mobileCalls.delete(m.requestId);if(m.ok){mobileKeys.delete(call.fingerprint);call.resolve(m.result);}else call.reject(Object.assign(Error(m.error),{login:m.login}));});
async function mobileSave(action,payload,onSuccess,errorHost){
 if(mobileBusy.has(action))return;mobileBusy.add(action);
 try{const result=await mobileCall(action,payload);onSuccess?.(result);return result;}catch(error){const host=errorHost&&$(errorHost);if(host)host.textContent=error.message;else toast(error.message);throw error;}finally{mobileBusy.delete(action);}
}
const mobilePaymentRecord=p=>({id:p.id,amount:p.amount,paidDate:p.paidDate||'Not recorded',submittedAt:p.submittedAt,dueDate:p.allocations?.map(x=>stagingDate(x.dueDate)).filter((x,i,a)=>a.indexOf(x)===i).join(', ')||'See lender allocation',reference:p.reference,proofName:p.fileName,method:({bank_transfer:'Bank Transfer',gcash:'GCASH',maya:'MAYA',cash:'Cash Deposit'}[p.method]||p.method),status:p.retractedAt?'Withdrawn':p.status[0].toUpperCase()+p.status.slice(1),reviewedDate:stagingDate(p.reviewedAt),approvalSource:p.approvalSource,manualReviewReason:p.manualReviewReason,format:p.fileType==='pdf'?'PDF':'IMAGE',note:p.note,allocations:p.allocations,correctionNote:p.correctionNote,retractedAt:p.retractedAt});
const priorAcknowledgement=stagingAcknowledgement;
let acknowledgementDateSource=null,acknowledgementDateIndex=null;
function acknowledgementTransactionDates(){
 if(acknowledgementDateSource!==stagingData){const own=row=>!row.userId||row.userId===stagingData?.user.id;acknowledgementDateSource=stagingData;acknowledgementDateIndex={transactions:new Map((stagingData?.transactions||[]).filter(own).map(row=>[row.id,row])),loans:new Map((stagingData?.loans||[]).filter(own).map(row=>[row.id,row]))};}return acknowledgementDateIndex;
}
stagingAcknowledgement=p=>{
 const receipt=priorAcknowledgement(p),index=acknowledgementTransactionDates(),requested=new Map((p.requestedAllocations||[]).map(row=>[row.id,row]));
 const items=p.allocations?.map(x=>{const row=index.transactions.get(x.id),saved=requested.get(x.id),loan=index.loans.get(row?.loanId||saved?.loanId||x.loanId),date=[loan?.txnDate,x.transactionDate,x.txnDate,saved?.transactionDate,saved?.txnDate,row?.txnDate].find(value=>/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(String(value)));return {...x,title:x.description||x.title||'Transaction '+x.id,transactionDate:date?String(date).slice(0,10):'Not recorded'};})||receipt.items;
 return {...receipt,number:p.receiptNumber||receipt.number,items,entryMode:p.allocations?'submitted':'copied',allocationsKnown:Array.isArray(p.allocations),notes:[p.submissionNotes,p.correctionNote,p.note].filter(Boolean).join(' · '),status:p.retractedAt?'Withdrawn':p.status};
};
// Retain duplicate uploads so the lender can review the server's duplicate flag.
isDuplicatePaymentReference=()=>false;
submitproof=async()=>{
 const error=$('#paymentError');error.textContent='';if(mobileProofSubmitting||mobileBusy.has('payment-submit'))return;
 const amount=moneyInputNumber($('#amount').value),paidDate=$('#date').value,reference=$('#ref').value.trim(),method=({'GCASH':'gcash','MAYA':'maya','Bank Transfer':'bank_transfer','Cash Deposit':'cash'})[$('#paymentMethod').value];
 if([...paymentSelected].some(index=>!paymentItemSelectable(paymentRows[index])&&!paymentItemCredit(paymentRows[index]))){sanitizePaymentSelection();renderPaymentItems();paymentAllocationChanged();error.textContent='Selected items changed. Review your payable items again.';return;}
 if(!paymentPositiveSelectedIndexes().length||paymentSelectionTotals().final<=0||!$('#allocationConfirm').checked){error.textContent='Choose payable items and confirm your requested allocation.';return;}
 if(!Number.isFinite(amount)||amount<=0||!paidDate||paidDate>localToday()||!reference||!method||!file||proofScanBusy){error.textContent='Check the amount, date, method, reference and proof file.';return;}
 let correctionNote='';if(mobileCorrection){correctionNote=$('#mobileCorrectionNote')?.value.trim()||'';if(correctionNote.length<10){error.textContent='Explain the correction in at least 10 characters.';return;}}
 const button=$('#submitPayment'),owner=stagingData?.user?.id,proof=file,payload={amount,paidDate,reference,method,notes:$('#notes').value,allocations:paymentPositiveSelectedIndexes().map(i=>({id:paymentRows[i][4],expectedBalance:Number(paymentRows[i][2]).toFixed(2),expectedDueDate:paymentRows[i][3]})),correctionOf:mobileCorrection?.id||null,correctionNote};button.disabled=true;mobileProofSubmitting=true;
 if(typeof setPaymentDraftBusy==='function')setPaymentDraftBusy(true);
 const task=beginTaskLoading('Submitting payment proof','Saving your payment details','save');
 try{await yieldLoadingFrame();updateTaskLoading(task,20,'Preparing the uploaded proof');payload.file=await mobileFile(proof);if(owner!==stagingData?.user?.id)return;updateTaskLoading(task,40,'Saving proof for lender review');const result=await mobileSave('payment-submit',payload,null,'#paymentError');
  if(owner!==stagingData?.user?.id)return;
  if(!result?.id||!Number.isFinite(Number(result.amount))||!result.status||result.user_id&&result.user_id!==owner)throw Error('Unable to confirm the saved submission. Please check Recent Payments before retrying.');
  const saved={id:result.id,userId:result.user_id,amount:Number(result.amount),paidDate:result.paid_date,submittedAt:result.submitted_at_exact||result.submitted_at,
   reference:result.reference,fileName:result.file_name,method:result.method,status:result.status,fileType:result.file_type,
   allocations:result.posted_allocations??result.requested_allocations,receiptNumber:result.receipt_number,submissionNotes:result.submission_notes,
   reviewedAt:result.reviewed_at,postedAt:result.posted_at,approvalSource:result.approval_source,manualReviewReason:result.manual_review_reason};
  mostRecentPayment=mobilePaymentRecord(saved);
  recentPayments=[{...mostRecentPayment,acknowledgement:stagingAcknowledgement(saved)},...recentPayments.filter(p=>p.id!==saved.id)];
  mobileCorrection=null;resetPaymentSuccess();renderMostRecentPayment();renderRecentPayments();
  updateTaskLoading(task,90,'Preparing your payment confirmation');const shown=await showPaymentConfirmation(saved,owner,()=>cancelTaskLoading(task));
  if(!shown&&owner===stagingData?.user?.id)toast(saved.status==='approved'?'Payment approved and posted. View it in Recent Payments.':'Proof submitted for lender review. View it in Recent Payments.');
 }catch(failure){if(owner===stagingData?.user?.id){const message=failure.message||'Unable to submit your proof. Please try again.';const currentError=page==='payment'?$('#paymentError'):null;if(currentError&&!currentError.textContent)currentError.textContent=message;if(typeof retainPaymentSubmissionError==='function')retainPaymentSubmissionError(owner,message);}}finally{cancelTaskLoading(task);mobileProofSubmitting=false;if(typeof setPaymentDraftBusy==='function')setPaymentDraftBusy(false);const currentButton=page==='payment'?$('#submitPayment'):null,currentError=page==='payment'?$('#paymentError'):null;if(currentButton){const message=currentError?.textContent;currentButton.disabled=false;paymentAllocationChanged();if(message)currentError.textContent=message;}if(typeof flushPaymentSnapshot==='function')flushPaymentSnapshot();}
};
retryMobilePayment=id=>{const p=stagingData.payments.find(p=>p.id===id&&p.status==='rejected');if(!p)return;mobileCorrection=p;go('payment');requestAnimationFrame(()=>{const input=$('#ref');if(input)input.value=p.reference;const label=document.createElement('label');label.className='field';label.innerHTML='<span>What has been corrected? *</span><textarea id="mobileCorrectionNote" minlength="10" maxlength="2000" placeholder="Explain the updated proof or payment details"></textarea>';$('#paymentError')?.before(label);});};
removeRecentPayment=async id=>{const p=stagingData.payments.find(p=>p.id===id);if(!p||p.status!=='pending'||p.retractedAt){toast('Only a pending proof can be withdrawn.');return;}if(!confirm('Withdraw this pending proof? Its history will be retained.'))return;try{await mobileSave('payment-retract',{id},()=>toast('Pending proof withdrawn.'));if(mostRecentPayment?.id===id)mostRecentPayment=null;}catch{}};
retractRecentPayment=()=>mostRecentPayment&&removeRecentPayment(mostRecentPayment.id);
const flowRecentPayments=renderRecentPayments;
renderRecentPayments=()=>{flowRecentPayments();document.querySelectorAll('.recent-payment-row').forEach(row=>{const view=row.querySelector('[onclick^="viewRecentPayment"]'),id=view?.getAttribute('onclick').match(/'([^']+)'/)?.[1],p=stagingData?.payments.find(p=>p.id===id);const remove=row.querySelector('[aria-label="Remove payment"]');if(remove){remove.hidden=!p||p.status!=='pending'||!!p.retractedAt;remove.setAttribute('aria-label','Withdraw pending proof');remove.title='Withdraw pending proof';}if(p?.status==='rejected'){const retry=document.createElement('button');retry.type='button';retry.className='proof-retry-button';retry.textContent='Retry with corrected proof';retry.onclick=()=>retryMobilePayment(id);row.querySelector('.recent-actions')?.append(retry);}});};
savePersonalInformation=async()=>{
 if(!personalInfoEditing){personalInfoEditing=true;personalInfoMessage='';render();return;}
 const digits=getPHPhoneDigits();if(!/^\d{10}$/.test(digits)||!personalInfo.fullName.trim()||!personalInfo.address.trim()){personalInfoMessage='Complete your name, address and 10-digit mobile number.';render();return;}
 try{await mobileSave('profile',{fullName:personalInfo.fullName,nickname:personalInfo.preferredDisplayName,email:personalInfo.email,phone:'+63'+digits,birthDate:personalInfo.birthDate,address:personalInfo.address,occupation:personalInfo.occupation},()=>{personalInfoEditing=false;personalInfoMessage='';toast('Personal information saved.');render();});}catch(error){personalInfoMessage=error.message;render();}
};
submitPasswordChange=async()=>{const current=$('#currentPassword').value,next=$('#newPassword').value,confirm=$('#confirmPassword').value;if(!current||next.length<8||next!==confirm){$('#passwordMessage').textContent='Enter your current password and matching new passwords of at least 8 characters.';return;}try{await mobileSave('password',{current,next,confirm},()=>{passwordMessage='';go('profile');toast('Password updated.');},'#passwordMessage');}catch{}};
applyPhotoCrop=async()=>{
 const viewport=$('#photoCropViewport'),img=profileCropImage;if(!viewport||!img?.naturalWidth)return;
 updatePhotoCrop();const w=viewport.clientWidth,scale=Math.max(w/img.naturalWidth,viewport.clientHeight/img.naturalHeight)*profileCropState.zoom,crop=w/scale,cx=img.naturalWidth/2-profileCropState.x/scale,cy=img.naturalHeight/2-profileCropState.y/scale,sx=Math.max(0,Math.min(img.naturalWidth-crop,cx-crop/2)),sy=Math.max(0,Math.min(img.naturalHeight-crop,cy-crop/2)),canvas=document.createElement('canvas');canvas.width=600;canvas.height=600;canvas.getContext('2d').drawImage(img,sx,sy,crop,crop,0,0,600,600);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.9));if(!blob)return;
 try{await mobileSave('avatar-upload',{file:await mobileFile(new File([blob],'profile.jpg',{type:'image/jpeg'}))},()=>{profilePhotoDraft='';profileCropImage=null;profilePhotoMessage='Profile picture saved.';render();toast('Profile picture saved.');});}catch(error){profilePhotoMessage=error.message;render();}
};
accountSupportTickets=()=>stagingData?.tickets.map(t=>({id:t.ticket_number,uuid:t.id,owner:personalInfo.email,email:t.email,topic:t.topic,description:t.description,createdAt:t.created_at,status:t.status,attachment:t.attachment_path?{name:t.attachment_name}:null}))||[];
readSupportTickets=accountSupportTickets;
submitSupportRequest=async event=>{
 event.preventDefault();if(mobileBusy.has('support-submit'))return;
 supportDraft={email:$('#supportEmail').value.trim(),topic:$('#supportTopic').value,description:$('#supportDescription').value.trim()};
 if(!updateSupportValidation('email')||!updateSupportValidation('description')||supportDraft.description.length<10){$('#supportFormNotice').textContent='Complete your email and describe the issue in at least 10 characters.';return;}
 const duplicate=duplicateSupportTicket();if(duplicate){showSupportDuplicateGuard(duplicate);return;}
 try{await mobileSave('support-submit',{...supportDraft,file:supportAttachment?{name:supportAttachment.name,data:supportAttachment.data}:null},()=>{supportNotice='Ticket submitted to your lender.';supportAttachment=null;render();toast(supportNotice);},'#supportFormNotice');}catch{}
};
const originalTicketViewer=viewSupportTicket;
viewSupportTicket=id=>{originalTicketViewer(id);const ticket=accountSupportTickets().find(t=>t.id===id),host=$('#supportTicketViewer');if(!host||!ticket)return;const events=stagingData.ticketEvents.filter(e=>e.ticket_id===ticket.uuid);const section=document.createElement('section');section.className='ticket-issue';section.innerHTML='<h3>Status history</h3>'+events.map(e=>'<p><b>'+htmlSafe(e.status)+'</b> · '+htmlSafe(stagingDate(e.created_at))+'<br>'+htmlSafe(e.note)+'</p>').join('');host.querySelector('.ticket-issue')?.after(section);};
sendChatMessage=async event=>{
 event.preventDefault();const field=event.currentTarget?.querySelector('textarea');if(field)chatDraft=field.value;const body=chatDraft.trim();if(!body&&!pendingChatAttachment){chatNotice='Write a message or attach a file.';render();return;}
 try{await mobileSave('message-send',{body,replyTo:chatReplyTo?.id||null,file:pendingChatAttachment?{name:pendingChatAttachment.name,data:pendingChatAttachment.data}:null},()=>{chatDraft='';chatReplyTo=null;pendingChatAttachment=null;chatNotice='';render();});}catch(error){chatNotice=error.message;render();}
};
toggleChatReaction=async(id,emoji)=>{try{await mobileSave('message-react',{id,emoji},()=>{chatReactionPicker=null;render();});}catch{}};
deleteChatMessage=async id=>{try{await mobileSave('message-hide',{id},()=>{mobileDeletedId=id;render();const notice=document.createElement('div');notice.id='chatDeleteToast';notice.className='chat-delete-toast';notice.innerHTML='<span>Message deleted for you.</span><button onclick="undoChatMessageDeletion()">Undo</button>';document.body.append(notice);});}catch{}};
undoChatMessageDeletion=async()=>{if(!mobileDeletedId)return;try{await mobileSave('message-restore',{id:mobileDeletedId},()=>{mobileDeletedId=null;dismissChatDeleteToast();render();});}catch{}};
downloadChatAttachment=async id=>{try{const result=await mobileCall('attachment-url',{id}),message=chatMessages.find(m=>m.id===id);const blob=await fetch(result.url).then(r=>{if(!r.ok)throw Error('Unable to download attachment.');return r.blob();});const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=message?.attachment?.name||'attachment';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);}catch(e){toast(e.message);}};
submitLoanRequest=async()=>{if(!loanRequestsVisible()){toast('Loan requests are not enabled for this account.');return;}loanUpdate();if($('#loanSubmitButton').disabled){explainLoanBlock();return;}
 try{await mobileSave('loan-submit',{amount:moneyInputNumber($('#loanAmount').value),term:loanTerm,bank:$('#loanBank').value,accountNumber:$('#loanAccountNumber').value.trim(),accountName:$('#loanAccountName').value.trim(),purpose:$('#loanPurpose').value,accountConfirmed:$('#loanDetailsConfirm').checked,termsAccepted:$('#loanTermsAccepted').checked},()=>{toast('Loan request submitted for review.');render();},'#loanError');}catch{}
};
const flowLoanUpdate=loanUpdate;loanUpdate=()=>{flowLoanUpdate();if($('#loanSubmitButton')&&!stagingData?.canRequest)$('#loanSubmitButton').disabled=true;};
const flowLoan=loan;loan=()=>{if(!loanRequestsVisible())return head('Loan Requests','Your previous requests')+'<div class="glass pad" role="status">Loan requests are not enabled for this account. Contact your lender.</div><div id="loanRequestHistory"></div>';return flowLoan();};
let mobileReadPending=false,mobileReadAttempted='';
function mobileReadVisibleMessages(retry=false){
 const owner=stagingData?.user?.id;
 if(!owner||document.visibilityState!=='visible'||!(page==='messages'||chatWidgetOpen&&(typeof pawMode==='undefined'||pawMode==='lender')))return;
 const ids=(stagingData.messages||[]).filter(m=>m.borrowerId===owner&&m.fromAdmin&&!m.readAt&&!stagingData.hiddenMessages?.includes(m.id)).map(m=>m.id).sort();
 if(!ids.length||mobileReadPending)return;
 const key=JSON.stringify([owner,ids]);if(!retry&&key===mobileReadAttempted)return;
 mobileReadAttempted=key;mobileReadPending=true;
 mobileCall('message-read').catch(e=>{if(stagingData?.user?.id===owner)toast(e.message);}).finally(()=>{mobileReadPending=false;mobileReadVisibleMessages();});
}
const flowGo=go;go=p=>{if(p==='login')mobileCloseOverlays();flowGo(p);if(p==='messages')mobileReadVisibleMessages(true);};
const flowChatToggle=toggleChatWidget;toggleChatWidget=()=>{flowChatToggle();mobileReadVisibleMessages(true);};
document.addEventListener('visibilitychange',()=>mobileReadVisibleMessages(true));
cancelMobileLoan=async id=>{if(!confirm('Cancel this loan request?'))return;try{await mobileSave('loan-cancel',{id,note:'Cancelled by borrower.'},()=>{toast('Loan request cancelled.');render();});}catch{}};
editMobileLoanBank=id=>{const r=loanRequests.find(r=>r.uuid===id);if(!r)return;const dialog=document.createElement('dialog');dialog.id='mobileBankDialog';dialog.className='support-ticket-dialog';dialog.innerHTML='<h2>Update receiving bank</h2>'+[['Bank','bank',r.bank],['Account number','number',r.accountNumber],['Account name','name',r.accountName]].map(([label,key,value])=>'<label class="field"><span>'+label+'</span><input id="mobile-bank-'+key+'" value="'+htmlSafe(value)+'"></label>').join('')+'<p id="mobileBankError" role="alert"></p><button class="primary" onclick="saveMobileLoanBank(\''+id+'\')">Save bank details</button><button class="secondary" onclick="this.closest(\'dialog\').remove()">Cancel</button>';document.body.append(dialog);dialog.showModal();};
saveMobileLoanBank=async id=>{try{await mobileSave('loan-bank',{id,bank:$('#mobile-bank-bank').value,accountNumber:$('#mobile-bank-number').value,accountName:$('#mobile-bank-name').value},()=>{$('#mobileBankDialog')?.remove();toast('Bank details saved.');},'#mobileBankError');}catch{}};
const originalLoanHistory=renderLoanRequestHistory;
renderLoanRequestHistory=()=>{originalLoanHistory();document.querySelectorAll('.loan-request-card').forEach((card,i)=>{const id=card.querySelector('[onclick^="toggleLoanRequest"]')?.getAttribute('onclick').match(/'([^']+)'/)?.[1],r=loanRequests.find(r=>r.id===id);if(!r)return;const body=card.querySelector('.loan-request-body');if(['submitted','pending','coordinating'].includes(r.status)){const controls=document.createElement('div');controls.className='loan-request-heading-actions';controls.innerHTML='<button class="secondary" onclick="editMobileLoanBank(\''+r.uuid+'\')">Edit bank details</button><button class="secondary" onclick="cancelMobileLoan(\''+r.uuid+'\')">Cancel request</button>';body.append(controls);}const events=stagingData.requestEvents.filter(e=>e.requestId===r.uuid);if(events.length){const history=document.createElement('div');history.className='pad';history.innerHTML='<b>Status history</b>'+events.map(e=>'<p>'+htmlSafe(e.status)+' · '+htmlSafe(e.note)+'</p>').join('');body.append(history);}});};
acceptDisbursement=async id=>{const r=disbursementRecord(id),dialog=documentPreviewFor('disbursementPreviewModal',id),consent=dialog?.querySelector('#disbursementConsent');if(!r||r.acceptedAt||dialog?.dataset.previewReady!=='true'||!consent?.checked)return;try{await mobileSave('disbursement-accept',{id:r.uuid},()=>{closeDisbursementPreview();toast('Disbursement acknowledgement saved.');render();});}catch{}};
const flowInvoiceRows=invoiceRows;invoiceRows=()=>{let rows=flowInvoiceRows().map(r=>({...r,description:r.title,status:['Upcoming','Past Due'].includes(r.status)?'Unpaid':r.status}));if(invoiceStatus!=='All')rows=rows.filter(r=>r.status===invoiceStatus);if(invoiceExclusion==='excludePaid')rows=rows.filter(r=>r.status!=='Paid');if(invoiceExclusion==='excludeRefunded')rows=rows.filter(r=>r.status!=='Refunded');if(invoiceExclusion==='excludeCancelled')rows=rows.filter(r=>r.status!=='Cancelled');return rows;};
const flowInvoiceDate=invoiceDate;invoiceDate=value=>{const date=value instanceof Date?value:new Date(value);return Number.isNaN(date.getTime())?'Not recorded':flowInvoiceDate(date);};
const mobileStatementRecord=s=>({id:s.statement_number,invoiceDate:stagingDate(s.created_at),dueDate:stagingDate(s.due_date),statusLabel:'Account statement · '+s.status_filter,generatedAt:stagingDate(s.created_at),totalDue:Number(s.total_due),rows:s.rows});
generateInvoice=async()=>{if(!invoiceRows().length){toast('No matching items for this statement.');return;}try{const result=await mobileSave('statement-create',{dueDate:dueKey(invoiceDueDates()[invoiceDueIndex]),status:invoiceStatus,scope:invoiceExclusion},()=>{renderInvoiceHistory();toast('Account statement saved.');});const statement=mobileStatementRecord(result);invoiceGenerated=[statement,...invoiceGenerated.filter(i=>i.id!==statement.id)];renderInvoiceHistory();viewInvoice(statement.id);}catch{}};
const mobileInvoiceUrls=new Map(),mobileAttachmentUrls=new Map();
const originalViewInvoice=viewInvoice;viewInvoice=async id=>{const issued=stagingData.invoices.find(i=>i.invoiceNumber===id);if(!issued){originalViewInvoice(id);return true;}try{const r=mobileInvoiceUrls.has(id)?{url:mobileInvoiceUrls.get(id)}:await mobileCall('issued-invoice',{id:issued.id});mobileInvoiceUrls.set(id,r.url);closeInvoicePdf();const modal=document.createElement('div');modal.id='invoicePdfModal';modal.className='invoice-modal';modal.innerHTML='<div class="invoice-dialog"><div class="invoice-dialog-head"><strong>'+htmlSafe(id)+'</strong><button onclick="downloadInvoice(\''+id+'\')">Download PDF</button><button aria-label="Close preview" onclick="closeInvoicePdf()">×</button></div><iframe class="invoice-frame" title="Issued invoice PDF"></iframe></div>';modal.querySelector('iframe').src=r.url;document.body.append(modal);return true;}catch(e){toast(e.message);return false;}};
const flowDownloadInvoice=downloadInvoice;downloadInvoice=id=>{const url=mobileInvoiceUrls.get(id);if(url){const link=document.createElement('a');link.href=url;link.download=id+'.pdf';link.click();}else if(stagingData.invoices.some(i=>i.invoiceNumber===id)){viewInvoice(id).then(ok=>{if(ok)downloadInvoice(id)});}else flowDownloadInvoice(id);};
signinWithToken=async()=>{const code=$('#loginToken')?.value||'';if(!/^\d{6}$/.test(code)){stagingLoginError('Enter the six-digit code from your lender.');return;}try{await mobileCall('token-login',{code});}catch(e){stagingLoginError(e.message);}};
let preferenceQueue=Promise.resolve();function saveMobilePreferences(){const options={theme:document.body.classList.contains('dark')?'dark':'light',language:preferredLanguage,push:pushNoticesEnabled,email:emailNoticesEnabled,sms:smsNoticesEnabled};preferenceQueue=preferenceQueue.catch(()=>{}).then(()=>mobileCall('preferences',{options})).then(()=>toast('Preferences saved.')).catch(e=>toast(e.message));return preferenceQueue;}
const flowTheme=toggleTheme;toggleTheme=()=>{flowTheme();if(stagingData)saveMobilePreferences();};
const flowMascot=setChatMascotEnabled;setChatMascotEnabled=value=>{flowMascot(value);if(stagingData)saveMobilePreferences();};
const flowLanguage=languageSettings;languageSettings=()=>flowLanguage().replace("render();toast('Language preference saved.')",'saveMobilePreferences()');
const flowNotificationSettings=notificationSettings;notificationSettings=()=>flowNotificationSettings().replace(/onchange="([^=]+)=this.checked"/g,'onchange="$1=this.checked;saveMobilePreferences()"');
let flowOwner=null,preferencesLoaded=false,flowRenderedPage=null;const localFlowRender=render;
function mobileCloseOverlays(){closeInvoicePdf();closeRecentProofModal();closeAcknowledgement();$('#supportTicketViewer')?.remove();$('#mobileBankDialog')?.remove();}
const draftPayment=payment;payment=()=>{
 if(flowRenderedPage!==page||mobileBusy.size)return draftPayment();
 const due=new Set(paymentDueKeys),selected=new Set(paymentSelected),rows=paymentRows.slice(),clear=clearPaymentProof;
 clearPaymentProof=()=>{};let content;try{content=draftPayment();}finally{clearPaymentProof=clear;paymentDueKeys=due;paymentSelected=selected;paymentRows=rows;}
 return content;
};
function mobileCaptureForm(){if(page==='personalInfo'&&!personalInfoEditing)return null;if(flowRenderedPage!==page||mobileBusy.size||!['login','payment','loan','personalInfo','changePassword','support','faq','messages','notifications'].includes(page))return null;const values=[...document.querySelectorAll('#app input[id],#app select[id],#app textarea[id]')].filter(el=>el.type!=='file').map(el=>({id:el.id,value:el.value,checked:el.checked}));const active=document.activeElement;return {values,focus:active?.id,start:active?.selectionStart,end:active?.selectionEnd};}
function mobileRestoreForm(draft){if(!draft)return;for(const v of draft.values){const el=document.getElementById(v.id);if(el){el.value=v.value;if(el.type==='checkbox')el.checked=v.checked;}}const active=document.getElementById(draft.focus);if(active){active.focus({preventScroll:true});try{active.setSelectionRange(draft.start,draft.end)}catch{}}if(page==='payment'){if(file){$('#filename').textContent=file.name;$('#filemeta').textContent=(file.size/1024).toFixed(1)+' KB';$('#paymentDetailsStep').hidden=false;}paymentAllocationChanged();}if(page==='loan'&&$('#loanSubmitButton'))loanUpdate();}
window.addEventListener('message',event=>{if(event.origin===location.origin&&event.source===parent&&event.data?.channel==='loanledger-v41224'&&event.data.type==='session'&&event.data.state==='signed-out'){if(!flowOwner&&!stagingData)return;mobileCloseOverlays();for(const call of mobileCalls.values()){clearTimeout(call.timer);call.reject(Error('Your session ended before the request completed.'));}mobileCalls.clear();if(flowOwner){flowOwner=null;flowRenderedPage=null;}}});

render=()=>{
 let formDraft=mobileCaptureForm();
 if(stagingData){
  const user=stagingData.user,pref=stagingData.preference||{};
  if(flowOwner!==user.id){formDraft=null;personalInfoEditing=false;mobileCloseOverlays();flowRenderedPage=null;flowOwner=user.id;preferencesLoaded=false;mobileKeys.clear();mobileCorrection=null;mobileDeletedId=null;mobileBusy.clear();mobileInvoiceUrls.clear();mobileAttachmentUrls.clear();}
  if(!preferencesLoaded&&stagingData.preference){preferencesLoaded=true;const options=pref.ui_options||{};if(options.theme)applyTheme(options.theme);preferredLanguage=options.language||'English';pushNoticesEnabled=options.push!==false;emailNoticesEnabled=options.email!==false;smsNoticesEnabled=options.sms===true;chatMascotEnabled=true;}
  if(!personalInfoEditing)personalInfo={fullName:[user.firstName,user.lastName].filter(Boolean).join(' ')||user.name,preferredDisplayName:user.nickname||'',email:user.email,phone:user.phone,birthDate:pref.birth_date||'',address:pref.address||'',occupation:pref.occupation||''};
  loanTerms.splice(0,loanTerms.length,...(stagingData.requestRates||[]).map(r=>({months:r.termMonths,rate:r.monthlyRate*100})));if(!loanTerms.some(t=>t.months===loanTerm))loanTerm=loanTerms[0]?.months||3;
  recentPayments=stagingData.payments.map(p=>({...mobilePaymentRecord(p),acknowledgement:stagingAcknowledgement(p)}));
  mostRecentPayment=recentPayments.find(p=>p.id===mostRecentPayment?.id)||null;
  loanRequests.forEach(r=>{const source=stagingData.requests.find(s=>s.id===r.id||s.id===r.uuid);if(source){r.uuid=source.id;r.accountConfirmed=source.accountConfirmed;r.termsAccepted=!!source.consentAt;}});
  disbursementRecords.forEach(r=>{r.uuid=stagingData.disbursements.find(d=>d.disbursementNumber===r.id)?.id;});
  chatMessages=stagingData.messages.filter(m=>!stagingData.hiddenMessages?.includes(m.id)).map(m=>({id:m.id,sender:m.fromAdmin?'lender':'borrower',body:m.body,time:new Date(m.createdAt).toLocaleTimeString('en-PH',{timeZone:'Asia/Manila',hour:'numeric',minute:'2-digit'}),replyTo:m.replyTo,reactions:Object.entries(m.reactions||{}).map(([by,emoji])=>({by:by==='admin'?'lender':by,emoji})),attachment:m.attachmentPath?{name:m.attachmentName,type:m.attachmentType||'application/octet-stream',size:m.attachmentSize,sizeLabel:Math.ceil((m.attachmentSize||0)/1024)+' KB',data:'#',path:m.attachmentPath}:null}));
  supportTicketImages.clear();stagingData.tickets?.forEach(t=>{if(t.attachment_url)supportTicketImages.set(t.ticket_number,t.attachment_url);});
  invoiceGenerated=[...stagingData.invoices.map(i=>({id:i.invoiceNumber,invoiceDate:stagingDate(i.invoiceDate),dueDate:stagingDate(i.dueDate),statusLabel:'Issued invoice',generatedAt:stagingDate(i.createdAt),totalDue:i.totalDue,rows:i.lineItems.map(r=>({...r,transactionDate:r.txnDate,paidDate:r.datePaid}))})),...(stagingData.statements||[]).map(mobileStatementRecord)];
 }
 localFlowRender();mobileRestoreForm(formDraft);flowRenderedPage=page;mobileReadVisibleMessages();
 if(stagingData){
  if(page==='personalInfo'){const email=$('#info-email');if(email){email.disabled=true;email.title='Your lender manages the login email.';}document.querySelector('.info-profile-card small').innerHTML=borrowerAccountDisplayHTML('Account no.');}
  if(page==='invoices'){document.querySelectorAll('button').forEach(b=>{if(b.getAttribute('onclick')==='generateInvoice()')b.textContent='Generate statement';});}
  if(page==='loan'&&!loanRequestsVisible())renderLoanRequestHistory();
  if(page==='loan'){const terms=$('#loanTermsModal p:nth-of-type(2)');if(terms)terms.textContent='Monthly add-on rates: '+loanTerms.map(t=>t.months+' months '+Number(t.rate).toFixed(4)+'%').join(', ')+'.';}
  document.querySelectorAll('.chat-image-attachment').forEach(a=>{const row=a.closest('.chat-row'),id=row?.id.replace('chat-','');if(id){a.onclick=e=>{e.preventDefault();downloadChatAttachment(id)};const cached=mobileAttachmentUrls.get(id);if(cached&&cached.until>Date.now()){a.href=cached.url;a.querySelector('img').src=cached.url;}else mobileCall('attachment-url',{id}).then(r=>{mobileAttachmentUrls.set(id,{url:r.url,until:Date.now()+840000});if(a.isConnected){a.href=r.url;a.querySelector('img').src=r.url}}).catch(()=>{});}});
  if(stagingData.integrationError){const notice=document.createElement('div');notice.className='glass pad';notice.setAttribute('role','alert');notice.textContent=stagingData.integrationError;$('#app')?.prepend(notice);}
 }
};
render();document.body.inert=false;document.body.removeAttribute('data-integration-loading');
