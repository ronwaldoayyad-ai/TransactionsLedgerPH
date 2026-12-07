const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')

const source=fs.readFileSync('public/v41224-payment-confirmation.js','utf8')
const context=vm.createContext({})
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
