// The same due-date predicates drive the preview and the saved statement.
const statementDatePattern=/^\d{4}-\d{2}-\d{2}$/;
const statementMonthOptions=[3,6,12,18,24];
let statementDateOwner=null,statementDateMode='selected',statementSelectedDates=new Set();
let statementFrom='',statementTo='',statementMonths='3';
function statementAvailableDates(){
 return [...new Set(stagingRows().map(row=>row.dueDate).filter(date=>statementDatePattern.test(date)))].sort();
}
function statementDateSelection(){
 const owner=stagingData?.user?.id||null;
 if(owner!==statementDateOwner){
  statementDateOwner=owner;statementDateMode='selected';statementFrom='';statementTo='';statementMonths='3';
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
function updateStatementDateFilters(){
 const selected=statementDateSelection(),host=document.querySelector('#statementDateFilters');
 if(!host)return;
 const modes=[['selected','Select due dates'],['range','Custom date range'],['recent','Preset period'],['all','All due dates']];
 host.innerHTML='<label class="statement-field">Date selection<select id="statementDateMode">'+modes.map(([mode,label])=>'<option value="'+mode+'"'+(mode===statementDateMode?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
  (statementDateMode==='selected'?'<div class="statement-dates" role="group" aria-label="Available due dates">'+statementAvailableDates().map(date=>'<label><input type="checkbox" value="'+date+'"'+(statementSelectedDates.has(date)?' checked':'')+'> '+htmlSafe(stagingDate(date))+'</label>').join('')+'</div><small>'+selected.dates.length+' selected</small>':
  statementDateMode==='range'?'<div class="statement-range"><label class="statement-field">From due date<input type="date" id="statementFromDate" value="'+statementFrom+'"></label><label class="statement-field">To due date<input type="date" id="statementToDate" value="'+statementTo+'"></label></div><small id="statementRangeHint"></small>':
  statementDateMode==='recent'?'<div class="statement-field"><span>Period</span><div class="statement-presets" role="group" aria-label="Preset period">'+[...statementMonthOptions.map(month=>[String(month),month+' months']),['all','All time']].map(([value,label])=>'<button type="button" class="statement-preset'+(value===statementMonths?' active':'')+'" data-statement-months="'+value+'" aria-pressed="'+(value===statementMonths)+'">'+label+'</button>').join('')+'</div></div>':'');
 host.querySelector('#statementDateMode').onchange=event=>{statementDateMode=event.target.value;applyStatementPeriod(true);};
 const allScope=document.querySelector('input[name="invoiceScope"][value="all"]');
 if(allScope)allScope.onchange=()=>{invoiceExclusion='all';applyStatementPeriod();};
 host.querySelectorAll('.statement-dates input').forEach(input=>input.onchange=()=>{
  if(input.checked)statementSelectedDates.add(input.value);else statementSelectedDates.delete(input.value);
  host.querySelector('small').textContent=statementDateSelection().dates.length+' selected';refreshStatementItems();
 });
 const fromInput=host.querySelector('#statementFromDate'),toInput=host.querySelector('#statementToDate');
 if(fromInput&&toInput){
  const refresh=()=>{statementFrom=fromInput.value;statementTo=toInput.value;refreshStatementItems();};
  fromInput.onchange=refresh;toInput.onchange=refresh;
 }
 const presets=host.querySelectorAll('[data-statement-months]');
 presets.forEach(button=>button.onclick=()=>{
  statementMonths=button.dataset.statementMonths;
  presets.forEach(preset=>{
   const active=preset===button;preset.classList.toggle('active',active);preset.setAttribute('aria-pressed',String(active));
  });
  applyStatementPeriod();
 });
 const hint=host.querySelector('#statementRangeHint');
 if(hint)hint.textContent=selected?'Both dates are included.':'Enter a start and end date in order.';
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
 const markup=transactionItem('↑',htmlSafe(record.id),htmlSafe(stagingDate(record.date)+(record.release?' · '+record.release:'')),disbursementTotals(record).net,'','Disbursement');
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
.statement-field{display:grid;gap:5px;min-width:0;margin:8px 0}
.statement-field select,.statement-field input{box-sizing:border-box;width:100%;min-width:0;min-height:42px;padding:8px 10px;border:1px solid var(--line);border-radius:12px;background:var(--surface,#fff);color:var(--ink);font:inherit}
.statement-field :is(select,input):focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.statement-presets{display:flex;gap:7px;flex-wrap:wrap}
.statement-presets button{border:1px solid var(--line);border-radius:999px;padding:7px 12px;background:var(--surface,#fff);color:var(--ink);white-space:nowrap;font:inherit;cursor:pointer}
.statement-presets button.active{background:var(--blue);border-color:var(--blue);color:#fff}
.statement-presets button:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.statement-range{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.statement-dates{display:flex;flex-wrap:wrap;gap:7px;max-height:150px;overflow-y:auto}
.statement-dates label{display:flex;align-items:center;gap:4px;border:1px solid var(--line);border-radius:9px;padding:6px 8px}
.history-disbursement-link{width:100%;text-align:left;border:0;background:transparent;color:inherit;cursor:pointer}
.history-disbursement-link:focus-visible{outline:2px solid var(--blue);outline-offset:-2px}
`;
document.head.append(statementFiltersStyle);
