const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function load(){const c=vm.createContext({stagingData:{paymentAdjustments:[{id:'p',kind:'partial',amount:-100,date:'2026-10-19',dueDates:['2026-11-19','2026-12-19'],allocations:[{description:'<img src=x>',dueDate:'2026-11-19',amount:100,beforeBalance:500,afterBalance:400}],status:'applied',cashReceived:100,creditUsed:0,totalApplied:100,note:'<script>',reference:'P'}]},page:'dashboard',preferredLanguage:'English',txSearch:'',txSort:'Newest',hf:'All',render(){},document:{addEventListener(){},getElementById(){}},pagedBorrowerRows:(_key,rows,renderRow)=>rows.map(renderRow).join(''),transactions:()=>'<h1>Transactions</h1><section>Existing dues</section>',history:()=>'<h1>History</h1><section>Existing payments</section>',insertCreditActivity:(html,section)=>html+section,htmlSafe:v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),stagingDate:v=>v,cash:v=>'PHP '+Number(v).toFixed(2)});vm.runInContext(fs.readFileSync('public/v41224-credit-activity.js','utf8'),c);vm.runInContext(fs.readFileSync('public/v41224-payment-adjustments.js','utf8'),c);return c;}
test('both screens display one negative entry per multi-date posting and escape recorded text',()=>{
 const c=load();for(const screen of ['history','transactions']){const html=c[screen]();assert.match(html,/Partial Payment for 2026-11-19 · 2026-12-19/);assert.match(html,/−PHP 100.00/);assert.equal((html.match(/data-payment-adjustment-id/g)||[]).length,1);assert.doesNotMatch(html,/<img|<script/);assert.match(html,/400.00/);}
});
test('search, filters, reversed state and Filipino wording remain usable',()=>{
 const c=load();c.txSearch='missing';assert.doesNotMatch(c.transactions(),/data-payment-adjustment-id/);c.hf='Fees';assert.doesNotMatch(c.history(),/data-payment-adjustment-id/);c.hf='Payments';c.stagingData.paymentAdjustments[0].status='reversed';assert.match(c.history(),/is-reversed/);c.preferredLanguage='Filipino';assert.match(c.history(),/Bahagyang bayad/);
});

test('Allocation breakdown shows the six totals in order',()=>{
 const c=load();
 c.stagingData.paymentAdjustments[0].dueTotals=[{dueDate:'2026-11-19',totalAmountDue:750,cashReceived:100,creditUsed:30,appliedToDues:130,totalCashReceived:250,totalBalanceAfter:470}];
 assert.match(c.history(),/Total Amount Due<\/dt><dd>PHP 750.00.*Cash Received<\/dt><dd>PHP 100.00.*Credit Used<\/dt><dd>PHP 30.00.*Applied to Dues<\/dt><dd>PHP 130.00.*Total Cash Received<\/dt><dd>PHP 250.00.*Total Balance After<\/dt><dd>PHP 470.00/);
});
