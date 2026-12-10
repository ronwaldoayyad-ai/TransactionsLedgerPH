import {useEffect,useState} from 'react'
import {Button} from './ui'
import {formatPeso} from '../lib/amortization'

async function receiptPdf(kind,id,receipt){
 const {jsPDF}=await import('jspdf')
 const pdf=new jsPDF()
 pdf.setFontSize(19)
 pdf.text(kind,14,20)
 pdf.setFontSize(11)
 const total=receipt.items.reduce((sum,item)=>sum+Math.round(Number(item.amount)*100),0)/100
 const lines=[
  'LoanLedger PH','Receipt ID: RP-'+id,
  'Receipt transaction date and time: '+receipt.timestamp.replace('T',' '),
  'Amount on receipt: '+(receipt.amount?'PHP '+receipt.amount:'Not recorded'),
  'Reference number: '+(receipt.reference||'Not recorded'),
  'Selected transactions total: '+formatPeso(total).replace('₱','PHP '),
  'Date Paid applied: '+receipt.timestamp.slice(0,10),
  'This proof records a payment for previously paid items.',
  '',
  ...receipt.items.flatMap(item=>[item.description,'Original billed amount: PHP '+item.amount+' | Due: '+(item.dueDate||'—')+' | Previous Date Paid: '+(item.previousDate||'—'),'']),
 ]
 let y=29
 for(const text of lines.flatMap(line=>pdf.splitTextToSize(line,182))){
  if(y>279){pdf.addPage();y=20}
  pdf.text(text,14,y);y+=6
 }
 return new File([pdf.output('blob')],kind.replaceAll(' ','-')+'-RP-'+id+'.pdf',{type:'application/pdf'})
}

export default function PaidProofDocuments({id,receipt,loadProof}){
 const [document,setDocument]=useState(null)
 const [active,setActive]=useState('')
 const [error,setError]=useState('')
 useEffect(()=>()=>{if(document)URL.revokeObjectURL(document.url)},[document])
 async function prepare(kind){
  setActive(kind);setError('');setDocument(null)
  try{
   const file=kind==='Payment Proof'?await loadProof():await receiptPdf(kind,id,receipt)
   setDocument({file,url:URL.createObjectURL(file),kind})
  }catch(failure){setError(failure.message||'Unable to open the document.')}
  finally{setActive('')}
 }
 async function share(){
  try{await navigator.share({files:[document.file]})}
  catch(failure){if(failure.name!=='AbortError')setError('Sharing failed. Download the file and share it from your device.')}
 }
 return <section className="space-y-2" aria-label="Paid proof documents">
  <div className="flex flex-wrap gap-2">
   {['Payment Proof',...(receipt?['Acknowledgement Receipt','Payment Confirmation']:[])].map(kind=><Button key={kind} variant="secondary" disabled={!!active} onClick={()=>prepare(kind)}>{active===kind?'Preparing…':kind}</Button>)}
  </div>
  {document&&<div className="flex flex-wrap items-center gap-3 text-sm">
   <a className="retro-proof-link text-blue-800 underline" href={document.url} target="_blank" rel="noreferrer">Preview {document.kind}</a>
   <a className="retro-proof-link text-blue-800 underline" href={document.url} download={document.file.name}>Download</a>
   {navigator.canShare?.({files:[document.file]})&&<Button variant="secondary" onClick={share}>Share</Button>}
  </div>}
  {error&&<p role="alert">{error}</p>}
 </section>
}
