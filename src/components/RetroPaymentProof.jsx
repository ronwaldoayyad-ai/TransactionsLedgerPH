import {useEffect,useId,useRef,useState} from 'react'
import {Button,inputClass} from './ui'
import Icon from './Icon'
import PaidProofDocuments from './PaidProofDocuments'
import './RetroPaymentProof.css'
import {formatDate,formatPeso} from '../lib/amortization'
import {readReceiptDetails,validReceiptTimestamp} from '../lib/retroProofOcr'
import {transactionGroup} from '../lib/transactionGroups'
import {retroProofAction,uploadRetroProof} from '../lib/retroProof'

const dateLabel=date=>date?formatDate(date):'Not recorded'
const clockLabel=timestamp=>timestamp.replace('T',' ')
const limit=100
const noInitialItems=[]

export default function RetroPaymentProof({actor,borrowers,borrowerId,transactions,initialIds=noInitialItems,onClose,onSaved}){
 const [owner,setOwner]=useState(borrowerId||'')
 const [selection,setSelection]=useState(()=>new Set(initialIds))
 const [filter,setFilter]=useState('')
 const [dueFilter,setDueFilter]=useState('')
 const [paidFilter,setPaidFilter]=useState('')
 const [review,setReview]=useState(null)
 const [file,setFile]=useState(null)
 const [preview,setPreview]=useState('')
 const [timestamp,setTimestamp]=useState('')
 const [detected,setDetected]=useState('')
 const [receiptAmount,setReceiptAmount]=useState('')
 const [receiptReference,setReceiptReference]=useState('')
 const [savedReceipt,setSavedReceipt]=useState(null)
 const [reason,setReason]=useState('')
 const [busy,setBusy]=useState(initialIds.length?'review':'')
 const [reading,setReading]=useState(false)
 const [error,setError]=useState('')
 const [saved,setSaved]=useState('')
 const [savedUrl,setSavedUrl]=useState(null)
 const formId=useId()
 const dialogRef=useRef(null)
 const bodyRef=useRef(null)
 const titleRef=useRef(null)
 const scan=useRef(null)
 const attempt=useRef(null)

 useEffect(()=>{
  const dialog=dialogRef.current
  const viewport=window.visualViewport
  const syncViewport=()=>{
   if(!viewport||Math.abs(viewport.scale-1)>0.01)return
   dialog.style.setProperty('--proof-usable-height',viewport.height+'px')
   dialog.style.setProperty('--proof-bottom',Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop)+'px')
  }
  syncViewport()
  dialog.showModal()
  viewport?.addEventListener('resize',syncViewport)
  viewport?.addEventListener('scroll',syncViewport)
  return ()=>{
   viewport?.removeEventListener('resize',syncViewport)
   viewport?.removeEventListener('scroll',syncViewport)
   dialog.close()
   scan.current?.abort()
  }
 },[])
 useEffect(()=>{
  bodyRef.current?.scrollTo({top:0})
  titleRef.current?.focus({preventScroll:true})
 },[review,saved])
 useEffect(()=>{
  if(!initialIds.length||!borrowerId)return undefined
  const controller=new AbortController()
  retroProofAction('retro-proof',{action:'inspect',borrowerId,itemIds:[...initialIds].sort()},controller.signal)
   .then(result=>{if(!controller.signal.aborted)setReview(result)})
   .catch(error=>{if(!controller.signal.aborted)setError(error.message)})
   .finally(()=>{if(!controller.signal.aborted)setBusy('')})
  return ()=>controller.abort()
 },[borrowerId,initialIds])
 useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview)},[preview])

 const search=filter.trim().toLowerCase()
 const eligible=transactions.filter(t=>t.userId===owner&&t.status==='paid'&&!t.archivedAt&&transactionGroup(t)!=='adjustments'&&
  (!dueFilter||t.dueDate===dueFilter)&&(!paidFilter||t.datePaid===paidFilter)&&(!search||[t.description,t.dueDate,t.datePaid].some(text=>String(text||'').toLowerCase().includes(search))))
 const date=timestamp.slice(0,10)
 const needsReason=review&&(review.originals.length>0||review.rows.some(row=>row.current_proof||(row.paid_date&&row.paid_date!==date)))
 const ids=[...selection].sort()
 const selectedTotal=transactions.filter(t=>t.userId===owner&&selection.has(t.id)).reduce((sum,t)=>sum+Math.round(Number(t.originalAmount??t.amount)*100),0)/100

 function toggle(id){
  setSelection(previous=>{
   const next=new Set(previous)
   if(next.has(id))next.delete(id)
   else if(next.size<limit)next.add(id)
   return next
  })
 }

 async function reviewItems(){
  setBusy('review');setError('')
  try{setReview(await retroProofAction('retro-proof',{action:'inspect',borrowerId:owner,itemIds:ids}))}
  catch(failure){setError(failure.message)}
  finally{setBusy('')}
 }

 function resetReview(){
  scan.current?.abort();scan.current=null;attempt.current=null
  setReview(null);setSavedUrl(null);setFile(null);setPreview('');setTimestamp('');setDetected('');setReceiptAmount('');setReceiptReference('');setReason('');setError('');setReading(false)
 }

 async function readFile(next){
  scan.current?.abort();scan.current=null;attempt.current=null
  setFile(null);setPreview('');setDetected('');setReceiptAmount('');setReceiptReference('');setTimestamp('');setError('');setReading(false)
  if(!next)return
  if(!['image/jpeg','image/png','image/webp','application/pdf'].includes(next.type)||next.size<1||next.size>5242880){
   setError('Choose a JPG, PNG, WebP, or PDF file up to 5 MB.');return
  }
  setFile(next);setPreview(URL.createObjectURL(next))
  const controller=new AbortController()
  scan.current=controller;setReading(true)
  try{
   const candidate=await readReceiptDetails(next,controller.signal)
   if(scan.current===controller){setDetected(candidate.timestamp);setTimestamp(candidate.timestamp);setReceiptAmount(candidate.amount);setReceiptReference(candidate.reference)}
  }catch{
   // The same file can still be used when its timestamp is readable by the uploader.
  }finally{
   if(scan.current===controller){scan.current=null;setReading(false)}
  }
 }

 async function openProof(proof,original){
  setBusy('proof');setError('');setSavedUrl(null)
  try{
   const {url}=await retroProofAction('retro-proof',{action:'open',borrowerId:owner,itemIds:ids,id:proof.id,original})
   setSavedUrl({url,name:proof.name})
  }catch(failure){setError(failure.message)}
  finally{setBusy('')}
 }

 async function loadSavedProof(proof){
  if(savedReceipt?.id===proof.id&&file)return file
  const {url}=await retroProofAction('retro-proof',{action:'open',borrowerId:owner,itemIds:ids,id:proof.id})
  const response=await fetch(url)
  if(!response.ok)throw Error('The proof file is unavailable.')
  const blob=await response.blob()
  return new File([blob],proof.name||'payment-proof',{type:blob.type})
 }
 const receiptReady=/^\d{1,10}(?:\.\d{1,2})?$/.test(receiptAmount)&&Number(receiptAmount)>0&&!!receiptReference.trim()
 async function save(event){
  event.preventDefault()
  if(busy||!file||!receiptReady||!validReceiptTimestamp(timestamp)||needsReason&&!reason.trim())return
  setBusy('save');setError('')
  attempt.current??=crypto.randomUUID()
  try{
   const path=await uploadRetroProof(actor.id,attempt.current,file)
   const result=await retroProofAction('retro-proof',{
    action:'save',borrowerId:owner,itemIds:ids,key:attempt.current,path,name:file.name,
    receipt:{amount:receiptAmount,reference:receiptReference.trim()},timestamp,source:detected===timestamp?'extracted':'manual',reason,expected:review.rows.map(({id,paid_date,current_proof})=>({id,paid_date,current_proof})),
   })
   setSavedReceipt(result)
   setSaved('Proof attached. Date Paid updated to '+dateLabel(result.paidDate)+'.')
   Promise.resolve().then(()=>onSaved?.()).catch(()=>{})
  }catch(failure){setError(failure.message)}
  finally{setBusy('')}
 }

 return <dialog ref={dialogRef} className="retro-proof-dialog" aria-labelledby={formId+'-title'} onCancel={event=>{
  event.preventDefault()
  if(!busy)onClose()
 }} onClick={event=>{
  if(busy||event.target!==event.currentTarget)return
  const bounds=event.currentTarget.getBoundingClientRect()
  if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)onClose()
 }}>
  <header className="retro-proof-header">
   <h2 id={formId+'-title'} ref={titleRef} tabIndex={-1}>Attach proof to paid transactions</h2>
   <button type="button" onClick={onClose} disabled={!!busy} aria-label="Close"><Icon name="x" className="h-5 w-5"/></button>
  </header>
  <div className="retro-proof-body" ref={bodyRef}>
   {saved?<><p role="status" className="mb-4">{saved}</p><PaidProofDocuments id={savedReceipt.id} receipt={savedReceipt.receipt} loadProof={()=>loadSavedProof(savedReceipt)}/></>:
    <form id={formId} className="space-y-4" onSubmit={save}>
    {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {!review?<>
     {borrowers&&<label className="block space-y-1 text-sm">Borrower
      <select className={inputClass} value={owner} onChange={event=>{setOwner(event.target.value);setSelection(new Set());setFilter('')}} disabled={!!busy}>
       <option value="">Choose a borrower</option>{borrowers.map(user=><option key={user.id} value={user.id}>{user.name}</option>)}
      </select>
     </label>}
     {owner&&<>
      <label className="block space-y-1 text-sm">Search paid transactions
       <input className={inputClass} value={filter} onChange={event=>setFilter(event.target.value)} placeholder="Description or date (YYYY-MM-DD)" disabled={!!busy}/>
      </label>
      <div className="grid grid-cols-2 gap-2">
       <label className="min-w-0 text-sm">Due Date<input className={inputClass} type="date" value={dueFilter} onChange={event=>setDueFilter(event.target.value)}/></label>
       <label className="min-w-0 text-sm">Paid Date<input className={inputClass} type="date" value={paidFilter} onChange={event=>setPaidFilter(event.target.value)}/></label>
      </div>
      <div className="retro-proof-items space-y-2 rounded-xl border border-slate-200 p-2">
       {eligible.length?eligible.map(t=><label key={t.id} className="retro-proof-item flex items-start gap-3 rounded-lg p-2 text-sm hover:bg-slate-50">
        <input type="checkbox" className="retro-proof-checkbox mt-1 shrink-0" checked={selection.has(t.id)} onChange={()=>toggle(t.id)} disabled={!!busy||selection.size>=limit&&!selection.has(t.id)}/>
        <span className="retro-proof-item-label min-w-0"><strong>{t.description}</strong><br/>
         {formatPeso(t.originalAmount??t.amount)} · Due {dateLabel(t.dueDate)} · Paid {dateLabel(t.datePaid)}</span>
       </label>):<p className="p-2 text-sm text-slate-600">No matching paid transactions.</p>}
      </div>
     </>}
    </>:<>
     {(review.originals.length>0||review.history.length>0)&&<section aria-label="Existing proof and history" className="space-y-2 rounded-xl bg-slate-50 p-3 text-sm">
      <h3 className="font-semibold">Existing proof and upload history</h3>
      {[...review.originals.map(proof=>({...proof,original:true})),...review.history].map(proof=><div key={proof.id} className="border-t border-slate-200 pt-2">
       <button type="button" className="retro-proof-link break-all text-left font-medium text-blue-800 underline" disabled={!!busy} onClick={()=>openProof(proof,proof.original===true)}>{proof.name||'Original payment proof'}</button>
       {!proof.original&&proof.receipt_details&&<PaidProofDocuments id={proof.id} receipt={proof.receipt_details} loadProof={()=>loadSavedProof(proof)}/>}
       {!proof.original&&<p className="text-slate-600">{clockLabel(proof.receipt_timestamp)} · {proof.actor_role==='admin'?'Admin':'Borrower'} · {proof.date_source==='manual'?'Entered manually':'Read from receipt'}{proof.reason&&' · '+proof.reason}</p>}
       {!proof.original&&<ul className="text-xs text-slate-600">{proof.items.map(item=><li key={item.id}>{review.rows.find(row=>row.id===item.id)?.description}: {dateLabel(item.previousDate)} → {dateLabel(item.paidDate)}</li>)}</ul>}
      </div>)}
      {savedUrl&&<a className="retro-proof-link font-semibold text-blue-800 underline" href={savedUrl.url} target="_blank" rel="noreferrer">Open {savedUrl.name||'proof'}</a>}
     </section>}
     <p className="font-semibold">Selected total {formatPeso(selectedTotal)}</p>
     <fieldset disabled={!!busy} className="space-y-4">
      <label className="block space-y-1 text-sm">Proof file
       <input className={inputClass} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required onChange={event=>readFile(event.target.files[0])}/>
      </label>
      {preview&&<a href={preview} target="_blank" rel="noreferrer" className="retro-proof-link text-sm font-semibold text-blue-800 underline">View uploaded receipt</a>}
      {reading&&<p role="status" className="text-sm">Reading the receipt… <button type="button" className="retro-proof-link text-blue-800 underline" onClick={()=>{scan.current?.abort();scan.current=null;setReading(false)}}>Enter manually</button></p>}
      <label className="block space-y-1 text-sm">Amount Paid
       <input className={inputClass} inputMode="decimal" value={receiptAmount} required disabled={reading} onChange={event=>setReceiptAmount(event.target.value)}/>
      </label>
      <label className="block space-y-1 text-sm">Reference Number
       <input className={inputClass} value={receiptReference} maxLength={80} required disabled={reading} onChange={event=>setReceiptReference(event.target.value)}/>
      </label>
      <label className="block space-y-1 text-sm">Payment date and time as shown on the receipt
       <input className={inputClass} type="datetime-local" step="1" value={timestamp} disabled={reading} required onChange={event=>setTimestamp(event.target.value)}/>
       <small className="block text-slate-600">{detected===timestamp&&detected?'Read from receipt. Confirm the date and time before saving.':'Enter the date and time exactly as printed on the receipt.'}</small>
      </label>
      <div className="retro-proof-dates space-y-2 rounded-xl border border-slate-200 p-3 text-sm" aria-label="Date Paid preview">
       {review.rows.map(row=><p key={row.id}><strong>{row.description}</strong><br/>{dateLabel(row.paid_date)} → {dateLabel(validReceiptTimestamp(timestamp)?date:'')}</p>)}
      </div>
      {needsReason&&<label className="block space-y-1 text-sm">Reason for the replacement or paid-date change
       <textarea className={inputClass} value={reason} onChange={event=>setReason(event.target.value)} required maxLength={2000}/>
      </label>}
     </fieldset>
    </>}
   </form>}
  </div>
  <footer className="retro-proof-actions">
   {saved?<Button onClick={onClose}>Done</Button>:review?<>
    <Button variant="secondary" onClick={resetReview} disabled={!!busy}>Back</Button>
    <Button type="submit" form={formId} disabled={!!busy||reading||!file||!receiptReady||!validReceiptTimestamp(timestamp)||!!needsReason&&!reason.trim()}>
     {busy==='save'?'Saving…':'Submit Proof of Payment'}
    </Button>
   </>:<>
    <p className="text-sm text-slate-600" aria-live="polite">{selection.size} of {limit} items selected · Total {formatPeso(selectedTotal)}</p>
    <Button onClick={reviewItems} disabled={!selection.size||!!busy}>{busy?'Loading…':'Review selected items'}</Button>
   </>}
  </footer>
 </dialog>
}
