import {readFileSync} from 'node:fs'
import {test,expect} from '@playwright/test'
async function fixture(page){
 await page.goto('/borrower-v4.12.24.html')
 await page.waitForFunction(()=>typeof decorateBorrowerActivityLinks==='function')
 await page.evaluate(()=>{
  document.body.inert=false;document.body.removeAttribute('data-integration-loading')
  stagingData={user:{id:'activity-owner',name:'Activity Test',email:'fixture@test.invalid',creditBalance:0},transactions:[{id:'activity-installment',loanId:'activity-loan',description:'Fixture installment',type:'Installment',status:'paid',amount:500,txnDate:'2026-10-01',datePaid:'2026-11-01',dueDate:'2026-11-01',n:1}],loans:[{id:'activity-loan',label:'Fixture loan',principal:1000,durationMonths:2,txnDate:'2026-10-01',monthlyRate:0,firstPaymentDate:'2026-11-01',dst:0,processingFee:0,notarialFee:0}],payments:[{id:'activity-proof',userId:'activity-owner',status:'approved',amount:500,reference:'TEST-REF',submittedAt:'2026-11-02T00:00:00Z',reviewedAt:'2026-11-03T02:00:00Z',paidDate:'2026-11-02',method:'gcash',fileType:'image',fileName:'fixture.png',receiptNumber:'AR-TEST',allocations:[]}],overrides:[],messages:[],requests:[],notifications:[],disbursements:[],invoices:[],statements:[],tickets:[],preferences:{},paymentAdjustments:[]}
  recentPayments=stagingData.payments.map(p=>({...mobilePaymentRecord(p),acknowledgement:stagingAcknowledgement(p)}));page='dashboard';render()
 })
}
test('proof activity in Dashboard and History opens the exact Recent Payments card with all document actions',async({page})=>{
 await page.setViewportSize({width:320,height:740})
 await fixture(page)
 for(const screen of ['dashboard','history']){
  await page.evaluate(screen=>go(screen),screen)
  const item=page.locator('[data-payment-proof-id="activity-proof"]');await expect(item).toHaveAttribute('role','button')
  await expect(item.locator('.itext>small')).toContainText(/Submitted on Nov 2, 2026, 8:00\s*AM/)
  await expect(item.locator('.itext>small')).toContainText(/Approved on Nov 3, 2026, 10:00\s*AM/)
  const heading=item.locator('.itext>b')
  await expect(heading).toContainText('Payment Proof Submitted')
  await expect(item.locator(':scope > .transaction-status-tag.status-paid')).toHaveText('Approved')
  const alignment=await item.evaluate(row=>{
   const pill=row.querySelector('.proof-activity-status').getBoundingClientRect()
   const amount=row.querySelector('.amt').getBoundingClientRect()
   return {rightAligned:Math.abs(pill.right-amount.right)<1,above:pill.bottom<=amount.top}
  })
  expect(alignment).toEqual({rightAligned:true,above:true})
  await expect(item.locator('.itext>small')).not.toContainText('· Approved')
  await expect(item.locator('.proof-activity-approved')).toHaveCSS('color','rgb(18, 132, 90)')
  if(screen==='history')await item.press('Enter');else await item.click()
  const card=page.locator('.activity-payment-target');await expect(card).toBeFocused();await expect(card).toContainText('TEST-REF');await expect(card).toContainText('Submitted on');await expect(card).not.toContainText('fixture.png')
  for(const name of ['Proof','Receipt','Confirmation'])await expect(card.getByRole('button',{name:new RegExp(name,'i')}).first()).toBeVisible()
 }
})
test('installment activity opens its own Loan Schedule with keyboard activation',async({page})=>{
 await fixture(page)
 await page.evaluate(()=>{
  const row=stagingData.transactions[0]
  stagingData={...stagingData,transactions:[row,{...row,id:'linked-straight',type:'Straight',amount:2664,description:'Linked straight purchase'}]}
  render()
 })
 await page.locator('[data-staging-transaction-id="activity-installment"]').press(' ')
 await expect(page.locator('#loan-plan-schedule')).toContainText('1 of 1 verified')
 await expect(page.locator('#loan-plan-schedule')).not.toContainText('Linked straight purchase')
 await expect(page.locator('.loan-plan-hero strong').first()).toContainText('500.00')
 expect(await page.evaluate(()=>transactionRecords().find(row=>row[8]==='linked-straight')?.[6])).toBe('straight')
 await expect(page.locator('#app')).toContainText('Fixture loan');await expect(page.locator('#app')).toContainText('Installment Schedule')
})
test('Loan Summary stays inside the disclosure card on a narrow phone',async({page})=>{
 await page.setViewportSize({width:320,height:740})
 await fixture(page)
 await page.locator('[data-staging-transaction-id="activity-installment"]').press(' ')
 await expect(page.locator('#loan-plan-schedule')).toBeVisible()
 await page.getByRole('tab',{name:'Disclosure',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Disclosure Statement',exact:true})).toBeVisible()
 await expect(page.locator('#loan-plan-schedule')).toBeHidden()
 await page.locator('#loan-plan-disclosure h3').first().evaluate(target=>{
  const swipe=(type,x)=>Object.assign(new Event(type,{bubbles:true}),{touches:[{clientX:x,clientY:140}],changedTouches:[{clientX:x,clientY:140}]})
  target.dispatchEvent(swipe('touchstart',210))
  target.dispatchEvent(swipe('touchend',70))
 })
 await expect(page.getByRole('tab',{name:'Repayment Pace'})).toHaveAttribute('aria-selected','true')
 await expect(page.getByRole('heading',{name:'Monthly Velocity'})).toBeVisible()
 await page.getByRole('button',{name:'YTD',exact:true}).click()
 await expect(page.getByRole('button',{name:'YTD',exact:true})).toHaveAttribute('aria-pressed','true')
 await page.getByRole('tab',{name:'Repayment Pace'}).press('ArrowLeft')
 const summary=page.locator('#loan-plan-disclosure .loan-summary-button')
 await expect(summary).toBeVisible()
 expect(await summary.evaluate(button=>{
  const box=button.getBoundingClientRect(),card=button.closest('.loan-plan').getBoundingClientRect()
  return box.left>=card.left&&box.right<=card.right
 })).toBe(true)
 await page.getByRole('button',{name:'Go back to previous screen'}).click()
 await expect(page.locator('#loan-plan-schedule')).toBeVisible()
})
test('Installment Schedule Back restores the dashboard balance view',async({page})=>{
 await fixture(page)
 await page.evaluate(()=>{
  const seed=stagingData.transactions[0]
  stagingData={...stagingData,transactions:[
   {...seed,id:'current-due',description:'Current fixture installment',status:'unpaid',dueDate:'2026-11-25'},
   {...seed,id:'next-due',description:'Next fixture installment',status:'unpaid',dueDate:'2026-12-10',n:2}
  ],overrides:[{dueDates:['2026-11-25'],nextDueDates:['2026-12-10']}]}
 })
 for(const [mode,heading,id,otherId] of [[0,'Current Balance Due','current-due','next-due'],[1,'Next Balance Due','next-due','current-due']]){
  await page.evaluate(value=>setmode(value),mode)
  await page.locator(`#app button.link[onclick="go('balance')"]`).click()
  const balanceHeading=page.getByRole('heading',{name:heading,exact:true})
  await expect(balanceHeading).toBeVisible()
  const item=page.locator(`[data-staging-transaction-id="${id}"]`)
  await item.click()
  await expect(page.getByRole('heading',{name:'Installment Schedule',exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Go back to previous screen'}).click()
  await expect(balanceHeading).toBeVisible()
  await expect(item).toBeVisible()
  await expect(page.locator(`[data-staging-transaction-id="${otherId}"]`)).toHaveCount(0)
  await page.getByRole('button',{name:/Back/}).first().click()
  await expect(page.locator('#app.dashboard-view')).toBeVisible()
 }
})
test('the borrower navigation moves the glass pill and glowing dot to the selected tab',async({page})=>{
 await page.setViewportSize({width:390,height:844})
 await fixture(page)
 const dashboard=page.locator('#nav button[data-page="dashboard"]')
 const history=page.locator('#nav button[data-page="history"]')
 await expect(dashboard).toHaveAttribute('aria-current','page')
 await history.click()
 await expect(history).toHaveAttribute('aria-current','page')
 await expect(dashboard).not.toHaveAttribute('aria-current','page')
 expect(await history.evaluate(button=>getComputedStyle(button,'::after').height)).toBe('5px')
 const nav=page.locator('#nav')
 await expect.poll(()=>nav.evaluate(bar=>getComputedStyle(bar).getPropertyValue('--active-nav-slot').trim())).toBe('3')
 expect(await nav.evaluate(bar=>getComputedStyle(bar,'::after').transitionProperty)).toContain('transform')
})

test('Quick Access replaces the orb and opens all three existing shortcuts',async({page})=>{
 await fixture(page)
 const trigger=page.locator('#nav button[data-page="payment"]')
 const menu=page.locator('#paymentFanDialog')
 await expect(trigger).toHaveAccessibleName('Q.Access')
 await expect(page.locator('#dashboardOrbit')).toHaveCount(0)
 await expect(page.locator('#accountFinder.finder-compact')).toHaveCount(0)
 await trigger.click()
 const finder=menu.getByRole('button',{name:'Finder',exact:true})
 const lender=menu.getByRole('button',{name:/Message Lender/i})
 const assistant=menu.getByRole('button',{name:'Pawcheebels',exact:true})
 await expect(finder).toBeVisible()
 await expect(menu.getByRole('button')).toHaveCount(9)
 await expect(menu.getByRole('button',{name:/Close/i})).toHaveCount(0)
 await finder.click()
 await expect(page.locator('#finderInput')).toBeVisible()
 await trigger.click()
 await assistant.click()
 await expect(page.locator('#pawQuestion')).toBeVisible()
 await trigger.click()
 await lender.click()
 await expect(page.locator('#chatDraft')).toBeVisible()
})

test('Quick Access opens a bottom sheet above a bordered nav across phone sizes',async({page})=>{
 await fixture(page)
 for(const width of [320,390,430]){
  await page.setViewportSize({width,height:844})
  const payments=page.locator('#nav button[data-page="payment"]')
  const layout=await payments.evaluate(button=>{
   const icon=button.querySelector('.ni'),bar=button.closest('#nav')
   const iconRect=icon.getBoundingClientRect(),barRect=bar.getBoundingClientRect()
   const surface=getComputedStyle(bar,'::before')
   const curved=CSS.supports('clip-path','shape(from 0 0, line to 100% 100%, close)')
   return {centered:Math.abs(iconRect.left+iconRect.width/2-barRect.left-barRect.width/2)<1,
    floats:iconRect.top<barRect.top,round:getComputedStyle(icon).borderRadius,
    inset:barRect.left>=7&&barRect.right<=innerWidth-7,
    contour:curved?surface.clipPath.startsWith('shape('):surface.maskImage.startsWith('radial-gradient'),border:surface.borderTopWidth}
  })
  expect(layout).toEqual({centered:true,floats:true,round:'50%',inset:true,contour:true,border:'1px'})
  await payments.click();await expect(page.locator('#paymentFanDialog')).toHaveAttribute('data-phase','open')
  const menu=page.getByRole('dialog',{name:'Quick Access'})
  const icons=menu.locator('.payment-fan-icon')
  await expect(icons).toHaveCount(9)
  expect(await icons.evaluateAll(items=>new Set(items.map(icon=>icon.offsetWidth)).size)).toBe(1)
  await expect.poll(()=>menu.locator('.quick-access-sheet').evaluate(el=>Math.abs(el.getBoundingClientRect().bottom-innerHeight))).toBeLessThan(1)
  if(width===320){
   await menu.locator('header').evaluate(header=>{
    const touch=y=>new Touch({identifier:1,target:header,clientX:160,clientY:y})
    for(const [type,touches] of [['touchstart',[touch(100)]],['touchmove',[touch(200)]],['touchend',[]]]){
     header.dispatchEvent(new TouchEvent(type,{touches,bubbles:true,cancelable:true}))
    }
   })
  }else await page.mouse.click(10,10)
  await expect(menu).not.toBeVisible()
  await expect(payments).toBeFocused()
  await expect(payments).toHaveCSS('outline-style','none')

 }
})

test('receipt PDF aligns all submitted payment values to the same right edge',async({page})=>{
 await fixture(page)
 const pdf=await page.evaluate(async()=>acknowledgementPdf({
  number:'AR-TEST',issuedAt:'2026-12-04',borrower:'Test Borrower',account:'TEST',
  amount:8317,paidDate:'2026-12-03',method:'Bank Transfer',reference:'R1234567890',
  status:'approved',items:[]
 }).text())
 expect(pdf).toContain('1 0 0 -1 0 842 cm')
 expect(pdf).toContain('552 100 498 96 455 65 c')
 expect(pdf).toContain('43 742 97 746 140 777 c')
 const values=['PHP 8,317.00','2026-12-03','Bank Transfer','R1234567890']
 const widths=[49.808,40.912,50.240,50.256]
 const rows=Array.from(pdf.matchAll(/BT \/F[12] 8 Tf [\d. ]+ rg 1 0 0 1 ([\d.]+) (6(?:69|51|33|15)) Tm \(([^)]+)\) Tj/g))
 for(const [index,value] of values.entries()){
  const row=rows.find(match=>match[3]===value)
  expect(row,value).toBeDefined()
  expect(Number(row[1])+widths[index]).toBeCloseTo(545,5)
 }
})

test('borrower portal starts under the production content security policy',async({page})=>{
 const config=JSON.parse(readFileSync('vercel.json','utf8'))
 const csp=config.headers[0].headers.find(header=>header.key==='Content-Security-Policy').value
 await page.route('**/borrower-v4.12.24.html',async route=>{
  const response=await route.fetch()
  await route.fulfill({response,headers:{...response.headers(),'content-security-policy':csp}})
 })
 await page.goto('/borrower-v4.12.24.html')
 await page.waitForFunction(()=>typeof transactionItem==='function'&&typeof stagingOwed==='function')
})

test('positive excess is green in the confirmation and receipt',async({page})=>{
 await fixture(page)
 const result=await page.evaluate(async()=>{
  const items=[{id:'fixture',title:'Selected due',amount:8316.02,transactionDate:'2026-11-01',dueDate:'2026-11-25'}]
  const model=paymentConfirmationModel({id:'fixture',status:'approved',amount:8317,allocations:items})
  const dialog=document.createElement('div')
  dialog.className='payment-confirmation-dialog'
  dialog.innerHTML=paymentConfirmationHTML(model)
  document.body.append(dialog)
  const amount=dialog.querySelector('.payment-confirmation-difference.excess')
  const receipt={number:'AR-TEST',issuedAt:'2026-12-04',borrower:'Test Borrower',account:'TEST',
   amount:8317,paidDate:'2026-12-03',method:'Bank Transfer',reference:'TEST-REF',status:'approved',items}
  const pdf=await acknowledgementPdf(receipt).text()
  const shortPdf=await acknowledgementPdf({...receipt,amount:8316}).text()
  return {amount:amount.textContent,color:getComputedStyle(amount).color,
   greenAmount:/0\.03 0\.45 0\.28 rg [^\n]+\(PHP 0\.98\)/.test(pdf),
   shortAmountGreen:/0\.03 0\.45 0\.28 rg [^\n]+\(PHP -0\.02\)/.test(shortPdf)}
 })
 expect(result).toEqual({amount:'PHP 0.98',color:'rgb(8, 115, 71)',greenAmount:true,shortAmountGreen:false})
})

test('mobile navigation receives taps where an installment card scrolls underneath',async({page})=>{
 await page.setViewportSize({width:390,height:460})
 await fixture(page)
 await page.evaluate(()=>go('transactions'))
 await page.getByRole('tab',{name:'Retail Installments'}).click()
 const card=page.locator('.installment-deck-card:not(:disabled)').first()
 await expect(card).toBeVisible()
 const result=await card.evaluate(element=>{
  const app=document.querySelector('#app'),nav=document.querySelector('#nav');
  app.scrollTop+=Math.max(0,element.getBoundingClientRect().top-nav.getBoundingClientRect().top+12);
  const card=element.getBoundingClientRect(),bar=nav.getBoundingClientRect();
  const top=Math.max(card.top,bar.top),bottom=Math.min(card.bottom,bar.bottom);
  const hit=document.elementFromPoint(card.left+18,(top+bottom)/2);
  return {overlaps:bottom-top>4,navigationOnTop:nav.contains(hit)};
 })
 expect(result).toEqual({overlaps:true,navigationOnTop:true})
})

test('typing a loan amount regroups the digits and refreshes amortization',async({page})=>{
 await page.setViewportSize({width:390,height:740})
 await fixture(page)
 await page.evaluate(()=>{stagingData.canRequest=true;go('loan')})
 const amount=page.locator('#loanAmount')
 await amount.fill('')
 await amount.pressSequentially('150000')
 await expect(amount).toHaveValue('150,000')
 await expect(page.locator('#loanSummary')).toContainText('150,000.00')
 await expect(page.locator('#loanSummary .loan-summary-total')).toContainText('52,625.00')
 await expect(page.locator('#loanSchedule .loan-schedule-row')).toHaveCount(3)
 await amount.blur()
 await expect(amount).toHaveValue('150,000.00')
})

test('dashboard groups recent activity into independently expandable months',async({page})=>{
 await fixture(page)
 await page.evaluate(()=>{
  const seed=stagingData.payments[0]
  stagingData={...stagingData,transactions:[],payments:[
   {...seed,id:'nov-proof',submittedAt:'2026-11-02T00:00:00Z',reviewedAt:'2026-11-03',receiptTransactionAt:'2026-11-01T13:45:00',receiptScannedAt:'2026-12-10T00:00:00Z'},
   {...seed,id:'dec-proof',submittedAt:'2026-12-02T00:00:00Z'},
  ]}
  render()
 })
 await expect(page.getByRole('heading',{name:'What’s New'})).toBeVisible()
 await expect(page.locator('.quick-access-section')).toHaveCount(0)
 const november=page.locator('details').filter({hasText:'November 2026'})
 const december=page.locator('details').filter({hasText:'December 2026'})
 await expect(december.locator('[data-payment-proof-id="dec-proof"]')).toBeVisible()
 await expect(november.locator('[data-payment-proof-id="nov-proof"]')).toBeHidden()
 const activity=page.getByRole('heading',{name:'Recent Activity'}).locator('xpath=../..')
 await expect(activity.getByRole('button',{name:'View all',exact:true})).toHaveCount(0)
 await november.locator('summary').click()
 await expect(page.locator('#app.dashboard-view')).toBeVisible()
 await expect(november.locator('[data-payment-proof-id="nov-proof"]')).toBeVisible()
 await december.locator('summary').click()
 await expect(december.locator('[data-payment-proof-id="dec-proof"]')).toBeHidden()
 await november.locator('[data-approval-receipt]').scrollIntoViewIfNeeded()
 await expect(november.locator('[data-approval-receipt]')).toContainText(/at 1:45:00\s*PM/)
 const whatsNew=page.locator('#borrowerWhatsNew')
 const activeClip=whatsNew.locator('[data-position="active"] h3')
 await expect(activeClip).toHaveText('Paid Dues and payment history')
 await expect(whatsNew.getByRole('button',{name:/Next update|Previous update|Pause rotation/})).toHaveCount(0)
 await whatsNew.getByRole('region').press('ArrowRight')
 await expect(activeClip).toHaveText('Q.Access menu sheet')
 await whatsNew.evaluate(target=>{
  const event=(type,x)=>Object.assign(new Event(type,{bubbles:true}),{touches:[{clientX:x,clientY:120}],changedTouches:[{clientX:x,clientY:120}]})
  target.dispatchEvent(event('touchstart',50))
  target.dispatchEvent(event('touchend',180))
  document.activeElement?.blur()
 })
 await expect(activeClip).toHaveText('Paid Dues and payment history')
 await expect(activeClip).toHaveText('Q.Access menu sheet',{timeout:8000})
 await page.evaluate(()=>go('about'))
 await expect(page.locator('.about-document video')).toHaveAttribute('poster',/loanledger-overview/)
})
test('My Payment submits paid proof inline and opens confirmation',async({page})=>{
 await page.setViewportSize({width:320,height:740})
 await fixture(page)
 await page.evaluate(()=>{
  const seed=stagingData.transactions[0]
  stagingData={...stagingData,retroProofAvailable:true,transactions:[
   {...seed,id:'nov',description:'November receipt',amount:500,dueDate:'2026-11-25',datePaid:'2026-11-30'},
   {...seed,id:'dec',description:'December receipt',amount:750,dueDate:'2026-12-10',datePaid:'2026-12-02'},
   {...seed,id:'covered-nov',description:'Already covered on mixed date',dueDate:'2026-11-25'},
   {...seed,id:'covered-oct',description:'Already covered on earlier date',dueDate:'2026-10-25'},
  ]}
  stagingData.payments.push({...stagingData.payments[0],id:'recent-dec',submittedAt:'2026-12-01T00:00:00Z'})
  mobileCall=async(action,payload)=>{
   if(action==='paid-proof-coverage'){
    window.paidCoverageCalls=(window.paidCoverageCalls||0)+1
    return {coveredIds:['covered-nov','covered-oct']}
   }
   if(action==='paid-proof-inspect')return {
    rows:stagingData.transactions.filter(row=>payload.itemIds.includes(row.id)).map(row=>({id:row.id,paid_date:row.datePaid,current_proof:null})),
    originals:[],history:[],
   }
   if(action==='paid-proof-scan'){
    if(payload.file.name==='invoice.png')return {classification:'invalid'}
    return {timestamp:'2026-11-28T14:35',amount:'500.00',reference:'BANK-123',classification:payload.file.name==='unclear.png'?'inconclusive':'receipt'}
   }
   if(action==='paid-proof-stage'){
    if(payload.file.name==='receipt.png')await new Promise(resolve=>{window.finishPaidUpload=resolve})
    return {path:'activity-owner/'+payload.key+'.png'}
   }
   if(action==='paid-proof-submit'){
    window.savedPaidPayload=payload
    return {id:'paid-fixture',paidDate:payload.timestamp.slice(0,10),receipt:{...payload.receipt,timestamp:payload.timestamp,items:[{description:'November receipt',amount:'500.00',dueDate:'2026-11-25'}]}}
   }
   throw Error('Unexpected action '+action)
  }
  go('payment')
 })
 const swipe=async(from,to)=>page.locator('.payment-screen-tabs').evaluate((target,[from,to])=>{
  const point=clientX=>({identifier:1,clientX,clientY:150})
  const start=Object.assign(new Event('touchstart',{bubbles:true}),{touches:[point(from)]})
  const end=Object.assign(new Event('touchend',{bubbles:true}),{touches:[],changedTouches:[point(to)]})
  target.dispatchEvent(start)
  target.dispatchEvent(end)
 },[from,to])
 await swipe(240,80)
 const panel=page.locator('#paidProofPanel')
 await expect(panel.locator('#paidProofDue')).toBeHidden()
 await panel.getByRole('button',{name:'Show applicable paid due dates'}).click()
 await expect(panel.locator('#paidProofDue')).toBeVisible()
 await panel.locator('[data-paid-due="2026-11-25"]').click()
 await expect(panel.locator('[data-paid-due="2026-10-25"]')).toHaveCount(0)
 await expect(panel.getByText('Already covered on mixed date',{exact:false})).toHaveCount(0)
 await expect(panel.locator('#paidProofItems input')).toBeChecked()
 await expect(panel.locator('#paidProofTotal')).toContainText('500.00')
 await panel.locator('[data-paid-due="2026-12-10"]').click()
 await expect(panel.locator('#paidProofTotal')).toContainText('1,250.00')
 await expect(panel.getByLabel('Paid Date',{exact:true})).toHaveCount(0)
 await expect(panel.getByLabel('Description',{exact:true})).toHaveCount(0)
 await panel.locator('#paidProofItems input').last().uncheck()
 await expect(panel.locator('#paidProofTotal')).toContainText('500.00')
 const submit=panel.locator('#paidProofSubmit')
 await expect(submit).toBeHidden()
 await expect(panel.locator('#paidProofDetails')).toBeHidden()
 await panel.getByLabel('Confirm Allocation').check()
 await expect(panel.locator('#paidProofDetails')).toBeVisible()
 await expect(panel.locator('#paidProofReview')).toBeHidden()
 await expect(submit).toBeDisabled()
 await expect(panel.locator('#paidProofReview')).toBeHidden()
 const fileInput=panel.getByLabel('Proof file')
 await fileInput.setInputFiles({name:'invoice.png',mimeType:'image/png',buffer:Buffer.from('proof')})
 await expect(panel.locator('#paidProofFileError')).toContainText('Upload confirmation of a completed payment')
 await expect(panel.locator('#paidProofReview')).toBeHidden()
 await fileInput.setInputFiles({name:'unclear.png',mimeType:'image/png',buffer:Buffer.from('proof')})
 await expect(panel.locator('#paidProofManualCheck')).toBeVisible()
 await submit.click()
 await expect(panel.locator('#paidProofManualError')).toBeVisible()
 await fileInput.setInputFiles({name:'receipt.png',mimeType:'image/png',buffer:Buffer.from('proof')})
 await expect(panel.locator('#paidProofStatus')).toHaveText('Uploading and checking your proof…')
 await expect(submit).toBeDisabled()
 await page.evaluate(()=>window.finishPaidUpload())
 await expect(submit).toBeEnabled()
 await expect(panel.locator('#paidProofManualCheck')).toBeHidden()
 await expect(panel.locator('#paidProofReview')).toBeVisible()
 await expect(panel.getByLabel('Amount Paid')).toHaveValue('500.00')
 await expect(panel.getByLabel('Reference Number')).toHaveValue('BANK-123')
 await panel.getByLabel('Transaction Date and Time').fill('2026-11-29T15:00')
 const timestamp=panel.getByLabel('Transaction Date and Time')
 expect(await timestamp.evaluate(input=>input.getBoundingClientRect().right<=innerWidth)).toBe(true)
 await timestamp.fill('2099-11-29T15:00')
 await expect(panel.locator('#paidProofTimestampError')).toHaveText('Date Paid cannot be in the future.')
 await timestamp.fill('2026-11-29T15:00')
 await submit.click()
 await expect(panel.locator('#paidProofReasonError')).toHaveText('Select a reason.')
 await panel.getByLabel('Reason for changing Date Paid or replacing proof').selectOption({label:'Receipt shows a different payment date'})
 await submit.click()
 const confirmation=page.getByRole('dialog',{name:'Proof of Payment Submitted!'})
 await expect(confirmation).toBeVisible()
 await expect(confirmation.locator('[data-confirmation="date"]')).toContainText('Nov 29, 2026')
 await confirmation.getByRole('button',{name:'Close'}).click()
 for(const name of ['Payment Proof','Acknowledgement Receipt','Payment Confirmation'])
  await expect(panel.getByRole('button',{name,exact:true})).toBeVisible()
 await expect.poll(()=>page.evaluate(()=>window.savedPaidPayload?.source)).toBe('manual')
 await expect(panel.locator('[data-paid-due="2026-11-25"]')).toHaveCount(0)
 await expect(panel.getByRole('button',{name:/manage existing proof/i})).toHaveCount(0)
 await swipe(240,80)
 await expect(page.getByRole('tabpanel',{name:'Recent Payments'}).locator('summary')).toHaveText(['December 2026','November 2026'])
 await swipe(80,240)
 await expect(panel).toBeVisible()
 expect(await page.evaluate(()=>window.paidCoverageCalls)).toBe(1)
 await page.getByRole('tab',{name:'Current Dues',exact:true}).click()
 await expect(panel).toBeHidden()
 await page.getByRole('tab',{name:'Current Dues'}).press('End')
 await expect(page.getByRole('tab',{name:'Recent Payments'})).toBeFocused()
 await expect(page.getByRole('tabpanel',{name:'Recent Payments'})).toBeVisible()
 await expect(page.locator('#currentProofPanel')).toBeHidden()
})
test('the Payments shortcut focuses the newest submitted proof',async({page})=>{
 await page.setViewportSize({width:390,height:740})
 await fixture(page)
 await page.evaluate(()=>{
  stagingData.payments.push({...stagingData.payments[0],id:'newest-proof',reference:'MOST-RECENT',submittedAt:'2026-11-05T00:00:00Z'})
  recentPayments=stagingData.payments.map(mobilePaymentRecord)
 })
 await page.locator('#nav button[data-page="payment"]').click()
 await page.getByRole('button',{name:'Recent Payments',exact:true}).click()
 await expect(page.locator('.activity-payment-target')).toContainText('MOST-RECENT')
})

async function checkBorrowerListPaging(panel,rowSelector){
 const rows=panel.locator(rowSelector)
 await expect(rows).toHaveCount(5)
 for(const count of [15,25]){
  await panel.getByRole('button',{name:'View More',exact:true}).click()
  await expect(rows).toHaveCount(count)
 }
 await panel.getByRole('button',{name:'View All',exact:true}).click()
 await expect(rows).toHaveCount(28)
 await expect(panel.getByRole('button',{name:'View More',exact:true})).toHaveCount(0)
 await panel.getByRole('button',{name:'Collapse All',exact:true}).click()
 await expect(rows).toHaveCount(5)
}
test('History filters scroll in order and proof records paginate',async({page})=>{
 await page.setViewportSize({width:390,height:740})
 await fixture(page)
 await page.evaluate(()=>{
  const seed=stagingData.payments[0],txn=stagingData.transactions[0]
  stagingData={...stagingData,payments:Array.from({length:28},(_,i)=>({...seed,id:'history-proof-'+i,submittedAt:i<4?'2026-12-04':'2026-11-04',reviewedAt:i===0?'2026-12-05':seed.reviewedAt,receiptTransactionTime:i===0?'14:47':null,receiptScannedAt:i===0?'2026-12-11T00:00:00Z':null})),transactions:[
   txn,{...txn,id:'history-straight',loanId:null,type:'Straight',description:'Direct fixture payment'}
  ]}
  disbursementRecords=[{id:'FIXTURE-DISBURSEMENT',date:'2026-11-02',release:'Disbursed',gross:1000,deductions:[]}]
  go('history')
 })
 const filters=page.getByRole('group',{name:'Filter history'})
 await expect(filters.getByRole('button')).toHaveText(['All','Payments','Fees','Account Credit','Proof of Payment','Installment Transactions','Straight Transactions','Disbursements'])
 expect(await filters.evaluate(el=>({overflow:el.scrollWidth>el.clientWidth,oneLine:new Set([...el.children].map(b=>b.offsetTop)).size===1}))).toEqual({overflow:true,oneLine:true})
 await filters.getByRole('button',{name:'Proof of Payment',exact:true}).click()
 const proofs=page.locator('.proof-submission-history')
 await expect(proofs.locator('summary')).toHaveText(['December 2026','November 2026'])
 const legacyTime=proofs.locator('[data-payment-proof-id="history-proof-0"] [data-approval-receipt]')
 await legacyTime.scrollIntoViewIfNeeded()
 await expect(legacyTime).toContainText(/Dec 5, 2026 at 2:47\s*PM/)
 await expect(proofs.locator('[data-payment-proof-id="history-proof-0"]')).toContainText(/Submitted on Dec 4, 2026 at 2:47\s*PM/)
 await checkBorrowerListPaging(proofs,'[data-payment-proof-id]')
 await filters.getByRole('button',{name:'Installment Transactions',exact:true}).click()
 await expect(page.locator('#app')).toContainText('Fixture installment')
 await expect(page.locator('#app')).not.toContainText('Direct fixture payment')
 const installment=page.locator('.history-installment-link')
 await expect(installment.locator('.arrow')).toBeHidden()
 await expect(installment).toHaveCSS('padding-top','10px')
 await installment.click()
 await expect(page.getByRole('heading',{name:'Installment Schedule',exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Go back to previous screen'}).click()
 await filters.getByRole('button',{name:'Straight Transactions',exact:true}).click()
 await expect(page.locator('#app')).toContainText('Direct fixture payment')
 await expect(page.locator('#app')).not.toContainText('Fixture installment')
 await filters.getByRole('button',{name:'Disbursements',exact:true}).click()
 await expect(page.locator('#app')).not.toContainText('Direct fixture payment')
 const disbursement=page.getByRole('button',{name:/FIXTURE-DISBURSEMENT/})
 await expect(disbursement.locator('.transaction-status-tag')).toHaveText('Disbursed')
 expect(await disbursement.evaluate(row=>{
  const pill=row.querySelector('.transaction-status-tag').getBoundingClientRect(),amount=row.querySelector('.amt').getBoundingClientRect()
  return pill.bottom<=amount.top&&Math.abs(pill.right-amount.right)<1
 })).toBe(true)
 await disbursement.click()
 await expect(page.getByRole('heading',{name:'My Disbursements',exact:true})).toBeFocused()
 await expect(page.locator('.disbursement-search input')).toHaveValue('FIXTURE-DISBURSEMENT')
})
test('Installment and Straight Transactions open in batches and can collapse',async({page})=>{
 await fixture(page)
 await page.evaluate(()=>{
  const seed=stagingData.transactions[0],loan=stagingData.loans[0]
  stagingData={...stagingData,
   loans:Array.from({length:28},(_,i)=>({...loan,id:'page-loan-'+i,label:'Cash Loan '+i,loanCategory:'cash_loan'})),
   transactions:[
    ...Array.from({length:28},(_,i)=>({...seed,id:'page-installment-'+i,loanId:'page-loan-'+i})),
    ...Array.from({length:28},(_,i)=>({...seed,id:'page-straight-'+i,loanId:null,type:'Straight',description:'Straight transaction '+i}))
   ]
  }
  excludeFullyPaidInstallments=false
  go('installment')
  setInstallmentPresentation('list')
 })
 await checkBorrowerListPaging(page.locator('[data-loan-category="cash_loan"]'),'.installment-group-row')
 await page.evaluate(()=>go('straight'))
 await checkBorrowerListPaging(page.locator('[data-transaction-group="straight"]'),'.transaction-row')
})

test('saved proof and confirmation offer in-app viewing and explicit downloads',async({page})=>{
 await page.setViewportSize({width:390,height:740})
 await fixture(page)
 await page.evaluate(()=>{
  const proof=stagingData.payments[0],receipt=recentPayments[0].acknowledgement
  const url=URL.createObjectURL(acknowledgementPdf(receipt))
  mobileCall=async(action,{id})=>{
   if(action!=='proof-download'||id!==proof.id)throw Error('Unexpected document request')
   return {url,name:'fixture-proof.pdf'}
  }
  openActivityPayment(proof.id)
 })
 const row=page.locator('.activity-payment-target')
 await expect(row).toBeVisible()
 await page.evaluate(()=>{
  Object.defineProperty(navigator,'canShare',{configurable:true,value:({files})=>files.length===1})
  Object.defineProperty(navigator,'share',{configurable:true,value:async({files})=>{window.sharedPayment={name:files[0].name,type:files[0].type,size:files[0].size}}})
 })
 const downloads=[]
 page.on('download',download=>downloads.push(download.suggestedFilename()))
 for(const [name,preview,filename] of [
  ['Proof','canvas','fixture-proof.pdf'],
  ['Confirmation','.receipt-paper','Payment-submission-AR-TEST.png']
 ]){
  const trigger=row.getByRole('button',{name:name+' options',exact:true})
  await trigger.click()
  const dialog=page.getByRole('dialog')
  await expect(dialog.getByRole('button',{name:'View',exact:true})).toBeFocused()
  await expect(dialog.getByRole('button',{name:'Download',exact:true})).toBeVisible()
  const optionsClose=dialog.getByRole('button',{name:'Close',exact:true})
  await expect(optionsClose).toHaveText('')
  await expect(optionsClose.locator('svg')).toBeVisible()
  await dialog.getByRole('button',{name:'View',exact:true}).click()
  const media=dialog.locator(preview)
  await expect(media).toBeVisible()
  if(name==='Confirmation'){
   await expect(dialog.locator('.receipt-print-status')).toHaveText('Printing...')
   await expect(dialog.locator('.receipt-print-status')).toHaveText('Printed',{timeout:6000})
   await dialog.getByRole('button',{name:'Reprint'}).click()
   await expect(dialog.locator('.receipt-print-status')).toHaveText('Printing...')
  }else await expect(dialog.locator('.payment-document-pages [role=status]')).toHaveText('Page 1 of 1')
  const toolbar=dialog.locator('.payment-document-toolbar')
  await expect(toolbar.getByRole('button')).toHaveText(['Share','Download',''])
  await expect(toolbar.getByRole('button',{name:'Close',exact:true}).locator('svg')).toBeVisible()
  await toolbar.getByRole('button',{name:'Share'}).click()
  const shared=await page.evaluate(()=>window.sharedPayment)
  expect(shared.name).toBe(filename)
  expect(shared.size).toBeGreaterThan(0)
  expect(downloads).toHaveLength(name==='Proof'?0:1)
  await dialog.getByRole('button',{name:'Close'}).click()
  await expect(trigger).toBeFocused()
  await trigger.click()
  const [download]=await Promise.all([page.waitForEvent('download'),dialog.getByRole('button',{name:'Download',exact:true}).click()])
  expect(download.suggestedFilename()).toBe(filename)
 }
 expect(downloads).toHaveLength(2)
})

test('current and next balance cards show settled for zero and negative amounts',async({page})=>{
 await fixture(page)
 for(const [mode,amount] of [[0,0],[1,-150],[0,25],[1,25]]){
  await page.evaluate(({scope,total})=>{
   if(page==='balance')goBack()
   stagingData.overrides=[{dueDates:['2099-01-01'],nextDueDates:['2099-01-02']}]
   stagingData.transactions=[{id:'balance-test',description:'Sample balance',status:'unpaid',dueDate:scope?'2099-01-02':'2099-01-01',amount:total}]
   go('dashboard')
   setmode(scope)
  },{scope:mode,total:amount})
  const label=amount<=0?'SETTLED':mode?'UPCOMING':'ON-SCHEDULE'
  await expect(page.locator('#balance .balance-status-badge').first()).toHaveText(label)
  await page.evaluate(()=>go('balance'))
  await expect(page.locator('.detail-balance-status')).toHaveText(label)
 }
})

test('balance-card artwork follows the selected scope and respects reduced motion',async({page})=>{
 await page.setViewportSize({width:390,height:740})
 await fixture(page)
 await page.evaluate(()=>{
  mobileCall=async(action,{scope})=>{
   if(action!=='balance-artwork')throw Error('Unexpected action')
   return {artwork:scope==='current'?{data:'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==',color:'#de7940'}:null}
  }
  balanceArtworkCache.clear()
  setmode(0)
  go('balance')
 })
 const card=page.locator('[data-balance-artwork="current"]')
 await expect(card.locator('img')).toBeVisible()
 await expect(card).toHaveClass(/has-balance-artwork/)
 await expect.poll(()=>card.evaluate(el=>el.style.getPropertyValue('--balance-artwork-color'))).toBe('#000000')
 await expect.poll(()=>card.evaluate(el=>getComputedStyle(el).backgroundImage)).toContain('rgb(0, 0, 0) 58%')
 await expect(card.locator('img')).toHaveCSS('opacity','1')
 await expect(card).toContainText('CURRENT BALANCE DUE')
 await expect(card.locator('.detail-balance-date')).toContainText('Due Date:')
 await expect(card.locator('.detail-balance-status')).toBeVisible()
 await page.evaluate(()=>{goBack();setmode(1);go('balance')})
 const next=page.locator('[data-balance-artwork="next"]')
 await expect(next).toContainText('NEXT BALANCE DUE')
 await expect(next.locator('img')).toHaveCount(0)
 await page.evaluate(()=>{goBack();setmode(0);go('balance')})
 await expect(card.locator('img')).toBeVisible()
 await page.emulateMedia({reducedMotion:'reduce'})
 await expect(card.locator('img')).toHaveCount(0)
 await expect(card).not.toHaveClass(/has-balance-artwork/)
})


test('issued document waves are drawn behind every jsPDF page',async()=>{
 const {jsPDF}=await import('jspdf')
 const {addDocumentWaves}=await import('../../src/lib/documentWaves.js')
 const document=new jsPDF({unit:'pt',format:'a4'})
 addDocumentWaves(document)
 document.text('First page content',40,100)
 document.addPage()
 document.text('Second page content',40,100)
 const pdf=document.output()
 const streams=[...pdf.matchAll(/\bstream\n([\s\S]*?)\nendstream/g)].map(match=>match[1])
 expect(streams).toHaveLength(2)
 for(const [index,content] of ['First page content','Second page content'].entries()){
  expect((streams[index].slice(0,streams[index].indexOf(content)).match(/ c$/gm)||[]).length).toBeGreaterThanOrEqual(12)
  expect(streams[index]).toContain(content)
 }
})

test('borrower History omits the paid-proof upload shortcut',async({page})=>{
 await fixture(page)
 await page.evaluate(()=>{
  stagingData={...stagingData,retroProofAvailable:true}
  go('history')
 })
 await expect(page.getByRole('heading',{name:'History',exact:true})).toBeVisible()
 await expect(page.getByRole('button',{name:'Attach proof to paid items'})).toHaveCount(0)
})

test('retroactive proof keeps review and save reachable in narrow mobile viewports',async({browser})=>{
 test.slow()
 const [{createServer},{default:react},{default:tailwind}]=await Promise.all([
  import('vite'),import('@vitejs/plugin-react'),import('@tailwindcss/vite'),
 ])
 const app=await createServer({configFile:false,plugins:[react(),tailwind()],server:{host:'127.0.0.1',port:0}})
 await app.listen()
 const address=app.httpServer.address()
 const origin='http://127.0.0.1:'+address.port
 const fixturePath='/retro-proof-layout.html'
 const html=await app.transformIndexHtml(fixturePath,`<!doctype html><html><head>
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
 </head><body><div id="root"></div><script type="module">
  import {createElement} from 'react';
  import {createRoot} from 'react-dom/client';
  import '/src/index.css';
  import RetroPaymentProof from '/src/components/RetroPaymentProof.jsx';
  import {AppProvider,useApp} from '/src/context/AppContext.jsx';
  const rows=Array.from({length:10},(_,i)=>({
   id:'item-'+i,userId:'owner',type:'Installment',status:'paid',amount:2500,
   description:'Cash Loan installment '+i+' – '+('Long description ').repeat(6),
   dueDate:'2026-11-25',datePaid:'2026-11-30',
  }));
  const root=createRoot(document.getElementById('root'));
  function SessionProof(){
   const {isLive,session}=useApp();
   return isLive?createElement(RetroPaymentProof,{
    actor:session.user,borrowerId:session.user.id,transactions:rows,onClose:()=>root.unmount(),
   }):null;
  }
  root.render(createElement(AppProvider,null,createElement(SessionProof)));
 </script></body></html>`)
 try{
  for(const width of [320,390]){
   const context=await browser.newContext({viewport:{width,height:660},isMobile:true,hasTouch:true,deviceScaleFactor:1})
   try{
    const page=await context.newPage()
    await page.route(origin+fixturePath,route=>route.fulfill({contentType:'text/html',body:html}))
    await page.route('**/src/supabaseClient.js',route=>route.fulfill({contentType:'text/javascript',body:`
     export const mobileEnabled=true,stagingReadOnly=true;
     export const setLoginPersistence=()=>{};
     const profile={id:'owner',name:'Preview borrower',role:'user',status:'active',email:'fixture@example.invalid'};
     const session={user:{id:profile.id}};
     const empty={data:[],error:null};
     export const supabase={
      auth:{
       onAuthStateChange(callback){
        queueMicrotask(()=>callback('INITIAL_SESSION',session));
        return {data:{subscription:{unsubscribe(){}}}};
       },
       async getSession(){return {data:{session}}}
      },
      from(){
       return {select(){return this},eq(){return this},order(){return this},limit(){return this},
        async single(){return {data:profile,error:null}},async range(){return empty},
        then(resolve){return Promise.resolve(empty).then(resolve)}};
      },
      channel(){return {on(){return this},subscribe(){return this}}},
      removeChannel(){}
     };
    `}))
    await page.route('**/src/lib/retroProof.js',route=>route.fulfill({contentType:'text/javascript',body:`
     export async function retroProofAction(_,payload){
      return payload.action==='save'?{id:'test-proof',paidDate:payload.timestamp.slice(0,10),receipt:{...payload.receipt,timestamp:payload.timestamp,items:[]}}:{
       rows:payload.itemIds.map(id=>({id,description:'Cash Loan installment '+id,paid_date:'2026-11-30',current_proof:null})),
       originals:[],history:[],
      };
     }
     export async function uploadRetroProof(){return 'fake-path'}
    `}))
    await page.route('**/src/lib/retroProofOcr.js',route=>route.fulfill({contentType:'text/javascript',body:`
     export async function readReceiptDetails(){return {timestamp:'2026-11-28T14:35',amount:'2500.00',reference:'BANK-123'}}
     export function validReceiptTimestamp(value){return value==='2026-11-28T14:35'}
    `}))
    await page.goto(origin+fixturePath)
    const dialog=page.getByRole('dialog',{name:'Attach proof to paid transactions'})
    const body=dialog.locator('.retro-proof-body')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('textbox',{name:'Search paid transactions'})).toHaveCSS('font-size','16px')
    await expect.poll(()=>body.evaluate(el=>el.scrollHeight>el.clientHeight&&el.scrollWidth<=el.clientWidth)).toBe(true)
    await expect(dialog.locator('.retro-proof-items')).toHaveCSS('overflow-y','visible')
    const first=dialog.getByRole('checkbox').first()
    await first.check()
    const review=dialog.getByRole('button',{name:'Review selected items'})
    await expect(review).toBeInViewport({ratio:1})
    await review.click()
    await dialog.getByLabel('Proof file').setInputFiles({
     name:'sample-receipt-with-a-very-long-filename-for-mobile-layout.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-fixture'),
    })
    const date=dialog.getByLabel('Payment date and time as shown on the receipt')
    await expect(date).toHaveCSS('font-size','16px')
    await expect(dialog.getByLabel('Amount Paid')).toHaveValue('2500.00')
    await expect(dialog.getByLabel('Reference Number')).toHaveValue('BANK-123')
    await date.fill('2026-11-28T14:35')
    await expect(dialog.getByLabel('Date Paid preview')).toContainText('Nov 30, 2026 → Nov 28, 2026')
    await page.setViewportSize({width,height:390})
    const reason=dialog.getByLabel('Reason for the replacement or paid-date change')
    await reason.fill('Receipt shows the earlier settlement date.')
    const save=dialog.getByRole('button',{name:'Submit Proof of Payment'})
    await expect(save).toBeEnabled()
    await expect(save).toBeInViewport({ratio:1})
    await expect.poll(()=>body.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
    await save.click()
    await expect(dialog.getByRole('status')).toContainText('Date Paid updated')
    await expect(dialog.getByRole('button',{name:'Acknowledgement Receipt'})).toBeVisible()
    await expect(dialog.getByRole('button',{name:'Payment Confirmation'})).toBeVisible()
    await dialog.getByRole('button',{name:'Acknowledgement Receipt'}).click()
    await expect(dialog.getByRole('link',{name:'Preview Acknowledgement Receipt'})).toHaveAttribute('href',/^blob:/)
    await expect(dialog.getByRole('link',{name:'Download'})).toHaveAttribute('download',/Acknowledgement-Receipt.*\.pdf$/)
   }finally{await context.close()}
  }
 }finally{await app.close()}
})

test('assessed fees in borrower History show the ledger paid date',async({page})=>{
 await fixture(page)
 await page.evaluate(()=>{
  const fee={type:'Straight',feeAssessmentId:'assessment',amount:30,txnDate:'2026-11-02',dueDate:'2026-11-25',status:'paid'}
  stagingData={...stagingData,transactions:[
   {...fee,id:'paid-fee',description:'Finance charge',feeKind:'finance_charge',datePaid:'2026-11-30'},
   {...fee,id:'undated-fee',description:'Late payment fee',feeKind:'late_fee'},
   {...fee,id:'unpaid-fee',description:'Unpaid finance charge',feeKind:'finance_charge',status:'unpaid'}
  ]}
  go('history')
 })
 await page.getByRole('button',{name:'Fees',exact:true}).click()
 const paid=page.locator('[data-fee-ledger-id="paid-fee"]')
 await expect(paid).toContainText('Paid on Nov 30, 2026')
 await expect(paid).toContainText('Due Nov 25, 2026')
 await expect(paid).not.toContainText('Not recorded')
 await expect(page.locator('[data-fee-ledger-id="undated-fee"]')).toContainText('Not recorded')
 await expect(page.locator('[data-fee-ledger-id="unpaid-fee"]')).not.toContainText('Paid on')
})

test('statement due-date modes preview and submit the matching period',async({page})=>{
 await fixture(page)
 await page.evaluate(()=>{
  const row=stagingData.transactions[0]
  stagingData={...stagingData,transactions:['2026-10-25','2026-11-25','2026-12-25'].map((dueDate,i)=>({...row,id:'statement-'+i,dueDate}))}
  localToday=()=> '2026-12-08'
  mobileSave=async(action,payload)=>{window.lastStatement={action,payload}}
  go('invoices')
 })
 const count=page.locator('#invoiceCount'),mode=page.locator('#statementDateMode')
 const dates=page.locator('#statementSelectedDatesSummary')
 const [october,december]=await page.evaluate(()=>['2026-10-25','2026-12-25'].map(date=>stagingDate(date)))
 const pills=dates.locator('.statement-selected-date')
 await expect(pills).toHaveText([december])
 await expect(dates).toHaveCSS('margin-top','12px')
 await expect(pills.first()).toHaveCSS('border-radius','999px')
 await expect(count).toHaveText('1 transaction included')
 await expect.poll(()=>page.locator('.statement-dates').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(3)
 await page.locator('.statement-dates input[value="2026-10-25"]').check()
 await expect(pills).toHaveText([october,december])
 await expect(count).toHaveText('2 transactions included')
 await page.locator('#generateInvoice').click()
 const request=await page.evaluate(()=>window.lastStatement)
 expect(request.payload.dateFilter).toEqual({mode:'selected',dates:['2026-10-25','2026-12-25']})
 await mode.selectOption('range')
 await page.locator('#statementFromDate').fill('2026-10-25')
 await page.locator('#statementToDate').fill('2026-11-25')
 await expect(count).toHaveText('2 transactions included')
 await mode.selectOption('recent')
 const presets=page.getByRole('dialog',{name:'Preset period'})
 await expect(presets.getByRole('button',{name:'Close'})).toBeFocused()
 await expect(presets.getByRole('button')).toHaveText(['3 months','6 months','12 months','18 months','24 months','All time','Close'])
 await expect(count).toHaveText('2 transactions included')
 await presets.getByRole('button',{name:'All time'}).locator('span').click()
 await expect(presets).toHaveCount(0)
 await expect(page.locator('#statementPresetTrigger')).toHaveText('All time ›')
 await page.locator('#statementPresetTrigger').click()
 await page.keyboard.press('Escape')
 await expect(presets).toHaveCount(0)
 await expect(count).toHaveText('3 transactions included')
 await mode.selectOption('all')
 const statuses=page.getByRole('dialog',{name:'Transaction status'})
 await expect(statuses.getByRole('button')).toHaveText(['All','Paid','Unpaid','Cancelled','Refunded','Close'])
 await statuses.getByRole('button',{name:'Paid',exact:true}).locator('span').click()
 await expect(statuses).toHaveCount(0)
 await expect(page.locator('#statementStatusTrigger')).toHaveText('Paid')
 await expect(count).toHaveText('3 transactions included')
})
test('disbursement PDF uses the saved transaction date of a deduction',async({page})=>{
 await fixture(page)
 const pdf=await page.evaluate(()=>disbursementPdf({
  id:'DISB-DATE',date:'2026-12-01',issued:'2026-12-01',agreementDate:'2026-12-01',
  borrower:'Test Borrower',release:'assigned',receivingBank:{},gross:900,
  deductions:[{txnDate:'2026-08-17',dueDate:'2026-11-25',description:'Test deduction',amount:100}]
 }).text())
 expect(pdf).toContain('(2026-08-17) Tj')
 expect(pdf).toContain('(2026-11-25) Tj')
})

test('all due dates and all transactions clear a previous status filter and download the complete PDF',async({page})=>{
 await fixture(page)
 await page.evaluate(()=>{
  const seed=stagingData.transactions[0]
  const rows=Array.from({length:30},(_,i)=>({...seed,id:'all-'+String(i).padStart(2,'0'),description:'Open fixture '+i,status:'unpaid',dueDate:'2026-11-25'}))
   .concat([{...seed,id:'paid',description:'Paid fixture receipt',status:'paid',dueDate:'2026-12-01'},
    {...seed,id:'refunded',description:'Refunded fixture receipt',status:'refunded',dueDate:'2026-12-02'},
    {...seed,id:'cancelled',description:'Cancelled fixture receipt',status:'cancelled',dueDate:'2026-12-03'}])
  stagingData={...stagingData,transactions:rows}
  mobileSave=async(action,payload)=>{
   window.lastStatement=payload
   return {statement_number:'BST-ALL-FIXTURE',created_at:'2026-12-08',due_date:'2026-12-03',date_filter:payload.dateFilter,
    status_filter:payload.status,total_due:15000,rows:invoiceRows()}
  }
  go('invoices')
 })
 await page.locator('.invoice-statuses').getByRole('button',{name:'Unpaid',exact:true}).click()
 await page.locator('#statementDateMode').selectOption('all')
 await page.getByRole('dialog',{name:'Transaction status'}).getByRole('button',{name:'Close'}).click()
 await expect(page.locator('.invoice-statuses').getByRole('button',{name:'All',exact:true})).toHaveAttribute('aria-pressed','true')
 await expect(page.locator('#invoiceCount')).toHaveText('33 transactions included')
 const downloadPromise=page.waitForEvent('download')
 await page.locator('#generateInvoice').click()
 await page.getByRole('dialog',{name:'Invoice statement'}).getByRole('button',{name:'Download',exact:true}).click()
 const download=await downloadPromise
 const pdf=readFileSync(await download.path(),'utf8')
 expect(download.suggestedFilename()).toBe('BST-ALL-FIXTURE.pdf')
 for(const text of ['Open fixture 0','Paid fixture receipt','Refunded fixture receipt','Cancelled fixture receipt','ITEMIZED INVOICE \\(CONTINUED\\)'])expect(pdf).toContain(text)
 expect(await page.evaluate(()=>window.lastStatement)).toEqual({dateFilter:{mode:'all'},status:'All',scope:'all'})
 await expect(page.locator('#invoicePdfModal')).toHaveCount(0)
})

test('invoice list batches, sorts and keeps the status above the amount',async({page})=>{
 await page.setViewportSize({width:320,height:740})
 await fixture(page)
 await page.evaluate(()=>{
  const seed=stagingData.transactions[0]
  stagingData={...stagingData,transactions:Array.from({length:18},(_,i)=>({...seed,id:'invoice-'+i,description:'Invoice row '+i,txnDate:'2026-10-'+String(i+1).padStart(2,'0'),dueDate:'2026-11-25'}))}
  go('invoices')
 })
 const host=page.locator('#invoiceItems'),rows=host.locator('.statement-transaction')
 await expect(rows).toHaveCount(5)
 await expect(rows.first()).toContainText('Invoice row 17')
 await host.getByRole('button',{name:'View More',exact:true}).click()
 await expect(rows).toHaveCount(15)
 await host.getByRole('button',{name:'View More',exact:true}).click()
 await expect(rows).toHaveCount(18)
 await host.locator('#statementSort').selectOption('oldest')
 await expect(rows).toHaveCount(5)
 await expect(rows.first().locator('b').first()).toHaveText('Invoice row 0')
 const aligned=await rows.first().evaluate(row=>{
  const pill=row.querySelector('.transaction-status-tag').getBoundingClientRect()
  const amount=row.querySelector('.statement-transaction-value>b').getBoundingClientRect()
  return pill.bottom<=amount.top&&Math.abs(pill.right-amount.right)<1
 })
 expect(aligned).toBe(true)
})
test('custom invoice dates can be adjusted with sliders on mobile',async({page})=>{
 await page.setViewportSize({width:320,height:740})
 await fixture(page)
 await page.evaluate(()=>{
  const seed=stagingData.transactions[0]
  stagingData={...stagingData,transactions:['2026-11-01','2026-11-02','2026-11-03'].map((dueDate,i)=>({...seed,id:'slider-'+i,dueDate}))}
  go('invoices')
 })
 await page.locator('#statementDateMode').selectOption('range')
 const start=page.getByRole('slider',{name:'Adjust start date'})
 await start.press('ArrowRight')
 await expect(page.locator('#statementFromDate')).toHaveValue('2026-11-02')
 await expect(page.locator('#statementToDate')).toHaveValue('2026-11-03')
 await expect(page.locator('#invoiceCount')).toHaveText('2 transactions included')
 await page.getByRole('slider',{name:'Adjust end date'}).press('ArrowLeft')
 await expect(page.locator('#statementToDate')).toHaveValue('2026-11-02')
 await expect(page.locator('#invoiceCount')).toHaveText('1 transaction included')
})

test('payment confirmation waves appear in the dialog and the exported PNG',async({page})=>{
 await fixture(page)
 const result=await page.evaluate(async()=>{
  const model=paymentConfirmationModel({id:'wave-fixture',status:'approved',amount:1234,allocations:[]})
  const dialog=document.createElement('div')
  dialog.className='payment-confirmation-dialog';dialog.innerHTML=paymentConfirmationHTML(model);document.body.append(dialog)
  const content=dialog.querySelector('.payment-confirmation-content')
  const texture=getComputedStyle(content,'::before').backgroundImage
  const bitmap=await createImageBitmap(await paymentConfirmationImage(model))
  const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height
  const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close()
  return {texture:texture.startsWith('url("data:image/png'),top:[...ctx.getImageData(4,4,1,1).data],bottom:[...ctx.getImageData(canvas.width-5,canvas.height-23,1,1).data]}
 })
 expect(result).toEqual({texture:true,top:[18,63,91,255],bottom:[18,63,91,255]})
})

test('balance detail switches in both directions and retains its Back destination',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'})
 await fixture(page)
 await page.evaluate(()=>{
  const seed=stagingData.transactions[0]
  stagingData={...stagingData,transactions:[
   {...seed,id:'detail-current',description:'Current balance fixture',status:'unpaid',dueDate:'2026-11-25'},
   {...seed,id:'detail-next',description:'Next balance fixture',status:'unpaid',dueDate:'2026-12-10'}
  ],overrides:[{dueDates:['2026-11-25'],nextDueDates:['2026-12-10']}]}
  setmode(0);go('balance')
 })
 const hint=page.locator('.balance[data-balance-artwork]')
 await expect(page.getByText('Swipe the card to switch balances')).toHaveCount(0)
 await expect(page.getByRole('heading',{name:'Current Balance Due',exact:true})).toBeVisible()
 await hint.press('ArrowRight')
 await expect(page.getByRole('heading',{name:'Next Balance Due',exact:true})).toBeVisible()
 await expect(page.locator('[data-staging-transaction-id="detail-next"]')).toBeVisible()
 await expect(page.locator('[data-staging-transaction-id="detail-current"]')).toHaveCount(0)
 await page.locator('.balance[data-balance-artwork]').evaluate(card=>{
  card.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,isPrimary:true,pointerId:1,clientX:10,clientY:40}))
  card.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,isPrimary:true,pointerId:1,clientX:100,clientY:40}))
 })
 await expect(page.getByRole('heading',{name:'Current Balance Due',exact:true})).toBeVisible()
 await expect(page.locator('[data-staging-transaction-id="detail-current"]')).toBeVisible()
 await page.locator('#app .screen-back').click()
 await expect(page.locator('#app.dashboard-view')).toBeVisible()
 await expect(page.locator('.footer-brand')).toHaveText('LoanLedger PH · v4.12.26')
})

