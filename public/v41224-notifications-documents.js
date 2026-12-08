// The approved presentation uses authenticated, borrower-scoped bridge data.
const requestStatusMeta={
 submitted:['Submitted','#2563eb','Your application has been successfully received and is waiting to be picked up for processing.'],
 pending:['Pending / Under Review','#b7791f','Your application has been received and is currently being evaluated.'],
 coordinating:['Coordinating with Bank','#7c3aed','We are verifying your details with the bank to ensure everything is in order.'],
 bank_approved:['Bank Approved','#0891b2','Your loan has been approved by the bank and is being processed for disbursement.'],
 transfer:['Transfer in Progress','#4f46e5','Your funds are on their way to your designated bank account.'],
 completed:['Completed','#059669','Your loan has been successfully processed and the funds have been transferred.'],
 rejected:['Declined / Rejected','#dc2626','Your application has been declined. Contact your lender for details.'],
 canceled:['Canceled','#64748b','This loan request has been canceled.']
};
function requestStatus(value){const key=String(value||'submitted').trim().toLowerCase().replace(/[\s/-]+/g,'_'),aliases={under_review:'pending',pending_under_review:'pending',coordinating_with_bank:'coordinating',transfer_in_progress:'transfer',declined:'rejected',declined_rejected:'rejected',cancelled:'canceled'};return requestStatusMeta[aliases[key]||key]||[String(value),'#64748b',''];}
function manilaTime(value){const date=new Date(value);return Number.isFinite(date.getTime())?date.toLocaleString('en-PH',{timeZone:'Asia/Manila',year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'Date not recorded';}
const historyBeforeTimeline=renderLoanRequestHistory;
renderLoanRequestHistory=()=>{
 historyBeforeTimeline();document.querySelectorAll('.loan-request-card').forEach(card=>{
  const id=card.querySelector('[onclick^="toggleLoanRequest"]')?.getAttribute('onclick').match(/'([^']+)'/)?.[1],request=loanRequests.find(r=>r.id===id);if(!request)return;
  const meta=requestStatus(request.status),badge=card.querySelector('.loan-request-status');if(badge){badge.style.cssText='color:'+meta[1]+';background:'+meta[1]+'12;border-color:'+meta[1]+'44';badge.textContent=(meta[0]==='Completed'?'✓ ':'')+meta[0];}
  const body=card.querySelector('.loan-request-body');body.querySelectorAll(':scope > .pad').forEach(section=>{if(section.querySelector('b')?.textContent==='Status history')section.remove();});
  const events=(stagingData?.requestEvents||[]).filter(e=>e.requestId===request.uuid).slice().sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)||String(b.id).localeCompare(String(a.id)));
  const timeline=document.createElement('section');timeline.className='request-timeline';timeline.innerHTML='<h3>History Timeline</h3>'+(events.length?'<ol>'+expandableRowsHTML('requestTimeline-'+request.uuid,events.map(e=>{const m=requestStatus(e.status),completed=m[0]==='Completed';return '<li data-event-date="'+htmlSafe(e.createdAt)+'"><span class="timeline-marker '+(completed?'complete':'')+'" style="--status-color:'+m[1]+'" aria-label="'+htmlSafe(m[0])+'">'+(completed?'✓':'')+'</span><div><b>'+htmlSafe(m[0])+'</b><p>'+htmlSafe(e.note||m[2])+'</p><small>'+htmlSafe(manilaTime(e.createdAt))+(e.actor?' · by '+htmlSafe(e.actor):'')+'</small></div></li>'; }),5)+'</ol>':'<p class="muted">No recorded status changes yet.</p>');body.append(timeline);
 });
};

