// The same due-date predicates drive the preview and the saved statement.
const statementDatePattern=/^\d{4}-\d{2}-\d{2}$/;
const statementMonthOptions=[3,6,12,18,24].map(month=>[String(month),month+' months']).concat([['all','All time']]);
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
  statementDateMode==='recent'?'<div class="statement-period-current"><span>Period</span><button type="button" id="statementPresetTrigger" aria-haspopup="dialog">'+statementMonthOptions.find(([value])=>value===statementMonths)[1]+' <span aria-hidden="true">›</span></button></div>':'');
 host.querySelector('#statementDateMode').onchange=event=>{
  statementDateMode=event.target.value;applyStatementPeriod(true);
  if(statementDateMode==='recent')openStatementPresetMenu();
 };
 const presetTrigger=host.querySelector('#statementPresetTrigger');
 if(presetTrigger)presetTrigger.onclick=openStatementPresetMenu;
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
 const hint=host.querySelector('#statementRangeHint');
 if(hint)hint.textContent=selected?'Both dates are included.':'Enter a start and end date in order.';
}
function openStatementPresetMenu(){
 if(document.querySelector('dialog[open]'))return;
 const dialog=document.createElement('dialog');
 dialog.className='statement-preset-dialog';dialog.setAttribute('aria-labelledby','statementPresetHeading');
 const point=(angle,radius)=>{
  const radians=angle*Math.PI/180;
  return [(50+Math.cos(radians)*radius).toFixed(2),(50+Math.sin(radians)*radius).toFixed(2)];
 };
 const wedges=statementMonthOptions.map(([value,label],i)=>{
  const angle=i*60-90;
  const angles=Array.from({length:15},(_,step)=>angle-28+step*4);
  const path=[...angles.map(a=>point(a,49)),...angles.reverse().map(a=>point(a,21))];
  const [left,top]=point(angle,35);
  return '<button type="button" class="statement-preset-wedge" data-period="'+value+'" aria-pressed="'+(value===statementMonths)+'" style="clip-path:polygon('+path.map(([x,y])=>x+'% '+y+'%').join(',')+');--label-x:'+left+'%;--label-y:'+top+'%"><span>'+label+'</span></button>';
 }).join('');
 dialog.innerHTML='<h2 id="statementPresetHeading">Preset period</h2><div class="statement-preset-wheel">'+wedges+'<button type="button" class="statement-preset-close">Close</button></div>';
 const close=dialog.querySelector('.statement-preset-close');
 close.onclick=()=>dialog.close();
 dialog.querySelectorAll('[data-period]').forEach(button=>button.onclick=()=>{
  statementMonths=button.dataset.period;applyStatementPeriod(true);dialog.close();
 });
 dialog.addEventListener('close',()=>{
  dialog.remove();
  document.querySelector('#statementPresetTrigger')?.focus({preventScroll:true});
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
.statement-field{display:grid;gap:5px;min-width:0;margin:8px 0;font-size:12px}
.statement-field select,.statement-field input{box-sizing:border-box;width:100%;min-width:0;min-height:40px;padding:7px 9px;border:1px solid var(--line);border-radius:12px;background:var(--surface,#fff);color:var(--ink);font:inherit}
.statement-field :is(select,input):focus-visible,.statement-period-current button:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.statement-period-current{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;margin-bottom:8px}
.statement-period-current button{min-height:36px;padding:5px 10px;border:1px solid var(--line);border-radius:12px;background:var(--soft);color:var(--ink);font:inherit;cursor:pointer}
.statement-preset-dialog{box-sizing:border-box;width:min(354px,calc(100vw - 24px),calc(100dvh - 80px));padding:12px;border:1px solid var(--line);border-radius:24px;background:var(--surface,#fff);color:var(--ink);text-align:center}
.statement-preset-dialog::backdrop{background:#0f203b91;backdrop-filter:blur(5px)}
.statement-preset-dialog h2{font-size:14px;margin:0 0 6px}
.statement-preset-wheel{position:relative;width:100%;aspect-ratio:1}
.statement-preset-wheel button{cursor:pointer;font-family:inherit;line-height:1.15}
.statement-preset-wedge{position:absolute;inset:0;width:100%;height:100%;border:0;background:var(--soft,#e8effa);color:var(--ink)}
.statement-preset-wedge span{position:absolute;left:var(--label-x);top:var(--label-y);translate:-50% -50%;white-space:nowrap;font-size:12px;font-weight:650}
.statement-preset-wedge:is([aria-pressed="true"],:hover,:focus-visible){background:var(--blue);color:#fff}
.statement-preset-close{position:absolute;left:50%;top:50%;translate:-50% -50%;width:34%;aspect-ratio:1;border:1px solid var(--line);border-radius:50%;background:var(--surface,#fff);color:var(--ink);font-size:12px;font-weight:700}
.statement-preset-close:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.statement-range{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.statement-dates{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;max-height:150px;overflow-y:auto}
.statement-dates label{display:flex;align-items:center;gap:4px;min-width:0;min-height:34px;border:1px solid var(--line);border-radius:9px;padding:4px 5px;font-size:11px;line-height:1.2}
.statement-dates input{margin:0;flex:none;width:13px;height:13px}
.history-disbursement-link{width:100%;text-align:left;border:0;background:transparent;color:inherit;cursor:pointer}
.history-disbursement-link:focus-visible{outline:2px solid var(--blue);outline-offset:-2px}
`;
document.head.append(statementFiltersStyle);
