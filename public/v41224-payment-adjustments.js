// Saved cash postings only. Never insert these display rows into debt or credit totals.
function paymentAdjustmentSection(rows,{search='',sort='Newest',filter='All',language='English',paginate=false}={}){
 if(!['All','Payments'].includes(filter))return '';
 const fil=language==='Filipino',q=search.trim().toLowerCase();
 const title=row=>(row.kind==='overpayment'?(fil?'Sobrang bayad para sa ':'Overpayment for '):(fil?'Bahagyang bayad para sa ':'Partial Payment for '))+(row.dueDates.length?row.dueDates.map(stagingDate).join(' · '):(fil?'walang nakatalagang takdang bayaran':'unallocated credit'));
 const items=rows.filter(r=>!q||[title(r),r.reference,r.note,...r.allocations.map(a=>a.description)].join(' ').toLowerCase().includes(q)).slice();
 items.sort((a,b)=>(sort==='Amount: high to low'?Math.abs(b.amount)-Math.abs(a.amount):sort==='Amount: low to high'?Math.abs(a.amount)-Math.abs(b.amount):0)||(sort==='Oldest'?1:-1)*String(a.date).localeCompare(String(b.date)));
 if(!items.length)return '';
 const labels=fil?['Kabuuang dapat bayaran','Natanggap na bayad','Kreditong ginamit','Inilapat sa dapat bayaran','Kabuuang natanggap na bayad','Kabuuang natitirang balanse']:
  ['Total Amount Due','Cash Received','Credit Used','Applied to Dues','Total Cash Received','Total Balance After'];
 const renderTotals=row=>{
  const totals=row.dueTotals??[{cashReceived:row.cashReceived,creditUsed:row.creditUsed,appliedToDues:row.totalApplied}];
  const heading=totals.length>1
   ?'<p>'+ (fil?'Hinati ang bayad at kredito ayon sa halagang inilapat sa bawat takdang petsa.':'Cash and credit are split by the amount applied to each due date.')+'</p>':'';
  return heading+totals.map(total=>{
   const values=[total.totalAmountDue,total.cashReceived,total.creditUsed,total.appliedToDues,total.totalCashReceived,total.totalBalanceAfter];
   return '<div class="payment-allocation-totals">'+(total.dueDate?'<h3>'+htmlSafe(stagingDate(total.dueDate))+'</h3>':'')+
    '<dl>'+labels.map((label,index)=>'<dt>'+label+'</dt><dd>'+(values[index]==null?'—':cash(values[index]))+'</dd>').join('')+'</dl></div>';
  }).join('');
 };
 const renderRow=r=>'<article class="credit-entry'+(r.status==='reversed'?' is-reversed':'')+'" data-payment-adjustment-id="'+htmlSafe(r.id)+'"><header><strong>'+htmlSafe(title(r))+'</strong><b>−'+cash(Math.abs(r.amount))+'</b></header><p class="credit-entry-meta">'+htmlSafe(stagingDate(r.date))+(r.status==='reversed'?' · '+(fil?'Binawi':'Reversed'):'')+(r.reference?' · '+htmlSafe(r.reference):'')+'</p><details><summary>'+(fil?'Detalye ng paglalapat':'Allocation breakdown')+'</summary>'+renderTotals(r)+'<ul>'+r.allocations.map(a=>'<li><strong>'+htmlSafe(a.description)+'</strong>'+(a.dueDate?'<small>'+htmlSafe(stagingDate(a.dueDate))+'</small>':'')+'<dl><dt>'+(fil?'Balanse bago':'Balance before')+'</dt><dd>'+cash(a.beforeBalance)+'</dd><dt>'+(fil?'Inilapat':'Applied')+'</dt><dd>'+cash(a.amount)+'</dd><dt>'+(fil?'Natitirang balanse':'Balance after')+'</dt><dd>'+cash(a.afterBalance)+'</dd></dl></li>').join('')+'</ul></details>'+(r.note?'<p class="credit-entry-note">'+htmlSafe(r.note)+'</p>':'')+'</article>';
 return '<section class="section borrower-payment-adjustments borrower-credit-activity" data-no-translate aria-label="Payment breakdown"><div class="sectiontitle"><h2>'+(fil?'Detalye ng mga bayad':'Payment breakdown')+'</h2></div><p class="muted">'+(fil?'Mula sa naitalang bayad. Kasama na ang mga halagang ito sa iyong balanse.':'From saved postings. These amounts are already reflected in your balance.')+'</p>'+(paginate?pagedBorrowerRows('history-adjustments',items,renderRow):items.map(renderRow).join(''))+'</section>';
}
const adjustmentTransactions=transactions;transactions=()=>insertCreditActivity(adjustmentTransactions(),paymentAdjustmentSection(stagingData?.paymentAdjustments||[],{search:txSearch,sort:txSort,language:preferredLanguage}));
const adjustmentHistory=history;history=()=>insertCreditActivity(adjustmentHistory(),paymentAdjustmentSection(stagingData?.paymentAdjustments||[],{filter:hf,language:preferredLanguage,paginate:true}));
if(['transactions','history'].includes(page))render();