// Anchor downloads use the browser's configured destination, without a directory picker.
downloadAppFile=async(source,name,typeHint='application/pdf',_preview=null,isCurrent=()=>true)=>{
 try{const blob=typeof source==='function'?await source():source;if(!(blob instanceof Blob)||!blob.size)throw Error('The file is unavailable.');if(!isCurrent())return false;const url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download=String(name||'download').replace(/[\\/\u0000-\u001f]/g,'_');document.body.append(anchor);setTimeout(()=>URL.revokeObjectURL(url),120000);
 // Let fast downloads paint their loading state before native browser UI opens.
 await new Promise(resolve=>setTimeout(resolve,Math.max(0,600-(performance.now()-fileDownloadStartedAt))));
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));if(!isCurrent()){anchor.remove();URL.revokeObjectURL(url);return false;}toast('Download started.');anchor.click();anchor.remove();return true;}catch(error){toast(error.message||'Unable to download. Please retry.');return false;}
};
async function fetchSavedPaymentProof(id,signal){
 const result=await mobileCall('proof-download',{id}),response=await fetch(result.url,{signal});
 if(!response.ok)throw Error('Unable to open this proof.');
 return {blob:await response.blob(),name:result.name||'payment-proof'};
}
downloadRecentPayment=async id=>{
 const owner=paymentConfirmationOwner(),current=()=>owner&&owner===paymentConfirmationOwner();
 try{
  const {blob,name}=await fetchSavedPaymentProof(id);
  return current()?downloadAppFile(blob,name,blob.type,null,current):false;
 }catch(e){if(current())toast(e.message);return false;}
};
viewRecentPayment=downloadRecentPayment;
showAcknowledgement=id=>{const record=recentPayments.find(p=>p.id===id);if(!record?.acknowledgement)return;closeAcknowledgement();const dialog=document.createElement('dialog');dialog.id='acknowledgementDialog';dialog.className='acknowledgement-dialog';dialog.dataset.recordId=id;dialog.innerHTML='<button class="ack-close" aria-label="Close acknowledgement" onclick="closeAcknowledgement()">×</button><h2>Acknowledgement receipt</h2><p>'+htmlSafe(record.acknowledgement.number)+'</p><p>This receipt acknowledges the submitted proof. Submission status: '+htmlSafe(record.status)+'.</p><button class="primary" onclick="downloadAcknowledgement(\''+htmlSafe(id)+'\')">Download PDF</button>';document.body.append(dialog);dialog.showModal();};
viewAcknowledgement=downloadAcknowledgement;
const invoiceDownloadBefore=flowDownloadInvoice;
downloadInvoice=async id=>{
 const issued=stagingData?.invoices.find(i=>i.invoiceNumber===id);if(!issued)return invoiceDownloadBefore(id);
 try{let url=mobileInvoiceUrls.get(id);if(!url){url=(await mobileCall('issued-invoice',{id:issued.id})).url;mobileInvoiceUrls.set(id,url);}const response=await fetch(url);if(!response.ok)throw Error('Invoice unavailable.');return downloadAppFile(await response.blob(),id+'.pdf');}catch(e){toast(e.message);return false;}
};
viewInvoice=downloadInvoice;
const oldDocumentDisbursementRows=disbursementRows;
disbursementRows=()=>{const host=document.createElement('div');host.innerHTML=oldDocumentDisbursementRows();host.querySelectorAll('button[title="View document"]').forEach(b=>b.remove());host.querySelectorAll('.disbursement-accept-link').forEach(b=>{b.textContent='Review agreement →';b.setAttribute('onclick',b.getAttribute('onclick').replace('viewDisbursement','reviewDisbursementAgreement'));});return host.innerHTML;};
viewDisbursement=downloadDisbursement;
function reviewDisbursementAgreement(id){
 const record=disbursementRecord(id),row=[...document.querySelectorAll('.disbursement-row')].find(row=>row.querySelector('strong')?.textContent===id);if(!record||!row)return;
 const existing=row.querySelector('.disbursement-agreement');if(existing){existing.remove();return;}
 const totals=disbursementTotals(record),agreement=document.createElement('section');agreement.className='disbursement-agreement';agreement.dataset.recordId=id;
 agreement.innerHTML='<h3>Disbursement agreement</h3><p>Gross amount <b>'+cash(record.gross)+'</b></p>'+(record.deductions||[]).map(d=>'<p>'+htmlSafe(d.label||d.name||d.description||'Deduction')+' <b>'+cash(d.amount)+'</b></p>').join('')+'<p>Net proceeds <b>'+cash(totals.net)+'</b></p><p>Receiving account: '+htmlSafe(record.receiving||'See issued document')+'</p><p>Release: '+htmlSafe(record.release)+' · '+htmlSafe(record.mode||'Bank transfer')+'</p><p>Download the issued document for the complete payment instructions. Acceptance acknowledges these terms and does not confirm receipt of funds.</p><label><input class="agreement-consent" type="checkbox" onchange="this.closest(\'section\').querySelector(\'button\').disabled=!this.checked"> I have reviewed the amounts, deductions, receiving account and payment instructions and accept this request.</label><button class="primary" disabled onclick="acceptDisbursement(\''+htmlSafe(id)+'\')">Accept disbursement request</button><p class="agreement-error" role="alert"></p>';row.append(agreement);
}
acceptDisbursement=async id=>{const record=disbursementRecord(id),section=[...document.querySelectorAll('.disbursement-agreement')].find(s=>s.dataset.recordId===id);if(!record||record.acceptedAt||!section?.querySelector('.agreement-consent')?.checked)return;const button=section.querySelector('button');button.disabled=true;try{await mobileCall('disbursement-accept',{id:record.uuid});section.remove();render();toast('Disbursement acknowledgement saved.');}catch(e){section.querySelector('.agreement-error').textContent=e.message;if(button.isConnected)button.disabled=false;}};