test('balance proof entry preselects current or next items and still requires confirmation',async({page})=>{
 await fixture(page)
 await page.evaluate(()=>{
  const seed=stagingData.transactions[0]
  stagingData={...stagingData,transactions:[
   {...seed,id:'due-now',description:'Current balance item',status:'unpaid',dueDate:'2026-11-25'},
   {...seed,id:'due-next',description:'Next balance item',status:'unpaid',dueDate:'2026-12-10'},
  ],overrides:[{dueDates:['2026-11-25'],nextDueDates:['2026-12-10']}]}
  mode=0;go('balance')
 })
 for(const [name,date] of [['Current balance item','Nov 25, 2026'],['Next balance item','Dec 10, 2026']]){
  await page.getByRole('button',{name:'Attach Proof of Payment'}).click()
  await expect(page.locator('#paymentSelectedDate')).toHaveText(date)
  await expect(page.getByRole('checkbox',{name:'Select '+name})).toBeChecked()
  await expect(page.locator('#allocationConfirm')).not.toBeChecked()
  await page.evaluate(()=>{go('dashboard');mode=1;go('balance')})
 }
})

test('Dashboard proof action uses only the displayed balance items', async ({page})=>{
 await fixture(page)
 await page.evaluate(()=>{
  const seed=stagingData.transactions[0]
  stagingData={...stagingData,transactions:[
   {...seed,id:'dashboard-current',description:'Dashboard current due',status:'unpaid',dueDate:'2026-11-25'},
   {...seed,id:'dashboard-next',description:'Dashboard next due',status:'unpaid',dueDate:'2026-12-10'},
  ],overrides:[{dueDates:['2026-11-25'],nextDueDates:['2026-12-10']}]}
  mode=1;render()
 })
 const breakdown=page.locator('section').filter({has:page.getByRole('heading',{name:'Transactions Detailed Breakdown',exact:true})})
 await breakdown.getByRole('button',{name:'Attach Proof of Payment'}).click()
 await expect(page.locator('#paymentSelectedDate')).toHaveText('Dec 10, 2026')
 await expect(page.getByRole('checkbox',{name:'Select Dashboard next due'})).toBeChecked()
 await expect(page.getByRole('checkbox',{name:'Select Dashboard current due'})).toHaveCount(0)
 await expect(page.locator('#allocationConfirm')).not.toBeChecked()
})

