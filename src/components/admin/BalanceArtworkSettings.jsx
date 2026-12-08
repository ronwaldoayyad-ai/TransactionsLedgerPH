import {useEffect,useState} from 'react'
import {useApp} from '../../context/AppContext'
import {balanceArtworkRequest,maxBalanceGifBytes,saveBalanceArtwork} from '../../lib/balanceArtwork'
import {companionEnabled} from '../../lib/serviceEndpoint'
import {Button} from '../ui'

const labels={current:'Current Balance Due',next:'Next Balance Due'}
const initial={scopes:['current','next'],audience:'all',borrowerIds:[]}
const fileData=file=>new Promise((resolve,reject)=>{
 const reader=new FileReader()
 reader.onload=()=>resolve(reader.result)
 reader.onerror=()=>reject(Error('Unable to read this GIF.'))
 reader.readAsDataURL(file)
})

export default function BalanceArtworkSettings(){
 const {users}=useApp()
 const [selection,setSelection]=useState(initial),[file,setFile]=useState(null),[preview,setPreview]=useState(''),[query,setQuery]=useState('')
 const [assignments,setAssignments]=useState([]),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('')
 const eligible=users.filter(user=>user.role==='user'&&user.status==='active')
 const names=new Map(users.map(user=>[user.id,user.name]))
 const visible=eligible.filter(user=>[user.name,user.email].some(value=>String(value||'').toLowerCase().includes(query.trim().toLowerCase())))
 useEffect(()=>{
  if(!companionEnabled)return
  const controller=new AbortController()
  balanceArtworkRequest('list',{},controller.signal).then(result=>setAssignments(result.assignments)).catch(error=>{if(!controller.signal.aborted)setError(error.message)})
  return ()=>controller.abort()
 },[])
 useEffect(()=>{
  if(!file)return
  const url=URL.createObjectURL(file)
  const timer=setTimeout(()=>setPreview(url),0)
  return ()=>{clearTimeout(timer);URL.revokeObjectURL(url)}
 },[file])
 if(!companionEnabled)return null
 function chooseFile(event){
  const chosen=event.target.files[0]
  event.target.value='';setError('');setNotice('');setPreview('')
  if(!chosen)return
  if(chosen.type!=='image/gif'||!chosen.size||chosen.size>maxBalanceGifBytes){
   setFile(null);setError('Choose an animated GIF up to 13 MB.');return
  }
  setFile(chosen)
 }
 function toggle(field,value){
  setSelection(previous=>({...previous,[field]:previous[field].includes(value)?previous[field].filter(item=>item!==value):[...previous[field],value]}))
 }
 async function save(nextFile){
  if(busy)return
  setBusy(true);setError('');setNotice('')
  try{
   const payload={...selection,borrowerIds:selection.audience==='all'?[]:selection.borrowerIds}
   await saveBalanceArtwork({...payload,filename:nextFile?.name},nextFile?await fileData(nextFile):null)
   setFile(null);setPreview('')
   setNotice(nextFile?'Balance card artwork saved.':'Balance card artwork removed for the selected audience.')
   const result=await balanceArtworkRequest('list')
   setAssignments(result.assignments)
  }catch(error){setError(error.message)}
  finally{setBusy(false)}
 }
 const canApply=selection.scopes.length>0&&(selection.audience==='all'||selection.borrowerIds.length>0)
 return <section className="group-logo-settings" aria-labelledby="balance-artwork-title">
  <header><h2 id="balance-artwork-title">Balance card artwork</h2><p>Upload an animated GIF for the Current Balance Due or Next Balance Due card. Borrower-specific artwork takes priority over artwork assigned to everyone.</p></header>
  <fieldset disabled={busy} className="grid gap-3 border-0 p-0">
   <legend className="font-semibold">Balance cards</legend>
   <div className="flex flex-wrap gap-4">{Object.entries(labels).map(([scope,label])=><label key={scope} className="flex items-center gap-2">
    <input type="checkbox" checked={selection.scopes.includes(scope)} onChange={()=>toggle('scopes',scope)} />{label}
   </label>)}</div>
   <label className="grid gap-1">Audience<select value={selection.audience} onChange={event=>setSelection({...selection,audience:event.target.value})}>
    <option value="all">All borrowers</option><option value="selected">Specific borrowers</option>
   </select></label>
   {selection.audience==='selected'&&<div className="grid gap-2">
    <label className="grid gap-1">Find borrowers<input type="search" value={query} onChange={event=>setQuery(event.target.value)} /></label>
    <p>{selection.borrowerIds.length} selected</p>
    <div className="grid max-h-44 gap-2 overflow-y-auto" aria-label="Active borrowers">{visible.length?visible.map(user=><label key={user.id} className="flex items-center gap-2">
     <input type="checkbox" checked={selection.borrowerIds.includes(user.id)} onChange={()=>toggle('borrowerIds',user.id)} />{user.name}
    </label>):<p>No active borrowers match your search.</p>}</div>
   </div>}
   <label className="grid gap-1">Animated GIF<input type="file" accept="image/gif,.gif" onChange={chooseFile} /></label>
   <p className="group-logo-help">Up to 13 MB, 720 × 720 pixels, and 120 frames. Artwork appears on the right side of the card.</p>
   {preview&&<img src={preview} alt="Selected balance artwork preview" className="max-h-36 max-w-full rounded-xl object-contain" />}
  </fieldset>
  <div className="group-logo-actions">
   <Button disabled={!canApply||!file||busy} onClick={()=>save(file)}>Save artwork</Button>
   <Button variant="secondary" disabled={!canApply||busy} onClick={()=>save(null)}>Remove selected assignments</Button>
  </div>
  {error&&<p className="group-logo-error" role="alert">{error}</p>}
  {notice&&<p className="group-logo-notice" role="status">{notice}</p>}
  <details><summary>Current assignments ({assignments.length})</summary>
   {assignments.length?<ul className="grid gap-2">{assignments.map(row=><li key={row.scope+':'+row.borrowerId}>
    <strong>{labels[row.scope]}</strong> · {row.borrowerId?names.get(row.borrowerId)||'Borrower account':'All borrowers'} · {row.filename}
   </li>)}</ul>:<p>No artwork assignments yet.</p>}
  </details>
 </section>
}
