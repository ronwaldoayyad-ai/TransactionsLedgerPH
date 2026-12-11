import { useState } from 'react'
import { useApp } from '../context/AppContext'
import { supabase } from '../supabaseClient'
import { retroProofAction } from '../lib/retroProof'
import { Button } from './ui'

const mimeTypes={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',pdf:'application/pdf'}

export default function ReceiptTimeBackfill(){
 const {payments,refreshData}=useApp()
 const [busy,setBusy]=useState(false),[status,setStatus]=useState('')
 const pending=payments.filter(proof=>proof.filePath&&!proof.receiptTransactionAt&&!proof.receiptTransactionTime)

 async function run(){
  setBusy(true);setStatus('Preparing receipt scan…')
  let completed=0,recognized=0,failed=0,batch=[]
  async function save(){
   if(!batch.length)return
   await retroProofAction('retro-proof',{action:'record-receipt-scans',results:batch})
   batch=[]
  }
  async function scan(){
   const {readReceiptDetails}=await import('../lib/retroProofOcr')
   for(const proof of pending){
    try{
     const signal=AbortSignal.timeout(60000)
     const {data:blob,error}=await supabase.storage.from('payment-proofs').download(proof.filePath,{}, {signal})
     if(error||!blob?.size||blob.size>10485760)throw Error('Proof unavailable.')
     const extension=proof.filePath.split('.').pop()?.toLowerCase()
     const file=new File([blob],proof.fileName||'receipt',{type:mimeTypes[extension]||blob.type})
     const details=await readReceiptDetails(file,signal,{knownDate:proof.paidDate,timestampOnly:true})
     const stamp=details.classification==='invalid'?null:details.timestamp||null
     const clock=details.classification==='invalid'||stamp?null:details.time||null
     batch.push({id:proof.id,path:proof.filePath,stamp,clock})
     if(stamp||clock)recognized++
    }catch{failed++}
    completed++
    setStatus('Scanned '+completed+' of '+pending.length+' files')
    if(batch.length===8)await save()
   }
   await save()
   setStatus('Scanned '+completed+' files. Found '+recognized+' receipt times.'+(failed?' '+failed+' files could not be opened or scanned and can be retried.':''))
  }
  try{
   if(navigator.locks)await navigator.locks.request('loanledger-receipt-time-backfill',{ifAvailable:true},lock=>lock?scan():setStatus('A receipt scan is running in another tab.'))
   else await scan()
  }catch(error){setStatus(error.message||'Receipt scanning stopped. You can retry the remaining files.')}
  finally{await refreshData().catch(()=>{});setBusy(false)}
 }

 if(!pending.length&&!busy&&!status)return null
 return <div className="flex flex-wrap items-center gap-2">
  {(pending.length>0||busy)&&<Button variant="secondary" disabled={busy} onClick={run}>Scan existing receipt times{busy?'…':''}</Button>}
  {status&&<span role="status" className="text-sm text-slate-600">{status}</span>}
 </div>
}
