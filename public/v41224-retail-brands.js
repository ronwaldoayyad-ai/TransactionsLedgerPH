let retailBrandSource=null,retailBrandIndex=null;
function borrowerBrandIndex(){if(retailBrandSource!==stagingData){retailBrandSource=stagingData;retailBrandIndex={rows:new Map(stagingRows().map(t=>[t.id,t])),loans:new Map((stagingData?.loans||[]).map(l=>[l.id,l])),resolved:new Map(),groups:typeof GroupLogos!=='undefined'?GroupLogos.createGroupLogoResolver(stagingData?.branding?.groupLogos):()=>null}}return retailBrandIndex;}
function borrowerRetailBrand(transaction,loan){const b=stagingData?.branding;if(!b||!transaction)return null;const index=borrowerBrandIndex(),key=loan?.id&&transaction.type==='Installment'?'loan:'+loan.id:'transaction:'+transaction.id;if(!index.resolved.has(key)){const group=index.groups(transaction,loan);index.resolved.set(key,group||(b.ready?RetailBrands.resolveRetailBrand(transaction,loan,b.assignments,b.rules,b.assets):null))}const brand=index.resolved.get(key);if(!brand)return null;return ['group','uploaded'].includes(brand.status)?brand:{...brand,url:RetailBrands.brandLogoUrl(brand.domain,b.clientId,document.body.classList.contains('dark')?'light':undefined)};}
function retailLogoHTML(brand){return brand?.url?'<span class="retail-logo"><span class="retail-logo-fallback" aria-hidden="true">▣</span><img src="'+htmlSafe(brand.url)+'"'+(['group','uploaded'].includes(brand.status)?'':' data-fallback="'+htmlSafe(brand.url.replace('/type/logo','/icon.webp'))+'"')+' alt="'+htmlSafe(brand.name)+' logo" loading="lazy" decoding="async" referrerpolicy="strict-origin-when-cross-origin" onerror="if(this.dataset.fallback){this.src=this.dataset.fallback;delete this.dataset.fallback}else this.remove()"></span>':'';}
const recordsBeforeRetailBrands=transactionRecords;
transactionRecords=()=>recordsBeforeRetailBrands().map(record=>{const index=borrowerBrandIndex(),txn=index.rows.get(record[8]),loan=index.loans.get(txn?.loanId),logo=retailLogoHTML(borrowerRetailBrand(txn,loan));return logo?[logo,...record.slice(1)]:record});
function retailTransactionRowHTML(html,id){const index=borrowerBrandIndex(),txn=index.rows.get(id),logo=retailLogoHTML(borrowerRetailBrand(txn,index.loans.get(txn?.loanId)));return logo?html.replace(/<div class="ico([^"]*)">[\s\S]*?<\/div>/,'<div class="ico has-retail-logo">'+logo+'</div>'):html;}
const breakdownBeforeRetailBrands=transactionBreakdownItems;
transactionBreakdownItems=()=>breakdownBeforeRetailBrands().map(html=>retailTransactionRowHTML(html,html.match(/data-staging-transaction-id="([^"]+)"/)?.[1]));
const activityBeforeRetailBrands=stagingRecentActivity;
stagingRecentActivity=()=>activityBeforeRetailBrands().map(html=>html.includes('data-payment-proof-id=')&&proofSubmissionLogoHTML()?html.replace(/<div class="ico([^"]*)">[\s\S]*?<\/div>/,'<div class="ico has-retail-logo">'+proofSubmissionLogoHTML()+'</div>'):retailTransactionRowHTML(html,html.match(/data-staging-transaction-id="([^"]+)"/)?.[1]));
const historyBeforeRetailBrands=historyAccountRecords;
historyAccountRecords=()=>historyBeforeRetailBrands().map(record=>{const index=borrowerBrandIndex(),txn=index.rows.get(record[10]),logo=retailLogoHTML(borrowerRetailBrand(txn,index.loans.get(txn?.loanId)));return logo?[logo,...record.slice(1)]:record;});
function decorateRetailLogos(){
 document.querySelectorAll('.installment-group-row,.settings-row[onclick^="openInstallment("]').forEach(row=>{const index=Number(row.getAttribute('onclick')?.match(/openInstallment\((\d+)\)/)?.[1]),loan=stagingLoans()[index],txn=stagingIndex().byLoan.get(loan?.id)?.[0],logo=retailLogoHTML(borrowerRetailBrand(txn,loan)),icon=row.querySelector('.ico,.settings-icon');if(logo&&icon){icon.innerHTML=logo;icon.classList.add('has-retail-logo')}});
 document.querySelectorAll('.installment-deck-card').forEach(card=>{const loan=borrowerBrandIndex().loans.get(card.dataset.loan),txn=stagingIndex().byLoan.get(loan?.id)?.[0],logo=retailLogoHTML(borrowerRetailBrand(txn,loan));if(logo&&!card.querySelector('.installment-card-logo')){card.classList.add('has-card-brand');card.insertAdjacentHTML('beforeend','<span class="installment-card-logo">'+logo+'</span>')}});
 const adjustmentLogo=typeof GroupLogos!=='undefined'?retailLogoHTML(GroupLogos.resolveGroupLogo({type:'Straight',transactionGroup:'adjustments'},null,stagingData?.branding?.groupLogos)):'';
 if(adjustmentLogo)document.querySelectorAll('[data-payment-adjustment-id] header>strong:first-child').forEach(title=>{if(!title.querySelector('.retail-logo')){title.classList.add('payment-adjustment-logo-title');title.insertAdjacentHTML('afterbegin',adjustmentLogo)}});
}
const renderBeforeRetailBrands=render;
render=()=>{renderBeforeRetailBrands();decorateRetailLogos()};
function proofSubmissionLogoHTML(){const svg=stagingData?.branding?.groupLogos?.find(r=>r.group_key==='payment_proof_submitted')?.svg,url=typeof GroupLogos!=='undefined'?GroupLogos.groupLogoUrl(svg):null;return retailLogoHTML({status:'group',name:'Payment Proof Submitted',url});}
function proofSubmissionHistoryHTML(){
 if(!stagingData||!['All','Payments'].includes(hf))return '';
 const proofs=(stagingData.payments||[]).filter(p=>!p.userId||p.userId===stagingData.user.id).slice().sort((a,b)=>String(b.submittedAt||'').localeCompare(String(a.submittedAt||''))||String(a.id).localeCompare(String(b.id)));if(!proofs.length)return '';
 const logo=proofSubmissionLogoHTML(),rows=proofs.map(p=>proofSubmissionActivityRow(p,logo||'▣'));
 return '<section class="section proof-submission-history" aria-label="Payment proof submissions"><div class="sectiontitle"><div><h2>Payment proof submissions</h2><small class="muted">Submission records only. Posted payments are listed separately.</small></div><span class="count">'+proofs.length+'</span></div><div class="glass">'+expandableRowsHTML('proof-submission-history',rows,5)+'</div></section>';
}
if(typeof history==='function'){const historyBeforeProofArtwork=history;history=()=>historyBeforeProofArtwork()+proofSubmissionHistoryHTML();}
if(stagingData)render();