const notificationCategories=[['Accounts','🏦'],['Transactions','🧾'],['Service Requests','📄'],['Advisories','📣'],['Promos','🎁'],['Features','📱']];
let notificationFolder='All',notificationSearch='',notificationOnlyUnread=false,notificationReplyId=null,notificationReplyDraft='',notificationActionBusy=new Set(),notificationViewOwner=null,notificationExpandedIds=new Set(),notificationReactionId=null;
function notificationFolderFor(n){const category=String(n.category||'general').toLowerCase();return ({payment:'Transactions',transaction:'Transactions',account:'Accounts',document:'Service Requests',loan:'Service Requests',service:'Service Requests',service_request:'Service Requests',general:'Advisories',advisory:'Advisories',promo:'Promos',promotion:'Promos',feature:'Features'})[category]||'Advisories';}
function notificationTag(n){const meta=stagingData?.notificationCategories?.find(c=>c.value===n.category);return meta?(preferredLanguage==='Filipino'&&meta.filipinoLabel?meta.filipinoLabel:meta.label):({payment:'Payment',document:'Document',account:'Account',general:'General',loan:'Loan'})[n.category]||notificationFolderFor(n);}
function notificationUnread(n){return !notificationReadIds.has(n.id);}
function setNotificationFolder(folder){notificationFolder=notificationFolder===folder?'All':folder;expandedLists.notifications=false;render();}
function filterNotificationSearch(value){notificationSearch=value;expandedLists.notifications=false;const host=$('#notificationFeed');if(host){host.innerHTML=notificationFeedHTML();decoratePaymentDownloads();}}
function notificationFeedHTML(){
 const query=notificationSearch.trim().toLocaleLowerCase(),items=(stagingData?.notifications||[]).filter(n=>(notificationFolder==='All'||notificationFolderFor(n)===notificationFolder)&&(!notificationOnlyUnread||notificationUnread(n))&&(!query||[n.title,n.body,notificationTag(n)].join(' ').toLocaleLowerCase().includes(query))).slice().sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)||String(b.id).localeCompare(String(a.id)));
 return items.length?expandableRowsHTML('notifications',items.map(n=>{
  const reaction=stagingData.notificationReactions?.find(r=>r.notification_id===n.id)?.emoji,expanded=notificationExpandedIds.has(n.id),busy=notificationActionBusy.has(n.id),attachments=Array.isArray(n.attachments)?n.attachments:[],replies=(stagingData.messages||[]).filter(m=>m.notificationId===n.id);
  return '<article class="notification-card '+(notificationUnread(n)?'is-unread':'')+'" data-notification-id="'+htmlSafe(n.id)+'"><div class="notification-card-head"><span class="notification-card-dot" aria-hidden="true"></span><span class="notification-tag">'+htmlSafe(notificationTag(n))+'</span><b>'+htmlSafe(n.title)+'</b><button class="notification-read-control" aria-label="'+(notificationUnread(n)?'Mark read':'Mark unread')+'" onclick="toggleNotificationRead(\''+n.id+'\')">'+(notificationUnread(n)?'✓':'↺')+'</button></div><p class="notification-message '+(expanded?'expanded':'')+'">'+htmlSafe(n.body)+'</p>'+(String(n.body||'').length>160?'<button class="link notification-expand" onclick="toggleNotificationExpanded(\''+n.id+'\')">'+(expanded?'Show less':'Show more')+'</button>':'')+'<small class="notification-date">◷ '+htmlSafe(manilaTime(n.createdAt))+' PHT</small><div class="notification-actions"><button class="secondary" onclick="openNotificationReply(\''+n.id+'\')">✉ Reply'+(replies.length?' · '+replies.length:'')+'</button>'+attachments.map((f,i)=>'<button class="secondary" onclick="downloadNotificationAttachment(\''+n.id+'\','+i+')">⇩ '+htmlSafe(f.name||'Download attachment')+'</button>').join('')+'</div><button class="notification-reaction-toggle" aria-label="'+(reaction?'Change reaction':'Add reaction')+'" aria-expanded="'+(notificationReactionId===n.id)+'" onclick="toggleNotificationReactions(\''+n.id+'\')">'+(reaction||'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="10" cy="12" r="8"/><path d="M6 14q4 5 8 0M7 9h.01M13 9h.01M19 2v6M16 5h6"/></svg>')+'<span>'+(reaction?'Your reaction':'React')+'</span></button>'+(notificationReactionId===n.id?'<div class="notification-reactions" aria-label="Choose a reaction">'+['👍','❤️','😂','😮','😢','🙏'].map(emoji=>'<button aria-label="React '+emoji+'" aria-pressed="'+(reaction===emoji)+'" '+(busy?'disabled':'')+' onclick="reactToNotification(\''+n.id+'\',\''+emoji+'\')">'+emoji+'</button>').join('')+'</div>':'')+(notificationReplyId===n.id?'<form class="notification-reply" onsubmit="submitNotificationReply(event,\''+n.id+'\')"><label for="notificationReplyBody">Reply to your lender</label><textarea id="notificationReplyBody" maxlength="2000" required oninput="notificationReplyDraft=this.value">'+htmlSafe(notificationReplyDraft)+'</textarea><div><button class="primary" '+(busy?'disabled':'')+'>'+(busy?'Sending…':'Send reply')+'</button><button class="secondary" type="button" onclick="notificationReplyId=null;notificationReplyDraft=\'\';render()">Cancel</button></div><p id="notificationReplyError" role="alert"></p></form>':'')+'</article>';
 }),5).replace('Show fewer','Show less'):'<div class="glass pad notification-empty">No matching notifications.</div>';
}
notificationInbox=()=>{
 const items=stagingData?.notifications||[],unread=items.filter(notificationUnread).length;
 return head('Notifications',unread+' unread update'+(unread===1?'':'s')+' for your account')+'<label class="notification-search"><span aria-hidden="true">⌕</span><input id="notificationSearch" type="search" placeholder="Search notifications" aria-label="Search notifications" value="'+htmlSafe(notificationSearch)+'" oninput="filterNotificationSearch(this.value)"></label><nav class="notification-category-grid" aria-label="Notification categories">'+notificationCategories.map(([name,icon])=>{const count=items.filter(n=>notificationFolderFor(n)===name&&notificationUnread(n)).length;return '<button class="notification-category '+(notificationFolder===name?'active':'')+'" data-notification-filter="'+name+'" aria-pressed="'+(notificationFolder===name)+'" aria-label="'+name+(count?', '+count+' unread notifications':'')+'" onclick="setNotificationFolder(\''+name+'\')"><span class="notification-category-icon" aria-hidden="true">'+icon+(count?'<span class="notification-filter-badge">'+count+'</span>':'')+'</span><b>'+name+'</b></button>';}).join('')+'</nav><div class="notification-toolbar"><button class="link" onclick="notificationFolder=\'All\';notificationOnlyUnread=false;notificationSearch=\'\';render()">All notifications</button><label><input type="checkbox" '+(notificationOnlyUnread?'checked':'')+' onchange="notificationOnlyUnread=this.checked;render()"> Unread only</label></div><div class="notification-bulk-actions"><button class="link" onclick="markAllNotificationsRead()" '+(!unread?'disabled':'')+'>Mark all as read</button><button class="link" onclick="markAllNotificationsUnread()" '+(unread===items.length?'disabled':'')+'>Mark all as unread</button></div><section id="notificationFeed" aria-label="Notifications">'+notificationFeedHTML()+'</section>';
};
toggleNotificationExpanded=id=>{if(notificationExpandedIds.has(id))notificationExpandedIds.delete(id);else notificationExpandedIds.add(id);render();};
function openNotificationReply(id){notificationReplyId=id;notificationReplyDraft='';render();$('#notificationReplyBody')?.focus();}
async function submitNotificationReply(event,id){event.preventDefault();if(notificationActionBusy.has(id))return;const body=$('#notificationReplyBody')?.value.trim()||'';if(!body){$('#notificationReplyError').textContent='Write a reply first.';return;}notificationActionBusy.add(id);render();try{await mobileCall('notification-reply',{id,body});notificationReplyId=null;notificationReplyDraft='';render();toast('Reply sent to your lender.');}catch(e){$('#notificationReplyError')?.replaceChildren(document.createTextNode(e.message));}finally{notificationActionBusy.delete(id);const button=$('.notification-reply .primary');if(button){button.disabled=false;button.textContent='Send reply';}}}
function toggleNotificationReactions(id){notificationReactionId=notificationReactionId===id?null:id;const feed=$('#notificationFeed');if(feed){feed.innerHTML=notificationFeedHTML();decoratePaymentDownloads();}}
async function reactToNotification(id,emoji){if(notificationActionBusy.has(id))return;notificationActionBusy.add(id);notificationReactionId=null;try{const result=await mobileCall('notification-react',{id,emoji});stagingData.notificationReactions=(stagingData.notificationReactions||[]).filter(r=>r.notification_id!==id);if(result.emoji)stagingData.notificationReactions.push({notification_id:id,user_id:stagingData.user.id,emoji:result.emoji});render();}catch(e){toast(e.message);}finally{notificationActionBusy.delete(id);if(page==='notifications')$('#notificationFeed').innerHTML=notificationFeedHTML();}}
async function downloadNotificationAttachment(id,index){try{const record=stagingData?.notifications.find(n=>n.id===id),file=record?.attachments?.[index];if(!file||!/^data:(image\/(jpeg|png|webp|gif|bmp|avif)|application\/(pdf|msword|vnd.openxmlformats-officedocument.wordprocessingml.document));base64,/.test(file.dataUrl||''))throw Error('This attachment is unavailable.');const response=await fetch(file.dataUrl);await downloadAppFile(await response.blob(),file.name||'attachment');}catch(e){toast(e.message);}}

