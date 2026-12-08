import {moneyCents} from './paymentAllocation.js'

function comparePostingOrder(a,b) {
  return String(a.created_at??a.effective_date).localeCompare(String(b.created_at??b.effective_date))||
    String(a.id).localeCompare(String(b.id))
}

function postingDueTotals(ownerId,postings,dues) {
  const orderedPostings=[...postings].sort(comparePostingOrder)
  const openingByDue=new Map()
  for(const posting of orderedPostings){
    for(const allocation of posting.allocation_rows||[]){
      if(allocation.user_id!==ownerId||openingByDue.has(allocation.transaction_id))continue
      const before=moneyCents(allocation.before_balance)
      openingByDue.set(allocation.transaction_id,posting.reversal_of?before-moneyCents(allocation.amount):before)
    }
  }
  const balances=new Map(), cashToDate=new Map(), cashByPosting=new Map(), summaries=new Map()
  const remainingByDue=new Map()
  for(const due of dues.values()){
    const amount=Number(due.originalAmount??due.amount)
    if(!due.dueDate||amount<=0||!Number.isFinite(amount)||['cancelled','refunded'].includes(due.status))continue
    const cents=openingByDue.get(due.id)??(due.status==='paid'?0:moneyCents(due.remainingAmount??due.amount??due.originalAmount))
    remainingByDue.set(due.dueDate,(remainingByDue.get(due.dueDate)??0)+cents)
    balances.set(due.id,cents)
  }
  for(const posting of orderedPostings){
    const appliedByDate=new Map(), dueBeforePosting=new Map()
    for(const allocation of posting.allocation_rows||[]){
      if(allocation.user_id!==ownerId)continue
      const due=dues.get(allocation.transaction_id),date=due?.dueDate??null
      const applied=moneyCents(allocation.amount),before=moneyCents(allocation.before_balance)
      appliedByDate.set(date,(appliedByDate.get(date)??0)+applied)
      const previous=balances.get(due?.id)
      if(previous===undefined)continue
      const remaining=remainingByDue.get(date)
      // Use the saved pre-payment balance for touched items and the running
      // unpaid balance for the rest of this due date.
      if(!posting.reversal_of)dueBeforePosting.set(date,(dueBeforePosting.get(date)??remaining)+before-previous)
      const after=posting.reversal_of?before:before-applied
      balances.set(due.id,after)
      remainingByDue.set(date,remainingByDue.get(date)+after-previous)
    }
    if(posting.reversal_of){
      for(const [date,cash] of cashByPosting.get(posting.reversal_of)||[]){
        cashToDate.set(date,(cashToDate.get(date)??0)-cash)
      }
      continue
    }
    const cash=moneyCents(posting.cash_amount??0),credit=moneyCents(posting.credit_used??0)
    const applied=[...appliedByDate.values()].reduce((sum,value)=>sum+value,0)
    const cashShares=new Map(), rows=[]
    let appliedSoFar=0,cashAssigned=0,creditAssigned=0
    // Multi-date postings store funding only at posting level. Split by each
    // date's share of allocations, keeping all centavos in the posting totals.
    if(!appliedByDate.size)appliedByDate.set(null,0)
    for(const [date,amount] of [...appliedByDate].sort(([a],[b])=>String(a??'').localeCompare(String(b??'')))){
      appliedSoFar+=amount
      const cashThroughDate=applied?Math.round(cash*(appliedSoFar/applied)):cash
      const creditThroughDate=applied?Math.round(credit*(appliedSoFar/applied)):credit
      const cashShare=cashThroughDate-cashAssigned,creditShare=creditThroughDate-creditAssigned
      cashAssigned=cashThroughDate
      creditAssigned=creditThroughDate
      if(date){
        cashShares.set(date,cashShare)
        cashToDate.set(date,(cashToDate.get(date)??0)+cashShare)
      }
      const before=dueBeforePosting.get(date)??remainingByDue.get(date)
      rows.push({dueDate:date,totalAmountDue:before==null?null:before/100,
        cashReceived:cashShare/100,creditUsed:creditShare/100,appliedToDues:amount/100,
        totalCashReceived:date?cashToDate.get(date)/100:null,
        totalBalanceAfter:remainingByDue.has(date)?remainingByDue.get(date)/100:null})
    }
    cashByPosting.set(posting.id,cashShares)
    summaries.set(posting.id,rows)
  }
  return summaries
}