test('Transactions switches between all three transaction types with one active panel', async ({page})=>{
 await page.setViewportSize({width:320,height:740})
 await fixture(page)
 await page.evaluate(()=>go('transactions'))
 const types=page.getByRole('tablist',{name:'Transaction types'})
 await expect(types.getByRole('tab')).toHaveText(['Cash Loan','Retail Installments','Straight Transactions'])
 const cash=types.getByRole('tab',{name:'Cash Loan'})
 await expect(cash).toHaveAttribute('aria-selected','true')
 await cash.press('ArrowRight')
 await expect(types.getByRole('tab',{name:'Retail Installments'})).toHaveAttribute('aria-selected','true')
 await types.getByRole('tab',{name:'Straight Transactions'}).click()
 await expect(page.getByRole('tabpanel',{name:'Straight Transactions'})).toBeVisible()
 await expect(page.getByRole('tabpanel',{name:'Retail Installments'})).toHaveCount(0)
 await expect(page.getByRole('tablist',{name:'Transaction activity'})).toBeVisible()
})

test('Dashboard payment cards use shared artwork, switch views and move transfer accounts',async({page})=>{
 await page.setViewportSize({width:390,height:740})
 await fixture(page)
 await page.evaluate(()=>{
  const seed=stagingData.transactions[0]
  stagingData={...stagingData,transactions:[
   {...seed,id:'dash-current',status:'unpaid',dueDate:'2026-12-10'},
   {...seed,id:'dash-next',status:'unpaid',dueDate:'2026-12-25'}
  ],overrides:[{dueDates:['2026-12-10'],nextDueDates:['2026-12-25']}]}
  mobileCall=async(action,{scope})=>{
   if(action!=='balance-artwork')throw Error('Unexpected action')
   window.dashboardArtScopes=(window.dashboardArtScopes||[]).concat(scope)
   return {artwork:{data:'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==',color:'#214466'}}
  }
  balanceArtworkCache.clear();render()
 })
 const card=page.locator('#balance')
 await expect(card).toContainText('Current Balance Due')
 await expect(card).toContainText('Due Date: Dec 10, 2026')
 const artwork=card.locator('.balance-artwork-image')
 await expect(artwork).toBeVisible()
 await expect(artwork).toHaveAttribute('src',/^blob:/)
 await expect(artwork).toHaveCSS('mask-image',/linear-gradient.*linear-gradient/)
 await expect(artwork).toHaveCSS('object-fit','contain')
 const artworkBounds=await artwork.evaluate(el=>{
  const layer=el.parentElement.getBoundingClientRect()
  const card=el.closest('#balance')
  return {
   height:layer.height/card.clientHeight,
   top:(layer.top-card.getBoundingClientRect().top-card.clientTop)/card.clientHeight,
  }
 })
 expect(artworkBounds.height).toBeCloseTo(.75,2)
 expect(artworkBounds.top).toBeCloseTo(.07,2)
 await expect(card.locator('.dashboard-payment-footer')).toContainText('Borrower account')
 await expect(card.locator('.dashboard-payment-footer')).toContainText('Swipe to switch')
 await expect(card.getByRole('button',{name:'View transfer accounts'})).toHaveCount(0)
 await expect(page.getByRole('region',{name:'Supported transfer channels'}).getByRole('button',{name:'View transfer accounts'})).toBeVisible()
 await expect(card.locator('.account-credit-summary')).toHaveCount(0)
 await page.getByRole('button',{name:'Switch Dashboard balance view'}).click()
 await expect(card).toContainText('Next Balance Due')
 await expect(card).toContainText('Next Due Date: Dec 25, 2026')
 await expect(card.locator('.balance-artwork-image')).toBeVisible()
 expect(await page.evaluate(()=>window.dashboardArtScopes)).toEqual(['current','next'])
 await page.evaluate(()=>{stagingData.user.creditBalance=25;render()})
 await expect(card.locator('.account-credit-summary')).toContainText('25.00')
 await card.getByRole('button',{name:/1 item in this balance/}).click()
 await expect(page.getByRole('heading',{name:'Next Balance Due',exact:true})).toBeVisible()
 await expect(page.locator('[data-staging-transaction-id="dash-next"]')).toBeVisible()
})