let supportFormOwner;
function syncSupportFormOwner(){
 const owner=stagingData?.user?.id||null;
 if(supportFormOwner!==owner){supportFormOwner=owner;supportDraft={email:owner?stagingData.user.email||'':'',topic:owner?'Account question':'Unable to log in',description:''};supportAttachment=null;supportTouched.clear();supportNotice='';supportSubmitTask=null;}
}
const supportErrorBeforeLimits=supportFieldError;
supportFieldError=key=>{const value=String(supportDraft[key]||'').trim(),error=supportErrorBeforeLimits(key);if(error)return error;if(key==='description'&&value.length<10)return 'Describe the issue in at least 10 characters.';if(key==='description'&&String(supportDraft.description||'').length>2000)return 'Keep the description within 2,000 characters.';if(key==='email'&&value.length>254)return 'Keep the email address within 254 characters.';return '';};
updateSupportValidation=key=>{const error=supportTouched.has(key)?supportFieldError(key):'',prefix=key==='email'?'supportEmail':'supportDescription';$('#'+prefix)?.setAttribute('aria-invalid',String(!!error));$('#'+prefix+'Field')?.classList.toggle('support-invalid',!!error);const message=$('#'+prefix+'Error');if(message)message.textContent=error;return !supportFieldError(key);};
submitSupportRequest=async event=>{
 event.preventDefault();if(supportSubmitTask!==null||supportUploadTask!==null)return;
 supportDraft={email:$('#supportEmail').value.trim(),topic:$('#supportTopic').value,description:$('#supportDescription').value};supportTouched.add('email');supportTouched.add('description');const validEmail=updateSupportValidation('email'),validDescription=updateSupportValidation('description');
 if(!validEmail||!validDescription){supportNotice=supportFieldError('email')||supportFieldError('description');$('#supportFormNotice').textContent=supportNotice;$('#'+(!validEmail?'supportEmail':'supportDescription'))?.focus();return;}
 const duplicate=duplicateSupportTicket();if(stagingData&&duplicate){showSupportDuplicateGuard(duplicate);return;}
 const owner=supportFormOwner,task={owner},action=stagingData?'support-submit':'guest-support',payload={...supportDraft,description:supportDraft.description.trim(),file:supportAttachment?{name:supportAttachment.name,data:supportAttachment.data}:null};supportSubmitTask=task;supportNotice='Submitting your request…';$('#supportFields').disabled=true;$('#supportSubmit').disabled=true;$('#supportSubmit').setAttribute('aria-busy','true');$('#supportSubmit').textContent='Submitting…';$('#supportFormNotice').textContent=supportNotice;
 try{const ticket=await mobileCall(action,payload,{timeoutMs:20000});if(supportFormOwner!==owner||supportSubmitTask!==task)return;if(!ticket?.ticket_number)throw Error('The submission could not be confirmed. Retry with the same details.');
  if(stagingData&&ticket.id){stagingData={...stagingData,tickets:[ticket,...(stagingData.tickets||[]).filter(t=>t.id!==ticket.id)]};stagingSnapshotKey=null;}
  supportDraft={email:payload.email,topic:payload.topic,description:''};supportAttachment=null;supportTouched.clear();supportNotice='Ticket '+ticket.ticket_number+' submitted. Your support team can now review it.';flowRenderedPage=null;render();await showSupportConfirmation(ticket,payload,owner);
 }catch(e){if(supportFormOwner!==owner||supportSubmitTask!==task)return;supportNotice=e.message||'Unable to submit. Please retry.';const notice=$('#supportFormNotice');if(notice)notice.textContent=supportNotice;}
 finally{if(supportFormOwner===owner&&(supportSubmitTask===task||supportSubmitTask===null)){supportSubmitTask=null;const fields=$('#supportFields'),button=$('#supportSubmit');if(fields)fields.disabled=false;if(button){button.disabled=false;button.removeAttribute('aria-busy');button.textContent='Submit to Contact Support';}}}
};
const renderBeforeDocuments=render;
render=()=>{
 syncSupportFormOwner();
 const owner=stagingData?.user.id||null;if(notificationViewOwner!==owner){notificationViewOwner=owner;notificationFolder='All';notificationSearch='';notificationOnlyUnread=false;notificationReplyId=null;notificationReplyDraft='';notificationReactionId=null;notificationActionBusy.clear();notificationExpandedIds.clear();}
 renderBeforeDocuments();
 document.querySelectorAll('button[onclick^="viewRecentPayment"],button[onclick^="showAcknowledgement"]').forEach(b=>b.remove());
 document.querySelectorAll('button[onclick^="viewInvoice"]').forEach(b=>{b.setAttribute('onclick',b.getAttribute('onclick').replace('viewInvoice','downloadInvoice'));b.textContent='Download PDF';});
 document.querySelectorAll('.recent-payments-heading p').forEach(p=>p.textContent='Download proofs and acknowledgement receipts');
 if(page==='support'&&supportSubmitTask!==null){$('#supportSubmit').textContent='Submitting…';$('#supportSubmit').disabled=true;}
};
const recentBeforeDocuments=renderRecentPayments;renderRecentPayments=()=>{recentBeforeDocuments();document.querySelectorAll('#recentPaymentsPanel button[onclick^="viewRecentPayment"],#recentPaymentsPanel button[onclick^="showAcknowledgement"]').forEach(b=>b.remove());};
const historyBeforeDocuments=renderInvoiceHistory;renderInvoiceHistory=()=>{historyBeforeDocuments();document.querySelectorAll('#invoiceHistoryList button[onclick^="viewInvoice"]').forEach(b=>{b.setAttribute('onclick',b.getAttribute('onclick').replace('viewInvoice','downloadInvoice'));b.textContent='Download PDF';});decoratePaymentDownloads();};
render();

