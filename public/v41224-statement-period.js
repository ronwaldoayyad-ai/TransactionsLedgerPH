// The same due-date predicates drive the preview and the saved statement.
const statementDatePattern=/^\d{4}-\d{2}-\d{2}$/;
const statementMonthOptions=[3,6,12,18,24].map(month=>[String(month),month+' months']).concat([['all','All time']]);
let statementDateOwner=null,statementDateMode='selected',statementSelectedDates=new Set();
let statementFrom='',statementTo='',statementMonths='3',statementSort='newest';
function statementAvailableDates(){
 return [...new Set(stagingRows().map(row=>row.dueDate).filter(date=>statementDatePattern.test(date)))].sort();
}
function statementDateSelection(){
 const owner=stagingData?.user?.id||null;
 if(owner!==statementDateOwner){
  statementDateOwner=owner;statementDateMode='selected';statementFrom='';statementTo='';statementMonths='3';statementSort='newest';expandedLists.invoiceItems=false;
  const dates=statementAvailableDates(),today=localToday();
  const first=dates.find(date=>date>=today)||dates.at(-1);
  statementSelectedDates=new Set(first?[first]:[]);
 }
 if(statementDateMode==='selected')return {mode:'selected',dates:statementAvailableDates().filter(date=>statementSelectedDates.has(date))};
 if(statementDateMode==='range'){
  return statementDatePattern.test(statementFrom)&&statementDatePattern.test(statementTo)&&statementFrom<=statementTo?{mode:'range',from:statementFrom,to:statementTo}:null;
 }
 if(statementDateMode==='recent'&&statementMonths!=='all')return {mode:'recent',months:Number(statementMonths)};
 return {mode:'all'};
}
function statementPeriodBounds(months){
 const today=localToday();
 const [year,month,day]=today.split('-').map(Number);
 const start=new Date(Date.UTC(year,month-1-months,1));
 const lastDay=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0)).getUTCDate();
 start.setUTCDate(Math.min(day,lastDay));
 return [start.toISOString().slice(0,10),today];
}
invoiceRows=()=>{
 const selection=statementDateSelection();
 if(!selection)return [];
 const labels={paid:'Paid',cancelled:'Cancelled',refunded:'Refunded',unpaid:'Unpaid',past_due:'Unpaid'};
 const excluded={excludePaid:'Paid',excludeCancelled:'Cancelled',excludeRefunded:'Refunded'}[invoiceExclusion];
 const dates=new Set(selection.dates||[]);
 const [from,to]=selection.mode==='recent'?statementPeriodBounds(selection.months):[selection.from,selection.to];
 return stagingRows().filter(t=>{
  const status=labels[t.status]||stagingStatus(t);
  return statementDatePattern.test(t.dueDate)&&
   (selection.mode==='all'||(selection.mode==='selected'?dates.has(t.dueDate):t.dueDate>=from&&t.dueDate<=to))&&
   (invoiceStatus==='All'||invoiceStatus===status)&&status!==excluded;
 }).slice().sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||String(a.id).localeCompare(String(b.id))).map(t=>({
  description:htmlSafe(t.description),transactionDate:htmlSafe(t.txnDate||''),amount:t.amount,
  status:labels[t.status]||stagingStatus(t),paidDate:htmlSafe(t.datePaid||'—'),dueDate:t.dueDate
 }));
};
renderInvoiceItems=()=>{
 const host=document.querySelector('#invoiceItems');if(!host)return;
 const rows=invoiceRows(),direction=statementSort==='oldest'?1:-1;
 rows.sort((a,b)=>direction*(a.transactionDate.localeCompare(b.transactionDate)||a.dueDate.localeCompare(b.dueDate)));
 const renderRow=row=>{
  const tone={Paid:'paid',Unpaid:'upcoming',Refunded:'refunded',Cancelled:'cancelled'}[row.status]||'upcoming';
  return '<div class="invoice-row statement-transaction"><div><b>'+row.description+'</b><small>Txn '+row.transactionDate+' · Due '+stagingDate(row.dueDate)+'</small>'+(row.paidDate!=='—'?'<small>Paid '+row.paidDate+'</small>':'')+'</div><div class="statement-transaction-value"><span class="transaction-status-tag status-'+tone+'">'+htmlSafe(row.status)+'</span><b>'+cash(row.amount)+'</b></div></div>';
 };
 document.querySelector('#invoiceCount').textContent=countLabel(rows.length,'transaction')+' included';
 const sort='<label class="statement-sort">Sort transactions<select id="statementSort"><option value="newest"'+(statementSort==='newest'?' selected':'')+'>Newest</option><option value="oldest"'+(statementSort==='oldest'?' selected':'')+'>Oldest</option></select></label>';
 host.innerHTML=sort+(rows.length?'<div class="invoice-table">'+pagedBorrowerRows('invoiceItems',rows,renderRow)+'</div>':'<div class="invoice-empty">No transactions match these filters. Try a different status or inclusion option.</div>');
 host.querySelector('#statementSort').onchange=event=>{statementSort=event.target.value;refreshStatementItems();host.querySelector('#statementSort')?.focus({preventScroll:true});};
 const paid=rows.reduce((sum,row)=>sum+(row.status==='Paid'?Number(row.amount)||0:0),0);
 document.querySelector('#invoiceTotals').innerHTML='<div class="invoice-sum"><span>Amount paid to date</span><b>'+cash(paid)+'</b></div><div class="invoice-sum final"><span>Total amount due</span><b>'+cash(invoiceAmountDue(rows))+'</b></div>';
 document.querySelector('#generateInvoice').disabled=!rows.length;
};
const statementDayMilliseconds=86400000;
const statementDayNumber=date=>Date.parse(date+'T00:00:00Z')/statementDayMilliseconds;
const statementDayDate=day=>new Date(day*statementDayMilliseconds).toISOString().slice(0,10);
function bindStatementRange(host){
 const from=host.querySelector('#statementFromDate'),to=host.querySelector('#statementToDate');
 const lower=host.querySelector('#statementFromSlider'),upper=host.querySelector('#statementToSlider');
 const dates=statementAvailableDates();
 if(!dates.length){lower.disabled=true;upper.disabled=true;}
 function sync(){
  const min=statementDayNumber(dates[0]),max=statementDayNumber(dates.at(-1));
  if(!Number.isFinite(min))return;
  for(const slider of [lower,upper]){slider.min=min;slider.max=max;}
  lower.value=from.value?statementDayNumber(from.value):min;
  upper.value=to.value?statementDayNumber(to.value):max;
  lower.setAttribute('aria-valuetext',stagingDate(statementDayDate(Number(lower.value))));
  upper.setAttribute('aria-valuetext',stagingDate(statementDayDate(Number(upper.value))));
 }
 function commit(){
  statementFrom=from.value;statementTo=to.value;sync();refreshStatementItems();
 }
 from.onchange=commit;to.onchange=commit;
 lower.oninput=()=>{
  from.value=statementDayDate(Math.min(Number(lower.value),Number(upper.value)));
  if(!to.value)to.value=statementDayDate(Number(upper.value));
  sync();
 };
 upper.oninput=()=>{
  to.value=statementDayDate(Math.max(Number(upper.value),Number(lower.value)));
  if(!from.value)from.value=statementDayDate(Number(lower.value));
  sync();
 };
 lower.onchange=commit;upper.onchange=commit;
 sync();
}
function statementDateSummary(dates){
 return dates.map(date=>'<span class="statement-selected-date">'+htmlSafe(stagingDate(date))+'</span>').join(' ')||'No due dates selected';
}
function updateStatementDateFilters(){
 const selected=statementDateSelection(),host=document.querySelector('#statementDateFilters');
 if(!host)return;
 const modes=[['selected','Select due dates'],['range','Custom date range'],['recent','Preset period'],['all','All due dates']];
 host.innerHTML='<label class="statement-field">Date selection<select id="statementDateMode">'+modes.map(([mode,label])=>'<option value="'+mode+'"'+(mode===statementDateMode?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
  (statementDateMode==='selected'?'<div class="statement-dates" role="group" aria-label="Available due dates">'+statementAvailableDates().map(date=>'<label><input type="checkbox" value="'+date+'"'+(statementSelectedDates.has(date)?' checked':'')+'> '+htmlSafe(stagingDate(date))+'</label>').join('')+'</div><div id="statementSelectedDatesSummary" class="statement-selected-dates" aria-live="polite" aria-atomic="true">'+statementDateSummary(selected.dates)+'</div>':
  statementDateMode==='range'?'<div class="statement-range"><label class="statement-field">From due date<input type="date" id="statementFromDate" value="'+statementFrom+'"></label><label class="statement-field">To due date<input type="date" id="statementToDate" value="'+statementTo+'"></label></div><div class="statement-range-sliders"><label>Adjust start date<input type="range" id="statementFromSlider" step="1"></label><label>Adjust end date<input type="range" id="statementToSlider" step="1"></label></div><small id="statementRangeHint"></small>':
  statementDateMode==='recent'?'<div class="statement-period-current"><span>Period</span><button type="button" id="statementPresetTrigger" aria-haspopup="dialog">'+statementMonthOptions.find(([value])=>value===statementMonths)[1]+' <span aria-hidden="true">›</span></button></div>':
  statementDateMode==='all'?'<div class="statement-period-current"><span>Status</span><button type="button" id="statementStatusTrigger" aria-haspopup="dialog">'+htmlSafe(invoiceStatus)+'</button></div>':'');
 host.querySelector('#statementDateMode').onchange=event=>{
  statementDateMode=event.target.value;applyStatementPeriod(true);
  if(statementDateMode==='recent')openStatementPresetMenu();
  if(statementDateMode==='all')openStatementStatusMenu();
 };
 const presetTrigger=host.querySelector('#statementPresetTrigger');
 if(presetTrigger)presetTrigger.onclick=openStatementPresetMenu;
 const statusTrigger=host.querySelector('#statementStatusTrigger');
 if(statusTrigger)statusTrigger.onclick=openStatementStatusMenu;
 const allScope=document.querySelector('input[name="invoiceScope"][value="all"]');
 if(allScope)allScope.onchange=()=>{invoiceExclusion='all';applyStatementPeriod();};
 host.querySelectorAll('.statement-dates input').forEach(input=>input.onchange=()=>{
  if(input.checked)statementSelectedDates.add(input.value);else statementSelectedDates.delete(input.value);
  host.querySelector('#statementSelectedDatesSummary').innerHTML=statementDateSummary(statementDateSelection().dates);refreshStatementItems();
 });
 if(statementDateMode==='range')bindStatementRange(host);
 const hint=host.querySelector('#statementRangeHint');
 if(hint)hint.textContent=selected?'Both dates are included.':'Enter a start and end date in order.';
}
function openStatementPresetMenu(){
 openStatementWheel('Preset period','#statementPresetTrigger',statementMonthOptions,statementMonths,value=>{
  statementMonths=value;applyStatementPeriod(true);
 });
}
function openStatementStatusMenu(){
 const options=['All','Paid','Unpaid','Cancelled','Refunded'].map(value=>[value,value]);
 openStatementWheel('Transaction status','#statementStatusTrigger',options,invoiceStatus,value=>{
  invoiceSetStatus(value);refreshStatementItems(true);
 });
}
function openStatementWheel(title,trigger,options,selected,choose){
 if(document.querySelector('dialog[open]'))return;
 const dialog=document.createElement('dialog');
 dialog.className='statement-preset-dialog';dialog.setAttribute('aria-labelledby','statementPresetHeading');
 const point=(angle,radius)=>{
  const radians=angle*Math.PI/180;
  return [(50+Math.cos(radians)*radius).toFixed(2),(50+Math.sin(radians)*radius).toFixed(2)];
 };
 const sweep=360/options.length;
 const wedges=options.map(([value,label],i)=>{
  const angle=i*sweep-90;
  const angles=Array.from({length:15},(_,step)=>angle-sweep/2+2+step*(sweep-4)/14);
  const path=[...angles.map(a=>point(a,49)),...angles.reverse().map(a=>point(a,21))];
  const [left,top]=point(angle,35);
  return '<button type="button" class="statement-preset-wedge" data-period="'+value+'" aria-pressed="'+(value===selected)+'" style="clip-path:polygon('+path.map(([x,y])=>x+'% '+y+'%').join(',')+');--label-x:'+left+'%;--label-y:'+top+'%"><span>'+label+'</span></button>';
 }).join('');
 dialog.innerHTML='<h2 id="statementPresetHeading">'+title+'</h2><div class="statement-preset-wheel">'+wedges+'<button type="button" class="statement-preset-close">Close</button></div>';
 const close=dialog.querySelector('.statement-preset-close');
 function dismiss(){
  if(dialog.classList.contains('is-closing'))return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){dialog.close();return;}
  dialog.classList.add('is-closing');
  setTimeout(()=>{if(dialog.open)dialog.close();},360);
 }
 close.onclick=dismiss;
 dialog.addEventListener('cancel',event=>{event.preventDefault();dismiss();});
 dialog.querySelectorAll('[data-period]').forEach(button=>button.onclick=()=>{
  if(dialog.classList.contains('is-closing'))return;
  choose(button.dataset.period);dismiss();
 });
 dialog.addEventListener('close',()=>{
  dialog.remove();
  document.querySelector(trigger)?.focus({preventScroll:true});
 },{once:true});
 document.body.append(dialog);dialog.showModal();close.focus();
}

function applyStatementPeriod(rebuild=false){
 // Choosing both all-date and all-transaction options clears an earlier status filter.
 if(statementDateSelection()?.mode==='all'&&invoiceExclusion==='all'&&invoiceStatus!=='All')invoiceSetStatus('All');
 refreshStatementItems(rebuild);
}
function refreshStatementItems(rebuild=false){
 expandedLists.invoiceItems=false;
 if(rebuild)updateStatementDateFilters();
 const hint=document.querySelector('#statementRangeHint');
 if(hint)hint.textContent=statementDateSelection()?'Both dates are included.':'Enter a start and end date in order.';
 renderInvoiceItems();
}
renderInvoiceDates=updateStatementDateFilters;
generateInvoice=async()=>{
 if(!invoiceRows().length){toast('Choose a period with matching transactions.');return;}
 const owner=stagingData?.user?.id,dateFilter=statementDateSelection();
 try{
  const result=await mobileSave('statement-create',{dateFilter,status:invoiceStatus,scope:invoiceExclusion},()=>{});
  if(!result||page!=='invoices'||owner!==stagingData?.user?.id)return;
  const statement=mobileStatementRecord(result);
  invoiceGenerated=[statement,...invoiceGenerated.filter(i=>i.id!==statement.id)];
  renderInvoiceHistory();await downloadInvoice(statement.id);
 }catch{}
};

function historyDisbursementRow(record){
 const status=record.acceptedAt?'Accepted':({assigned:'Assigned',draft:'Draft',disbursed:'Disbursed',scheduled:'Scheduled',cancelled:'Cancelled'})[String(record.release||'').toLowerCase()]||'Issued';
 const tone=['Accepted','Disbursed'].includes(status)?'paid':status==='Cancelled'?'cancelled':'upcoming';
 const markup=transactionItem('↑',htmlSafe(record.id),htmlSafe(stagingDate(record.date)),disbursementTotals(record).net,'','Disbursement')
  .replace('</small></div>','</small></div><span class="transaction-status-tag status-'+tone+'">'+status+'</span>');
 return markup.replace(/^<div class="/,'<button type="button" onclick="openHistoryDisbursement('+htmlSafe(JSON.stringify(record.id))+')" class="history-disbursement-link ')
  .replace(/<\/div>$/,'</button>');
}
function openHistoryDisbursement(id){
 if(!disbursementRecord(id))return;
 disbursementSearch=id;expandedLists.disbursements=false;go('disbursements');
 document.querySelector('#app h1')?.setAttribute('tabindex','-1');
 document.querySelector('#app h1')?.focus({preventScroll:true});
}

const statementFiltersStyle=document.createElement('style');
statementFiltersStyle.textContent=`
.statement-field{display:grid;gap:5px;min-width:0;margin:8px 0;font-size:12px}
.statement-field select,.statement-field input{box-sizing:border-box;width:100%;min-width:0;min-height:40px;padding:7px 9px;border:1px solid var(--line);border-radius:12px;background:var(--surface,#fff);color:var(--ink);font:inherit}
.statement-field :is(select,input):focus-visible,.statement-period-current button:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.statement-period-current{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;margin-bottom:8px}
.statement-period-current button{min-height:36px;padding:5px 10px;border:1px solid var(--line);border-radius:12px;background:var(--soft);color:var(--ink);font:inherit;cursor:pointer}
.statement-preset-dialog{box-sizing:border-box;width:min(354px,calc(100vw - 24px),calc(100dvh - 80px));padding:12px;border:1px solid var(--line);border-radius:24px;background:var(--surface,#fff);color:var(--ink);text-align:center}
.statement-preset-dialog::backdrop{background:#0f203b91;backdrop-filter:blur(5px)}
.statement-preset-dialog[open]{animation:statement-preset-enter 440ms cubic-bezier(.2,.75,.25,1) both}
.statement-preset-dialog[open]::backdrop{animation:statement-preset-fade 440ms ease both}
.statement-preset-dialog[open].is-closing{animation:statement-preset-exit 360ms ease-in both}
.statement-preset-dialog[open].is-closing::backdrop{animation:statement-preset-fade-out 360ms ease-in both}
@keyframes statement-preset-enter{from{opacity:0;transform:translateY(8px) scale(.92)}to{opacity:1;transform:none}}
@keyframes statement-preset-exit{from{opacity:1;transform:none}to{opacity:0;transform:translateY(8px) scale(.92)}}
@keyframes statement-preset-fade{from{opacity:0}to{opacity:1}}
@keyframes statement-preset-fade-out{from{opacity:1}to{opacity:0}}
@media(prefers-reduced-motion:reduce){.statement-preset-dialog[open],.statement-preset-dialog[open]::backdrop{animation:none}}
.statement-preset-dialog h2{font-size:14px;margin:0 0 6px}
.statement-preset-wheel{position:relative;width:100%;aspect-ratio:1}
.statement-preset-wheel button{cursor:pointer;font-family:inherit;line-height:1.15}
.statement-preset-wedge{position:absolute;inset:0;width:100%;height:100%;border:0;background:var(--soft,#e8effa);color:var(--ink)}
.statement-preset-wedge span{position:absolute;left:var(--label-x);top:var(--label-y);translate:-50% -50%;white-space:nowrap;font-size:12px;font-weight:650}
.statement-preset-wedge:is([aria-pressed="true"],:hover,:focus-visible){background:var(--blue);color:#fff}
.statement-preset-close{position:absolute;left:50%;top:50%;translate:-50% -50%;width:34%;aspect-ratio:1;border:1px solid var(--line);border-radius:50%;background:var(--surface,#fff);color:var(--ink);font-size:12px;font-weight:700}
.statement-preset-close:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
#deviceHolder .phone-screen #statementDateMode,.statement-field #statementDateMode option{font-size:11px}
.statement-sort{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0 8px;font-size:11px}
.statement-sort select{min-height:34px;padding:4px 8px;font:inherit;border:1px solid var(--line);border-radius:10px;color:var(--ink);background:var(--surface,#fff)}
.invoice-row.statement-transaction{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:start}
.statement-transaction>div:first-child{overflow-wrap:anywhere}
.statement-transaction-value{display:flex;flex-direction:column;align-items:flex-end;gap:4px;text-align:right}
.statement-transaction-value .transaction-status-tag{margin:0}
.statement-range-sliders{display:grid;gap:3px;padding:8px 10px;margin:4px 0 6px;border:1px solid var(--line);border-radius:14px;background:linear-gradient(160deg,var(--soft,#e8effa),var(--surface,#fff))}
.statement-range-sliders label{display:grid;gap:2px;font-size:11px}
.statement-range-sliders input{width:100%;height:26px;margin:0;accent-color:var(--blue)}
.statement-range{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.statement-range input[type="date"]{display:block;-webkit-appearance:none;appearance:none;min-inline-size:0;max-inline-size:100%;width:100%;font-size:12px}
.statement-range input[type="date"]::-webkit-date-and-time-value{min-width:0;text-align:left}
@media(max-width:360px){.statement-range{grid-template-columns:minmax(0,1fr);gap:0}}
.statement-dates{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;max-height:150px;overflow-y:auto}
.statement-dates label{display:flex;align-items:center;gap:4px;min-width:0;min-height:34px;border:1px solid var(--line);border-radius:9px;padding:4px 5px;font-size:11px;line-height:1.2}
.statement-dates input{margin:0;flex:none;width:13px;height:13px}
.statement-selected-dates{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:12px 0 8px;font-size:11px;color:var(--muted)}
.statement-selected-date{display:inline-block;padding:5px 9px;border-radius:999px;background:var(--soft,#e8effa);background:color-mix(in srgb,var(--blue,#2865e8) 22%,var(--surface,#fff));color:var(--ink,#14233d);font-weight:650}
.history-disbursement-link{width:100%;text-align:left;border:0;background:transparent;color:inherit;cursor:pointer}
.history-disbursement-link:focus-visible{outline:2px solid var(--blue);outline-offset:-2px}
`;
document.head.append(statementFiltersStyle);