test('iPhone balance artwork advances between decoded frames',async({page})=>{
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,'platform',{get:()=> 'MacIntel'})
  Object.defineProperty(navigator,'maxTouchPoints',{get:()=> 5})
 })
 await fixture(page)
 await page.evaluate(()=>{
  const image=document.createElement('canvas');image.width=8;image.height=16
  const ctx=image.getContext('2d')
  ctx.fillStyle='red';ctx.fillRect(0,0,8,8);ctx.fillStyle='lime';ctx.fillRect(0,8,8,8)
  mobileCall=async(action,payload)=>{
   if(action!=='balance-artwork'||payload.frames!==true)throw Error('Expected iPhone artwork request')
   return {artwork:{data:image.toDataURL('image/webp'),width:8,height:8,delays:[150,150],color:'#123f5b'}}
  }
  balanceArtworkCache.clear();render()
 })
 const canvas=page.locator('#balance canvas.balance-artwork-image')
 await expect(canvas).toBeVisible()
 const colors=await canvas.evaluate(async element=>{
  const ctx=element.getContext('2d'),samples=new Set()
  for(let i=0;i<18;i++){
   const [r,g]=ctx.getImageData(4,4,1,1).data
   samples.add(r>g?'red':'green')
   await new Promise(resolve=>setTimeout(resolve,35))
  }
  return [...samples].sort()
 })
 expect(colors).toEqual(['green','red'])
 await expect.poll(()=>canvas.evaluate(el=>{
  const ctx=el.getContext('2d')
  return ctx.getImageData(0,0,1,1).data[3]<ctx.getImageData(4,4,1,1).data[3]
 })).toBe(true)
 await page.emulateMedia({reducedMotion:'reduce'})
 await expect(canvas).toHaveCount(0)
})

