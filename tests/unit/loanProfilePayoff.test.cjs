const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const source=fs.readFileSync('public/v41224-enhancements.js','utf8')
const c=vm.createContext({})
vm.runInContext(source.slice(source.indexOf('// PROFILE PAYOFF CORE'),source.indexOf('// PROFILE PAYOFF UI')),c)
const fixture=()=>({user:{id:'owner'},loans:[
 {id:'a',userId:'owner',label:'Cash',principal:1000},{id:'b',userId:'owner',label:'Retail',principal:300},
 {id:'foreign',userId:'other',principal:999},{id:'cancel',status:'cancelled',principal:500}],
 transactions:[
 {id:'a-1',loanId:'a',type:'Installment',status:'paid',amount:500,dueDate:'2026-10-25',datePaid:'2026-10-24'},
 {id:'a-2',loanId:'a',type:'Installment',status:'unpaid',originalAmount:500,paidAmount:100,remainingAmount:400,amount:400,dueDate:'2026-12-25'},
 {id:'a-3',loanId:'a',type:'Installment',status:'unpaid',amount:400,dueDate:'2027-02-25'},
 {id:'a-4',loanId:'a',type:'Installment',status:'refunded',amount:900},
 {id:'b-1',loanId:'b',type:'Installment',status:'paid',amount:300,dueDate:'2026-09-25',datePaid:'2026-09-26'},
 {id:'foreign-1',loanId:'foreign',userId:'other',type:'Installment',status:'unpaid',amount:900},
 {id:'foreign-2',loanId:'a',userId:'other',type:'Installment',status:'unpaid',amount:900},
 {id:'cancel-1',loanId:'cancel',type:'Installment',status:'unpaid',amount:900},
 {id:'straight',type:'Straight',status:'unpaid',amount:900}
 ]})
test('consolidated installment progress uses owned eligible rows, partial application and original cents',()=>{
 const data=fixture(),before=JSON.stringify(data),m=c.profilePayoffModel(data),totals=c.profilePayoffTotals(m.plans)
 assert.equal(m.plans.length,2);assert.equal(m.active.length,1);assert.equal(m.closed.length,1);assert.equal(m.straight,1)
 assert.equal(totals.original,170000);assert.equal(totals.paid,90000);assert.equal(totals.remaining,80000)
 assert.equal(c.profilePayoffTotals(m.active).paid,60000)
 assert.equal(JSON.stringify(data),before)
})
test('payoff schedule preserves overdue and irregular scheduled payments and caps a lump sum',()=>{
 const rows=c.profilePayoffRows(c.profilePayoffModel(fixture()).active),schedule=c.profilePayoffSchedule(rows,'2026-12-13')
 assert.equal(schedule.total,80000);assert.equal(schedule.end,2);assert.equal(schedule.average,26667)
 const baseline=c.profilePayoffProjection(schedule),faster=c.profilePayoffProjection(schedule,20000,10000)
 assert.equal(baseline.finish,2);assert.equal(faster.finish,1);assert.equal(faster.balance,0)
 const full=c.profilePayoffProjection(schedule,999999,1000)
 assert.equal(full.upfront,80000);assert.equal(full.balance,0);assert.equal(full.finish,0)
 assert.ok(Array.from(faster.points).every(n=>n>=0))
})
test('target payments use integer cents and a smaller final payment; missing dates do not fabricate a payoff date',()=>{
 const target=c.profilePayoffTarget(61388889,18)
 assert.equal(target.monthly,3410494);assert.equal(target.monthly*17+target.final,61388889)
 assert.equal(target.points.at(-1),0)
 const schedule=c.profilePayoffSchedule([{remaining:1000,due:''}],'2026-12-13')
 assert.equal(schedule.undated,1000);assert.equal(c.profilePayoffProjection(schedule).finish,null)
 assert.equal(c.profilePayoffProjection(schedule,1000).finish,0)
})
test('pace uses verified dated installments, not proofs or undated paid rows, and excludes due-today unpaid rows',()=>{
 const m=c.profilePayoffModel(fixture()),rows=m.plans.flatMap(p=>p.rows)
 rows.push({status:'paid',due:'2026-11-25',paidDate:'',original:1000,paid:1000},{status:'unpaid',due:'2026-12-13',paidDate:'',original:2000,paid:0})
 const pace=c.profilePayoffPace(rows,'2026-12-13','six')
 assert.equal(pace.total,80000);assert.equal(pace.onTime,1);assert.equal(pace.matured,2);assert.equal(pace.unknown,1);assert.equal(pace.percent,50)
})

test('payoff PDFs use current report details for all four modes and reconcile each projected schedule',()=>{
 const html=fs.readFileSync('public/borrower-v4.12.24.html','utf8')
 vm.runInContext(html.split('\n').find(line=>line.startsWith('function pdfText(')),c)
 const scenario=source.slice(source.indexOf('function profilePayoffSelection('),source.indexOf('function profilePayoffChart('))
 vm.runInContext(scenario,c)
 vm.runInContext(source.slice(source.indexOf('function profilePayoffMonthLabel('),source.indexOf('function profilePayoffRing(')),c)
 vm.runInContext(source.slice(source.indexOf('// PAYOFF REPORT'),source.indexOf('function profilePayoffDocument(')),c)
 for(const mode of ['extra','target','percent','full']){
  const state={owner:'owner',plan:'all',mode,months:18,percent:25,extra:100,lump:200}
  const scenario=c.profilePayoffScenario(c.profilePayoffModel(fixture()),state,'2026-12-13')
  const report=c.profilePayoffReportData(scenario,state,'2026-12-13','Test Borrower','TEST')
  assert.equal(report.rows.length,2);assert.equal(report.total,80000)
  assert.equal(report.schedule.reduce((sum,row)=>sum+row.payment,0),80000)
  assert.equal(report.schedule.at(-1).balance,0)
  const pdf=c.profilePayoffPdfSource(report)
  assert.ok(pdf.startsWith('%PDF-1.4'))
  assert.match(pdf,/COVERED TRANSACTIONS/)
  assert.match(pdf,/a-2/)
  assert.match(pdf,/PHP 800\.00/)
  assert.doesNotMatch(pdf,/foreign-1|cancel-1/)
  const xref=Number(pdf.match(/startxref\n(\d+)/)[1])
  assert.equal(pdf.slice(xref,xref+4),'xref')
  assert.equal(Buffer.byteLength(pdf),pdf.length,'ASCII PDF offsets must match byte lengths')
 }
})
test('long payoff PDF paginates covered transactions without dropping the final record',()=>{
 const scenario=c.profilePayoffScenario(c.profilePayoffModel(fixture()),{plan:'all',mode:'full'},'2026-12-13')
 const report=c.profilePayoffReportData(scenario,{owner:'owner',mode:'full'},'2026-12-13','Test','TEST')
 report.rows=Array.from({length:100},(_,i)=>({...report.rows[0],id:'record-'+i}))
 const pdf=c.profilePayoffPdfSource(report)
 assert.ok(Number(pdf.match(/\/Count (\d+)/)[1])>1)
 assert.match(pdf,/record-99/)
 assert.match(pdf,/COVERED TRANSACTIONS .*CONTINUED/)
})
