import { displayRecordReference } from '../lib/displayRecordReference.js'
import {useMemo,useRef,useState} from 'react'
import {useApp} from '../context/AppContext'
import {buildCreditActivity,buildPaymentAdjustments} from '../lib/paymentReadModel'
import {formatDate,formatPeso} from '../lib/amortization'
import {Button,Modal} from './ui'
import RetailBrandLogo from './RetailBrandLogo'

export default function PaymentAdjustmentActivity({ownerId:requestedOwner,search='',showActivityTabs=false}){
 const {session,users,paymentPostings,transactions,archivedTransactions,paymentLogs,hiddenPaymentBreakdowns,setPaymentBreakdownVisibility}=useApp()
 const [selected,setSelected]=useState(()=>new Set()),[showDeleted,setShowDeleted]=useState(false),[review,setReview]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const [activityTab,setActivityTab]=useState('breakdown'),[creditLimit,setCreditLimit]=useState(10)
 const running=useRef(false)
 const admin=session?.user.role==='admin',owner=admin?requestedOwner:session?.user.id
 const rows=useMemo(()=>{
  const ids=owner?[owner]:admin?[...new Set(paymentPostings.map(p=>p.user_id))]:[]
  return ids.flatMap(ownerId=>buildPaymentAdjustments({ownerId,postings:paymentPostings,transactions:[...transactions,...archivedTransactions],logs:paymentLogs}).map(r=>({...r,ownerId}))).sort((a,b)=>String(b.date).localeCompare(String(a.date)))
 },[owner,admin,paymentPostings,transactions,archivedTransactions,paymentLogs])
 const creditRows=useMemo(()=>{
  if(!admin||!showActivityTabs||activityTab!=='credit')return []
  const ids=owner?[owner]:[...new Set(paymentPostings.map(posting=>posting.user_id))]
  const ledger=[...transactions,...archivedTransactions]
  return ids.flatMap(ownerId=>buildCreditActivity({ownerId,postings:paymentPostings,transactions:ledger,logs:paymentLogs}).map(row=>({...row,ownerId})))
    .sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.recordedAt).localeCompare(String(a.recordedAt)))
 },[activityTab,admin,showActivityTabs,owner,paymentPostings,transactions,archivedTransactions,paymentLogs])
 const creditMatches=row=>!search||[row.reference,displayRecordReference(row.reference),row.note,users.find(user=>user.id===row.ownerId)?.name].join(' ').toLowerCase().includes(search.toLowerCase())
 const visibleCredit=creditRows.filter(creditMatches)
 const hidden=new Set(hiddenPaymentBreakdowns.map(row=>row.posting_id))
 const visible=rows.filter(r=>(!hidden.has(r.id)||(admin&&showDeleted))&&(!search||JSON.stringify([r.reference,displayRecordReference(r.reference),r.note,r.dueDates,r.allocations,users.find(u=>u.id===r.ownerId)?.name]).toLowerCase().includes(search.toLowerCase())))
 const selectable=visible.filter(r=>!hidden.has(r.id)),selectedIds=selectable.filter(r=>selected.has(r.id)).map(r=>r.id),allSelected=selectable.length>0&&selectedIds.length===selectable.length
 const toggle=id=>setSelected(previous=>{const next=new Set(previous);if(next.has(id))next.delete(id);else next.add(id);return next})
 const openReview=(ids,hide)=>{setError('');setReview({ids,hide,key:crypto.randomUUID()})}
 const confirm=async()=>{
  if(running.current)return;running.current=true;setBusy(true);setError('')
  try{const result=await setPaymentBreakdownVisibility(review.ids,review.hide,review.key);if(result.error)throw Error(result.error);setNotice(`${review.ids.length} breakdown${review.ids.length===1?'':'s'} ${review.hide?'deleted':'restored'}. Payments and balances are unchanged.`);setSelected(new Set());setReview(null)}
  catch(failure){setError(failure.message)}finally{running.current=false;setBusy(false)}
 }
 const tabsEnabled=admin&&showActivityTabs
 const tabs=tabsEnabled&&<div role="tablist" aria-label="Transaction activity" className="mb-4 grid grid-cols-2 gap-0 rounded-t-2xl bg-white text-sm font-semibold dark:bg-slate-900">
  {[['breakdown','Payment Breakdown'],['credit','Account Credit Activity']].map(([id,label])=><button key={id} type="button" role="tab" id={'txn-activity-tab-'+id} aria-controls={'txn-activity-'+id} aria-selected={activityTab===id} tabIndex={activityTab===id?0:-1}
   onClick={()=>setActivityTab(id)} onKeyDown={event=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return
    event.preventDefault()
    const next=event.key==='Home'?'breakdown':event.key==='End'?'credit':id==='breakdown'?'credit':'breakdown'
    setActivityTab(next)
    event.currentTarget.parentElement.querySelector('#txn-activity-tab-'+next)?.focus()
   }}
   className={'min-h-12 border-b-4 px-2 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] '+(activityTab===id?'border-emerald-700 text-emerald-800 dark:text-emerald-300':'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200')}>{label}</button>)}
 </div>
 if(!tabsEnabled&&(!rows.length||(!admin&&!visible.length)))return null
 return <>{tabs}{tabsEnabled&&<div role="tabpanel" id="txn-activity-credit" aria-labelledby="txn-activity-tab-credit" hidden={activityTab!=='credit'} className="mb-6 space-y-3">
  {activityTab==='credit'&&<>
   <p className="text-sm text-slate-600 dark:text-slate-300">Recorded applications and reversals of existing borrower credit.</p>
   {!visibleCredit.length&&<p className="rounded-xl border border-slate-200 p-4 text-sm">No account credit activity to show.</p>}
   {visibleCredit.slice(0,creditLimit).map(row=><article key={row.id} className="space-y-2 rounded-xl border border-slate-200 bg-emerald-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-900">
    <div className="flex flex-wrap items-start justify-between gap-2"><strong>{row.status==='reversal'?'Credit application reversed':row.status==='reversed'?'Account credit applied (reversed)':'Account credit applied'}</strong><b>{formatPeso(row.creditUsed)}</b></div>
    <p>{[users.find(user=>user.id===row.ownerId)?.name||'Borrower',formatDate(row.date),displayRecordReference(row.reference)].filter(Boolean).join(' · ')}</p>
    {!!row.allocations.length&&<details><summary className="cursor-pointer">Allocation breakdown ({row.allocations.length})</summary><ul className="mt-2 space-y-2">{row.allocations.map((allocation,index)=><li key={index}><strong>{allocation.description}</strong><p>{allocation.dueDate&&'Due '+formatDate(allocation.dueDate)+' · '}{formatPeso(allocation.amount)}</p><p>Balance before: {formatPeso(allocation.beforeBalance)} · After: {formatPeso(allocation.afterBalance)}</p></li>)}</ul></details>}
    <FullReference value={row.reference}/>
    {row.note&&<p className="break-words">{row.note}</p>}
   </article>)}
   {visibleCredit.length>creditLimit&&<Button variant="secondary" onClick={()=>setCreditLimit(limit=>limit+10)}>Show more</Button>}
  </>}
 </div>}
 <div role={tabsEnabled?'tabpanel':undefined} id={tabsEnabled?'txn-activity-breakdown':undefined} aria-labelledby={tabsEnabled?'txn-activity-tab-breakdown':undefined} hidden={tabsEnabled&&activityTab!=='breakdown'}><section aria-label="Payment breakdown" className="mb-6 space-y-3"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-base font-semibold text-slate-900">Payment breakdown</h2>{admin&&<label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={showDeleted} onChange={e=>{setShowDeleted(e.target.checked);setSelected(new Set())}}/> Show deleted breakdowns</label>}</div><p className="text-sm text-slate-600">From saved postings. These amounts are already reflected in balances.</p>
 {admin&&selectable.length>0&&<div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-xs"><label className="flex items-center gap-2"><input type="checkbox" aria-label="Select all visible payment breakdowns" checked={allSelected} disabled={busy} onChange={()=>setSelected(allSelected?new Set():new Set(selectable.map(r=>r.id)))}/> Select visible</label><span>{selectedIds.length} selected</span><Button variant="danger" disabled={busy||!selectedIds.length} onClick={()=>openReview(selectedIds,true)}>Delete selected breakdowns</Button></div>}
 {notice&&<p className="text-xs text-emerald-700" role="status">{notice}</p>}
 {!visible.length&&<p className="rounded-xl border border-slate-200 p-4 text-sm text-slate-500">No payment breakdowns to show.</p>}
 {visible.map(r=><article key={r.id} data-payment-adjustment-id={r.id} className={`rounded-xl border p-4 text-sm ${r.status==='reversed'?'border-slate-200 bg-slate-50':'border-emerald-200 bg-emerald-50/60'}`}>
  {admin&&<div className="mb-3 flex flex-wrap items-center justify-between gap-2">{hidden.has(r.id)?<span className="text-xs text-slate-500">Deleted breakdown</span>:<label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" aria-label={'Select payment breakdown '+(r.reference||r.id)} checked={selectedIds.includes(r.id)} disabled={busy} onChange={()=>toggle(r.id)}/> Select</label>}<Button variant="secondary" disabled={busy} onClick={()=>openReview([r.id],!hidden.has(r.id))}>{hidden.has(r.id)?'Restore breakdown':'Delete breakdown'}</Button></div>}
  <header className="flex flex-wrap justify-between gap-2"><strong className="flex items-center gap-2"><RetailBrandLogo compact transaction={{id:r.id,type:'Straight',transactionGroup:'adjustments'}}/>{r.kind==='overpayment'?'Overpayment':'Partial Payment'} for {r.dueDates.length?r.dueDates.map(formatDate).join(' · '):'unallocated credit'}</strong><strong>−{formatPeso(Math.abs(r.amount))}</strong></header>
  <p className="mt-1 text-xs text-slate-600">{admin&&`${users.find(u=>u.id===r.ownerId)?.name||'Borrower'} · `}{formatDate(r.date)}{r.status==='reversed'?' · Reversed':''}{r.reference&&` · ${displayRecordReference(r.reference)}`}</p>
  {admin&&<FullReference value={r.reference}/>}
  <details className="mt-3"><summary className="cursor-pointer font-medium">Allocation breakdown</summary><p className="mt-2">Cash received: {formatPeso(r.cashReceived)} · Credit used: {formatPeso(r.creditUsed)} · Applied to dues: {formatPeso(r.totalApplied)}</p><ul className="mt-2 space-y-2">{r.allocations.map((a,i)=><li key={i} className="rounded-lg bg-white/70 p-3"><strong>{a.description}</strong>{a.dueDate&&<p>Due {formatDate(a.dueDate)}</p>}<p>Before: {formatPeso(a.beforeBalance)} · Applied: {formatPeso(a.amount)} · After: {formatPeso(a.afterBalance)}</p></li>)}</ul></details>{r.note&&<p className="mt-2 break-words text-xs text-slate-600">{r.note}</p>}
 </article>)}
 {review&&<Modal open title={review.hide?'Delete payment breakdowns':'Restore payment breakdowns'} onClose={()=>{if(!busy)setReview(null)}} footer={<><Button variant="secondary" disabled={busy} onClick={()=>setReview(null)}>Cancel</Button><Button variant={review.hide?'danger':'primary'} disabled={busy} onClick={confirm}>{busy?'Saving…':`${review.hide?'Delete':'Restore'} ${review.ids.length} breakdown${review.ids.length===1?'':'s'}`}</Button></>}><p className="text-sm text-slate-600">{review.hide?'Hide':'Restore'} these {review.ids.length} breakdown{review.ids.length===1?'':'s'} in admin and borrower Transactions and History? Recorded payments, allocations and balances will stay unchanged.</p>{error&&<p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}</Modal>}
 </section></div></>
}

function FullReference({value}){
 if(displayRecordReference(value)===value||!value)return null
 return <details className="text-xs"><summary className="cursor-pointer">Full reference</summary><code className="select-all break-all">{value}</code></details>
}
