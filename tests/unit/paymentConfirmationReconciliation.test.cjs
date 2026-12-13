const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')

const source=fs.readFileSync('public/v41224-payment-confirmation.js','utf8')
const adapter=fs.readFileSync('public/v41224-staging-adapter.js','utf8')
const helpers=adapter.slice(adapter.indexOf('function paymentConfirmationDate'),adapter.indexOf('const expandableBeforeRecentActivity'))
const context=vm.createContext({stagingDate:String,htmlSafe:String})
vm.runInContext(helpers,context)
vm.runInContext(source.slice(0,source.indexOf('function paymentConfirmationRows')),context)

test('approved confirmation reconciles the same reviewed rows as the receipt',()=>{
 const model=context.paymentConfirmationModel({
  id:'example',amount:8317,status:'approved',
  requestedAllocations:[{amount:29781.56}],
  allocations:[{amount:8316.02}],
 })
 assert.equal(model.selected,831602)
 assert.equal(model.difference,-98)
 assert.equal(model.coverage,'Excess submitted')
})

test('new and historical confirmations handle allocation availability',()=>{
 const record={id:'example',amount:10,requestedAllocations:[{amount:11}]}
 assert.equal(context.paymentConfirmationModel(record).difference,100)
 assert.equal(context.paymentConfirmationModel({...record,allocations:null}).difference,null)
})

test('Dashboard proof details can render before the confirmation script loads',()=>{
 const earlyContext=vm.createContext({stagingDate:String,htmlSafe:String,transactionItem:(_icon,title,detail)=>'<div><div><b>'+title+'</b><small>'+detail+'</small></div></div>'})
 vm.runInContext(helpers,earlyContext)
 const detail=earlyContext.proofSubmissionActivityRow({
  status:'approved',submittedAt:'2026-12-03',reviewedAt:'2026-12-04T01:00:00Z',
 })
 assert.match(detail,/proof-activity-approved/)
 assert.match(detail,/Approved on.*Dec 4, 2026/)
})

test('receipt particulars preserve actual allocation amounts and group each due date once',()=>{
 const model=context.paymentConfirmationModel({id:'receipt-test',receiptNumber:'AR-TEST',amount:8317,status:'approved',allocations:[
  {id:'loan-1',title:'Cash loan',amount:5416.02,dueDate:'2026-11-25',transactionDate:'2026-09-30'},
  {id:'loan-2',title:'Appliance loan',amount:2150,dueDate:'2026-11-25'},
  {id:'fee-1',title:'Fee',amount:750,dueDate:'2026-12-10'}
 ]})
 const groups=context.paymentReceiptGroups(model.items)
 assert.equal(groups.length,2)
 assert.equal(groups[0].due,'2026-11-25')
 assert.equal(groups[0].items.length,2)
 assert.equal(groups[0].items[0].cents,541602)
 assert.equal(groups[0].items[0].transactionDate,'2026-09-30')
 assert.equal(model.selected,831602)
 assert.equal(context.paymentReceiptBadge(model),'✓')
 assert.ok(context.paymentReceiptBarcode('AR-TEST').bars.length>0)
})
test('pending and rejected receipt do not claim approval',()=>{
 for(const status of ['pending','rejected','withdrawn']){
  const model=context.paymentConfirmationModel({id:'fixture',amount:100,status,allocations:[]})
  assert.equal(model.approved,false)
  assert.notEqual(context.paymentReceiptBadge(model),'✓')
  assert.equal(model.approvedAt,'')
 }
})