// Presentation only: these rows are never added to transactions or balance totals.
export function buildPaymentAdjustments({ownerId,postings=[],transactions=[],logs=[],hiddenPostingIds=[]}) {
  if(!ownerId)return []
  const own=new Map(postings.filter(p=>p.user_id===ownerId).map(p=>[p.id,p]))
  const reversed=new Set([...own.values()].filter(p=>p.reversal_of).map(p=>p.reversal_of))
  const dues=new Map(transactions.filter(t=>t.userId===ownerId).map(t=>[t.id,t]))
  const references=new Map(logs.filter(l=>l.userId===ownerId).map(l=>[l.sourcePostingId,l.reference]))
  const hidden=new Set(hiddenPostingIds)
  const dueTotals=postingDueTotals(ownerId,own.values(),dues)
  return [...own.values()].filter(p=>!hidden.has(p.id)&&!p.reversal_of&&moneyCents(p.cash_amount??0)>0).flatMap(p=>{
    const allocations=(p.allocation_rows||[]).filter(a=>a.user_id===ownerId).map(a=>{
      const t=dues.get(a.transaction_id),amount=moneyCents(a.amount),before=moneyCents(a.before_balance)
      return {description:t?.description||'Previously recorded due',dueDate:t?.dueDate||null,amount:amount/100,beforeBalance:before/100,afterBalance:(before-amount)/100}
    })
    const excess=moneyCents(p.credit_added??0),partial=allocations.some(a=>a.afterBalance>0)
    if(!excess&&!partial)return []
    return [{id:p.id,kind:excess?'overpayment':'partial',amount:-(excess||moneyCents(p.cash_amount))/100,
      date:p.effective_date,recordedAt:p.created_at,reference:references.get(p.id)||'',note:p.note||'',
      status:reversed.has(p.id)?'reversed':'applied',cashReceived:moneyCents(p.cash_amount)/100,
      creditUsed:moneyCents(p.credit_used??0)/100,totalApplied:moneyCents(p.allocated_amount??0)/100,
      dueDates:[...new Set(allocations.map(a=>a.dueDate).filter(Boolean))].sort(),allocations,dueTotals:dueTotals.get(p.id)}]
  }).sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.recordedAt).localeCompare(String(a.recordedAt))||String(a.id).localeCompare(String(b.id)))
}

export function transactionAmounts(row) {
  const text=String(row.amount), appliedCents=moneyCents(row.amount_applied ?? 0)
  const originalCents=text.startsWith('-')?-moneyCents(text.slice(1)):moneyCents(row.amount)
  const open=['unpaid','past_due'].includes(row.status)
  if(originalCents<0 && !appliedCents)return {originalAmount:originalCents/100,paidAmount:0,remainingAmount:open?originalCents/100:0,amount:originalCents/100}
  if(appliedCents>originalCents)throw Error('Applied payment exceeds its original due.')
  const remainingAmount=open ? (originalCents-appliedCents)/100 : 0
  // Existing balance screens consume amount. Keep the scheduled amount separately;
  // persistence must always retain the original, never write this remainder back.
  return {originalAmount:originalCents/100,paidAmount:appliedCents/100,remainingAmount,amount:open?remainingAmount:originalCents/100}
}

// Read immutable allocation snapshots. Never reconstruct activity from current
// dues or notification text, which can change independently of a posting.
export function buildCreditActivity({ownerId,postings=[],transactions=[],logs=[]}) {
  if(!ownerId)return []
  const own=new Map(postings.filter(p=>p.user_id===ownerId).map(p=>[p.id,p]))
  const reversed=new Set([...own.values()].filter(p=>p.reversal_of).map(p=>p.reversal_of))
  const dues=new Map(transactions.filter(t=>t.userId===ownerId).map(t=>[t.id,t]))
  const references=new Map(logs.filter(l=>l.userId===ownerId).map(l=>[l.sourcePostingId,l.reference]))
  return [...own.values()].filter(p=>moneyCents(p.credit_used??0)>0).map(p=>({
    id:p.id,date:p.effective_date,recordedAt:p.created_at,
    reference:references.get(p.id)||'',note:p.note||'',
    creditUsed:moneyCents(p.credit_used)/100,cashIncluded:moneyCents(p.cash_amount)/100,totalApplied:(moneyCents(p.allocated_amount)-moneyCents(p.correction_credit_reclaimed??0))/100,
    status:p.reversal_of?'reversal':reversed.has(p.id)?'reversed':'applied',
    allocations:(p.allocation_rows||[]).filter(a=>a.user_id===ownerId).map(a=>{
      const t=dues.get(a.transaction_id),amount=moneyCents(a.amount),balance=moneyCents(a.before_balance)
      return {description:t?.description||'Previously recorded due',dueDate:t?.dueDate||null,amount:amount/100,
        beforeBalance:(p.reversal_of?balance-amount:balance)/100,afterBalance:(p.reversal_of?balance:balance-amount)/100}
    }),
  })).sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.recordedAt).localeCompare(String(a.recordedAt))||String(a.id).localeCompare(String(b.id)))
}