test('Loan Profile and payoff cards reuse the installment abstract wave artwork in light and dark',async({page})=>{
 await page.setViewportSize({width:350,height:740})
 await fixture(page)
 await page.evaluate(()=>{
  stagingData={...stagingData,transactions:[...stagingData.transactions,{id:'art-due',loanId:'activity-loan',description:'Upcoming installment',type:'Installment',status:'unpaid',amount:500,dueDate:'2027-01-25',txnDate:'2026-10-01',n:2}]}
  go('loanProfile')
 })
 const inspect=async selector=>page.locator(selector).first().evaluate(el=>{
  const style=getComputedStyle(el,'::before')
  return {wave:style.backgroundImage,events:style.pointerEvents,position:style.position,layer:style.zIndex}
 })
 const hero=await inspect('.pp-profile-hero'),detail=await inspect('.pp-overview')
 for(const card of [hero,detail]){
  expect(card.wave).toContain('radial-gradient');expect(card.wave).toContain('linear-gradient')
  expect(card.events).toBe('none');expect(card.position).toBe('absolute');expect(card.layer).toBe('-1')
 }
 await page.locator('#loan-profile-progress').getByRole('button',{name:'Pace',exact:true}).click()
 expect((await inspect('.pp-hero')).wave).toBe(hero.wave)
 expect((await inspect('.pp-card')).wave).toBe(detail.wave)
 await page.getByRole('button',{name:'Simulate Faster Payoff'}).click()
 expect((await inspect('.pp-hero')).wave).toBe(hero.wave)
 expect((await inspect('.pp-card')).wave).toBe(detail.wave)
 for(const mode of ['Target Date','By %','Full Settle']){
  await page.getByRole('button',{name:mode,exact:true}).click()
  expect((await inspect('.pp-hero')).wave).toBe(hero.wave)
  expect((await inspect('.pp-card')).wave).toBe(detail.wave)
 }
 await page.evaluate(()=>document.body.classList.add('dark'))
 const dark=await inspect('.pp-card')
 expect(dark.wave).toContain('radial-gradient')
 expect(dark.wave).not.toBe(detail.wave)
 await expect(page.getByRole('button',{name:'Review settlement with lender'})).toBeVisible()
})
test('Loan Profile displays scoped progress, repayment pace, and read-only payoff modes',async({page})=>{
 await page.setViewportSize({width:350,height:740})
 await fixture(page)
 await page.evaluate(()=>{
  stagingData={...stagingData,loans:[...stagingData.loans,{id:'closed-plan',label:'Closed plan',principal:200,durationMonths:1,txnDate:'2026-09-01',monthlyRate:0}],transactions:[...stagingData.transactions,
   {id:'open-installment',loanId:'activity-loan',description:'Remaining installment',type:'Installment',status:'unpaid',originalAmount:500,paidAmount:100,remainingAmount:400,amount:400,txnDate:'2026-10-01',dueDate:'2027-01-25',n:2},
   {id:'closed-installment',loanId:'closed-plan',description:'Closed installment',type:'Installment',status:'paid',amount:200,txnDate:'2026-09-01',datePaid:'2026-10-01',dueDate:'2026-10-01',n:1}]}
  window.payoffBefore=JSON.stringify(stagingData.transactions);go('loanProfile')
 })
 const progress=page.locator('#loan-profile-progress')
 await expect(progress).toBeVisible()
 const toggle=progress.getByRole('switch',{name:'Include fully paid loans'})
 await expect(toggle).not.toBeChecked()
 await expect(progress).toContainText('600.00')
 await expect(progress).toContainText('400.00')
 await expect(progress).toContainText('0 of 1 plans closed')
 await expect(progress.getByRole('progressbar')).toHaveAttribute('aria-valuenow','0')
 await toggle.evaluate(el=>{window.originalPayoffSwitch=el})
 await toggle.click()
 await expect(toggle).toBeChecked()
 await expect(progress).toContainText('800.00')
 await expect(progress).toContainText('1 of 2 plans closed')
 await expect(progress.getByRole('progressbar')).toHaveAttribute('aria-valuenow','50')
 expect(await toggle.evaluate(el=>el===window.originalPayoffSwitch)).toBe(true)
 await toggle.click()
 await expect(progress).toContainText('600.00')
 await expect(progress).not.toContainText('800.00')
 await expect(progress).toContainText('0 of 1 plans closed')
 await progress.getByRole('button',{name:'Pace',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Repayment Pace',exact:true})).toBeVisible()
 await expect(page.getByRole('heading',{name:'Monthly Velocity'})).toBeVisible()
 await page.getByRole('button',{name:'YTD',exact:true}).click()
 await expect(page.getByRole('button',{name:'YTD',exact:true})).toHaveAttribute('aria-pressed','true')
 await page.getByRole('button',{name:'Simulate Faster Payoff'}).click()
 await expect(page.getByRole('heading',{name:'Payoff Simulator'})).toBeVisible()
 await page.getByRole('button',{name:'Target Date',exact:true}).click()
 await expect(page.locator('.pp-hero')).toContainText('22.23')
 await page.getByRole('button',{name:'12 mos',exact:true}).click()
 await expect(page.locator('.pp-hero')).toContainText('33.34')
 await page.evaluate(()=>{downloadAppFile=async(blob,name)=>{window.payoffDownload={name,source:await blob.text(),type:blob.type};return true}})
 await page.getByRole('button',{name:'Save simulation goal'}).click()
 await expect.poll(()=>page.evaluate(()=>window.payoffDownload?.type)).toBe('application/pdf')
 expect(await page.evaluate(()=>window.payoffDownload.source.startsWith('%PDF-1.4'))).toBe(true)
 await page.getByRole('button',{name:'Review message to lender'}).click()
 await expect(page.locator('.chat-pending-file')).toContainText('LoanLedger-Payoff-target-')
 const report=await page.evaluate(async()=>{
  const attachment=pendingChatAttachment,source=atob(attachment.data.split(',')[1])
  const lib=await loadProofLibrary('pdfjsLib','/assets/ocr/pdf.min.mjs')
  lib.GlobalWorkerOptions.workerSrc='/assets/ocr/pdf.worker.min.mjs'
  const task=lib.getDocument({data:Uint8Array.from(source,c=>c.charCodeAt(0)),isEvalSupported:false})
  const pdf=await task.promise,lines=[]
  for(let i=1;i<=pdf.numPages;i++){const p=await pdf.getPage(i),t=await p.getTextContent();lines.push(...t.items.map(item=>item.str))}
  await task.destroy()
  return {same:source===window.payoffDownload.source&&attachment.name===window.payoffDownload.name,content:lines.join(' ')}
 })
 expect(report.same).toBe(true);expect(report.content).toContain('Payoff Simulation Report');expect(report.content).toContain('open-installment');expect(report.content).toContain('PHP 33.34')
 await page.getByRole('button',{name:'Remove attachment'}).click()
 await page.evaluate(()=>{chatDraft='';go('loanProfile')})
 await page.getByRole('button',{name:'Simulate payoff'}).click()
 await page.getByRole('button',{name:'By %',exact:true}).click()
 await page.getByRole('button',{name:'50%',exact:true}).click()
 await expect(page.locator('.pp-hero')).toContainText('200.00')
 await page.getByRole('button',{name:'Full Settle',exact:true}).click()
 await expect(page.locator('.pp-hero')).toContainText('400.00')
 await expect(page.getByText('Not a lender-issued quote')).toBeVisible()
 await expect(page.getByText('Not confirmed',{exact:true})).toBeVisible()
 await expect(page.getByText('Remaining installment',{exact:true})).toBeVisible()
 expect(await page.evaluate(()=>JSON.stringify(stagingData.transactions)===window.payoffBefore)).toBe(true)
 await page.getByRole('button',{name:'Review settlement with lender'}).click()
 await expect(page.locator('#chatDraft')).toHaveValue(/Estimated full settlement/)
 await expect(page.locator('.chat-pending-file')).toContainText('LoanLedger-Settlement-Estimate-')
 expect(await page.evaluate(()=>{const source=atob(pendingChatAttachment.data.split(',')[1]);return source.startsWith('%PDF-1.4')&&source.includes('Full Settlement Estimate')&&source.includes('PHP 400.00')})).toBe(true)
})