// Shared feedback begins before network fetches or PDF generation.
let fileDownloadBusy=false,fileDownloadStartedAt=0;
async function fileDownloadFeedback(work){
 if(fileDownloadBusy){toast('A download is already being prepared.');return false;}
 fileDownloadBusy=true;fileDownloadStartedAt=performance.now();const buttons=[...document.querySelectorAll('.download-file-action')].map(button=>({button,disabled:button.disabled}));buttons.forEach(({button})=>{button.disabled=true;button.setAttribute('aria-busy','true')});const status=document.createElement('div');status.className='file-download-loading';status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.innerHTML='<span class="file-download-spinner" aria-hidden="true"></span>Preparing your download…';(document.querySelector('dialog[open]')||document.body).append(status);
 try{await new Promise(resolve=>requestAnimationFrame(resolve));return await work()}catch(error){toast(error.message||'Unable to download. Please retry.');return false}finally{fileDownloadBusy=false;status.remove();buttons.forEach(({button,disabled})=>{if(button.isConnected){button.disabled=disabled;button.removeAttribute('aria-busy')}})}
}
downloadChatAttachment=async id=>{try{const result=await mobileCall('attachment-url',{id}),message=chatMessages.find(m=>m.id===id),response=await fetch(result.url);if(!response.ok)throw Error('Unable to download attachment.');return downloadAppFile(await response.blob(),message?.attachment?.name||'attachment');}catch(error){toast(error.message);return false}};
function wrapDocumentDownload(original){return (...args)=>fileDownloadFeedback(()=>original(...args));}
downloadRecentPayment=wrapDocumentDownload(downloadRecentPayment);
downloadAcknowledgement=wrapDocumentDownload(downloadAcknowledgement);
downloadInvoice=wrapDocumentDownload(downloadInvoice);
downloadDisbursement=wrapDocumentDownload(downloadDisbursement);
downloadLoanDisclosure=wrapDocumentDownload(downloadLoanDisclosure);
downloadChatAttachment=wrapDocumentDownload(downloadChatAttachment);
downloadNotificationAttachment=wrapDocumentDownload(downloadNotificationAttachment);
viewRecentPayment=downloadRecentPayment;viewAcknowledgement=downloadAcknowledgement;viewInvoice=downloadInvoice;viewDisbursement=downloadDisbursement;
function decoratePaymentDownloads(){
 const icon='<svg class="download-file-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g class="download-icon-arrow"><path d="M12 3v12m-4-4 4 4 4-4"/></g><path d="M5 16v4h14v-4"/></svg>';
 const kinds={downloadRecentPayment:'Proof',downloadAcknowledgement:'Receipt',downloadPaymentConfirmation:'Confirmation',downloadInvoice:'Invoice',downloadDisbursement:'Disbursement',downloadLoanDisclosure:'Loan summary',downloadChatAttachment:'Attachment',downloadNotificationAttachment:'Attachment'};
 document.querySelectorAll('button[onclick]').forEach(button=>{const action=button.getAttribute('onclick').match(/^(download\w+)\(/)?.[1],kind=kinds[action];if(!kind)return;const oldLabel=button.getAttribute('aria-label')||button.textContent.trim().replace(/^[⇩↓▤]+\s*/,'');if(!button.hasAttribute('aria-label'))button.setAttribute('aria-label',oldLabel==='Download AR'?'Download receipt':oldLabel);button.classList.add('download-file-action');button.classList.remove('payment-file-action');button.innerHTML=icon+'<span>'+kind+'</span>';button.title=button.getAttribute('aria-label');});
}

const fileActionsRender=render;render=()=>{fileActionsRender();decoratePaymentDownloads()};
const fileActionsRecent=renderRecentPayments;renderRecentPayments=()=>{fileActionsRecent();decoratePaymentDownloads()};
decoratePaymentDownloads();
const feedbackAnchorDownload=downloadAppFile;downloadAppFile=(...args)=>fileDownloadBusy?feedbackAnchorDownload(...args):fileDownloadFeedback(()=>feedbackAnchorDownload(...args));
const consistentReceiptDialog=showAcknowledgement;showAcknowledgement=(...args)=>{consistentReceiptDialog(...args);decoratePaymentDownloads()};
const consistentFooter=appFooter;appFooter=()=>consistentFooter().replace('Terms & Condition','Terms &amp; conditions');
const toastBeforeModalFeedback=toast;toast=message=>{toastBeforeModalFeedback(message);const dialog=document.querySelector('dialog[open]');if(!dialog)return;dialog.querySelector('.download-result-toast')?.remove();const notice=document.createElement('div');notice.className='download-result-toast';notice.setAttribute('role','status');notice.textContent=message;dialog.append(notice);setTimeout(()=>notice.remove(),2600)};
