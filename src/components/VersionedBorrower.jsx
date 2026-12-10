import RetroPaymentProof from './RetroPaymentProof'
import { companionEnabled, serviceEndpoint } from '../lib/serviceEndpoint'
import {readBalanceArtwork} from '../lib/balanceArtwork'
import { guestSupportPayload } from '../lib/guestSupportPayload'
import {mobileActionError} from '../lib/mobileActionError'
import {buildCreditActivity,buildPaymentAdjustments} from '../lib/paymentReadModel'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useApp } from '../context/AppContext'
import { useMessages } from '../context/MessagesContext'
import { useNotifications } from '../context/NotificationsContext'
import { useInvoices } from '../context/InvoicesContext'
import { useDisbursements } from '../context/DisbursementsContext'
import { useLoanRequests } from '../context/LoanRequestsContext'
import { mobileEnabled, supabase, setLoginPersistence } from '../supabaseClient'
import { buildRequestSchedule, monthlyInstallment } from '../lib/loanRequest'
import { retroProofAction, uploadRetroProof } from '../lib/retroProof'
import { readReceiptDetails } from '../lib/retroProofOcr'
import { executeMobileCall, loadMobileExtras, clearMobileAttachmentCache, validateMobileFile } from '../lib/mobileLocalFlow'
import { useRecordRefresh } from '../lib/recordRefresh'
import { useLocation, useNavigate } from 'react-router-dom'
import { sessionDestination } from '../lib/sessionDestination'
import { useReleaseAccess } from '../context/ReleaseAccessContext'
import {useRetailBrands} from '../context/RetailBrandsContext'
import {scopeRetailBranding} from '../lib/retailBrands'

// The approved HTML owns presentation. React owns authenticated data and never
// sends credentials, auth tokens or server keys into the presentation frame.
export default function VersionedBorrower({ children }) {
  const { enabled: releaseEnabled, borrower } = useReleaseAccess()
  const app = useApp()
  const brands=useRetailBrands()
  const messages = useMessages()
  const notifications = useNotifications()
  const invoices = useInvoices()
  const disbursements = useDisbursements()
  const requests = useLoanRequests()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const frame = useRef(null)
  const [ready, setReady] = useState(false)
  const [retroProofOwner,setRetroProofOwner]=useState(null)
  const [retroProofIds,setRetroProofIds]=useState([])
  const [frameGeneration,setFrameGeneration]=useState(0)
  const lastDelivery=useRef(null)
  const [preference, setPreference] = useState(null)
  const [extras,setExtras]=useState(null)
  const [extrasError,setExtrasError]=useState('')
  const extrasGeneration=useRef(0)
  const current = useRef(null)
  useLayoutEffect(() => { current.current = { app, messages, notifications, invoices, disbursements, requests } })
  const refreshExtras=useCallback(async()=>{
    const owner=current.current?.app.session?.user.id
    if(!owner)return
    const generation=++extrasGeneration.current
    try{const loaded=await loadMobileExtras(owner);if(generation===extrasGeneration.current&&current.current?.app.session?.user.id===owner){setExtras(loaded);setPreference(loaded.preference);setExtrasError('')}}
    catch{if(generation===extrasGeneration.current)setExtrasError('Some account details could not be loaded. Please retry.')}
  },[])
  const preferenceOwner = mobileEnabled && releaseEnabled && borrower.ready && borrower.interface === 'new' && app.session?.user.role !== 'admin' ? app.session?.user.id : undefined
  useRecordRefresh(refreshExtras, !!preferenceOwner)
  useEffect(() => {
    clearMobileAttachmentCache()
    let active = true
    const generation = extrasGeneration
    queueMicrotask(() => { if (active) { setPreference(null); if (preferenceOwner) refreshExtras() } })
    if (!preferenceOwner) return () => { active = false; ++generation.current }
    let channel=supabase.channel('mobile-extras-'+preferenceOwner)
    for(const table of ['support_tickets','support_ticket_events','message_hidden','borrower_statements','notification_reactions'])channel=channel.on('postgres_changes',{event:'*',schema:'public',table},refreshExtras)
    channel=channel.subscribe()
    const profileChannel=supabase.channel('borrower-profile-'+preferenceOwner)
      .on('postgres_changes',{event:'*',schema:'public',table:'borrower_preferences',filter:'user_id=eq.'+preferenceOwner},()=>{
        current.current?.app.refreshOwnProfile().catch(()=>setExtrasError('Your profile could not be refreshed. Please retry.'))
        refreshExtras()
      }).subscribe()
    // Only actual changes to borrower details trigger a targeted update.
    // Bulk records are refreshed explicitly; tab focus must never reset work.
    return () => {active = false; ++generation.current;supabase.removeChannel(channel);supabase.removeChannel(profileChannel)}
  },[preferenceOwner,refreshExtras])
  const publicLegalPath = /^\/(?:privacy|terms)\/?$/.test(pathname)
  const active = mobileEnabled && !publicLegalPath && app.session?.user.role !== 'admin' && !app.session?.needsPasswordSetup && (!app.session || (releaseEnabled && borrower.ready && borrower.interface === 'new'))
  const destination = sessionDestination(app.session)
  useEffect(() => {
    if (active && app.session && !app.authLoading && (pathname === '/login' || pathname === '/admin' || pathname.startsWith('/admin/'))) {
      navigate(destination, { replace: true })
    }
  }, [active, app.session, app.authLoading, pathname, destination, navigate])
  const post = (payload) => frame.current?.contentWindow?.postMessage({ channel: 'loanledger-v41224', ...payload }, location.origin)
  useEffect(()=>{
    if(!active||!ready)return
    let queued=0
    const send=()=>{queued=0;const element=frame.current;if(!element)return;const rect=element.getBoundingClientRect(),v=window.visualViewport,scale=element.clientHeight/Math.max(1,rect.height);element.contentWindow?.postMessage({channel:'loanledger-v41224',type:'visible-viewport',height:(v?.height||innerHeight)*scale,top:Math.max(0,((v?.offsetTop||0)-rect.top)*scale)},location.origin)}
    const queue=()=>{if(!queued)queued=requestAnimationFrame(send)}
    send();window.visualViewport?.addEventListener('resize',queue);window.visualViewport?.addEventListener('scroll',queue);window.addEventListener('resize',queue)
    return()=>{cancelAnimationFrame(queued);window.visualViewport?.removeEventListener('resize',queue);window.visualViewport?.removeEventListener('scroll',queue);window.removeEventListener('resize',queue)}
  },[active,ready,frameGeneration])
  useEffect(()=>{const changed=()=>frame.current?.contentWindow?.postMessage({channel:'loanledger-v41224',type:'notification-rules-updated'},location.origin);window.addEventListener('loanledger-notification-rules-changed',changed);return()=>window.removeEventListener('loanledger-notification-rules-changed',changed)},[])
  useEffect(() => {
    if (!active) return
    const receive = async (event) => {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow || event.data?.channel !== 'loanledger-v41224') return
      const { type, email, password, id } = event.data
      const { app: latest } = current.current
      if (type === 'ready') { lastDelivery.current=null;setReady(true);setFrameGeneration(n=>n+1);return }
      if(type==='language'){const language=event.data.language==='Filipino'?'Filipino':'English';window.dispatchEvent(new CustomEvent('loanledger-language',{detail:language}));return}
      if (type === 'login') {
        try { setLoginPersistence(event.data.remember!==false);const result = await latest.signInWithPassword(String(email || ''), String(password || '')); if (result.error) post({type:'error', message:result.error, authFailure:true, login:result.login}) }
        catch { post({type:'error', message:'Unable to sign in. Check your connection and try again.'}) }
      }
      if(type==='retro-proof-open'&&companionEnabled&&latest.isLive&&!latest.isViewingAs&&latest.session?.user.role==='user'){
        const ids=event.data.itemIds
        setRetroProofIds(Array.isArray(ids)?ids.filter(id=>typeof id==='string').slice(0,100):[])
        setRetroProofOwner(latest.session.user.id)
      }
      if (type === 'logout') { setRetroProofOwner(null); await latest.signOut() }
      if (type === 'refresh') await latest.refreshData()
      if(type==='mobile-call'){
        const requestId=event.data.requestId,action=event.data.action,payload=event.data.payload||{},owner=latest.session?.user
        try{
          let result
          if(['support-submit','guest-support'].includes(action)&&(typeof payload.description!=='string'||payload.description.trim().length<10||payload.description.length>2000))throw Error('Describe the issue in 10 to 2,000 characters.')
          if(['paid-proof-coverage','paid-proof-inspect','paid-proof-scan','paid-proof-submit','paid-proof-open'].includes(action)){
            if(!companionEnabled||!latest.isLive||latest.isViewingAs||owner?.role!=='user')throw Error('Sign in as a borrower to submit a paid proof.')
            const {file,itemIds,key,timestamp,source,reason,receipt,expected}=payload
            if(action==='paid-proof-scan'){
              if(!(file instanceof File))throw Error('Choose a proof file.')
              await validateMobileFile(file,'payment-submit')
              try{result=await readReceiptDetails(file,AbortSignal.timeout(40000))}
              catch{result={classification:'inconclusive',timestamp:'',amount:'',reference:''}}
            }else if(action==='paid-proof-open'){
              result=await retroProofAction('retro-proof',{action:'open',borrowerId:owner.id,itemIds,id:payload.id,original:payload.original===true})
            }else if(action==='paid-proof-coverage'){
              result=await retroProofAction('retro-proof',{action:'coverage',borrowerId:owner.id})
            }else if(action==='paid-proof-inspect'){
              result=await retroProofAction('retro-proof',{action:'inspect',borrowerId:owner.id,itemIds})
            }else{
              if(!(file instanceof File)||typeof key!=='string'||!/^[-a-f0-9]{36}$/i.test(key))throw Error('Choose a proof file.')
              const path=await uploadRetroProof(owner.id,key,file)
              result=await retroProofAction('retro-proof',{action:'save',borrowerId:owner.id,itemIds,key,path,name:file.name,timestamp,source,reason,receipt,expected,newProofOnly:payload.newProofOnly===true})
              latest.refreshData({preservePageState:true}).catch(()=>{})
            }
          }else if(action==='notification-presentation'){
            const headers={'Content-Type':'application/json'}
            if(owner){const {data}=await supabase.auth.getSession();if(data.session?.access_token)headers.Authorization='Bearer '+data.session.access_token}
            const response=await fetch(serviceEndpoint('notification-rules/presentation'),{method:'POST',headers,body:'{}',signal:AbortSignal.timeout(12000)})
            const answer=await response.json();if(!response.ok)throw Error(answer.error||'Unable to load notification presentation.');result=answer
          }else if(action==='login-status'){
            const response=await fetch(serviceEndpoint('login-status'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:payload.email,reference:payload.reference}),signal:AbortSignal.timeout(10000)})
            const answer=await response.json();if(!response.ok)throw Error(answer.error||'Unable to check sign-in access.');result=answer
          }else if(action==='token-login'){
            const response=await fetch(serviceEndpoint('redeem'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:payload.code}),signal:AbortSignal.timeout(20000)})
            const answer=await response.json();if(!response.ok)throw Object.assign(Error(answer.error||'Unable to use this code.'),{login:answer.login})
            const verified=await latest.signInWithLoginCode(answer.tokenHash);if(verified.error)throw Error(verified.error)
            result={signedIn:true}
          }else if(action==='faq-ask'){
            const headers={'Content-Type':'application/json'}
            if(owner){const {data}=await supabase.auth.getSession();if(data.session?.access_token)headers.Authorization='Bearer '+data.session.access_token}
            const response=await fetch(serviceEndpoint('pawcheebels/ask'),{method:'POST',headers,body:JSON.stringify({question:payload.question,useAI:payload.useAI===true,language:payload.language})})
            const answer=await response.json();if(!response.ok)throw Error(answer.error||'Unable to answer. Please retry.');result=answer
          }else if(['support-track-capabilities','support-track-request','support-track-verify','support-track-read','support-track-end'].includes(action)){
            const route=action.slice('support-track-'.length)
            const response=await fetch(serviceEndpoint('support-tracking/'+route),{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(25000)})
            const answer=await response.json();if(!response.ok)throw Error(answer.error||'Unable to check this support ticket.');result=answer
          }else if(action==='guest-support'){
            if(owner)throw Error('Use the signed-in Support form.')
            const response=await fetch(serviceEndpoint('guest-support'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(await guestSupportPayload(payload)),signal:AbortSignal.timeout(30000)})
            const answer=await response.json();if(!response.ok)throw Error(answer.error||'Unable to submit Support request.');result=answer
          }else{
            if(!owner||owner.status==='disabled')throw Error('An active sign-in is required.')
            if(action==='password'){
              if(String(payload.next||'').length<8||payload.next!==payload.confirm)throw Error('Enter matching passwords with at least 8 characters.')
              const response=await fetch(import.meta.env.VITE_SUPABASE_URL+'/auth/v1/token?grant_type=password',{method:'POST',headers:{'apikey':import.meta.env.VITE_SUPABASE_PUBLIC_KEY,'Content-Type':'application/json'},body:JSON.stringify({email:owner.email,password:payload.current})})
              const verified=await response.json();if(!response.ok||verified.user?.id!==owner.id)throw Error('The current password is incorrect.')
              await fetch(import.meta.env.VITE_SUPABASE_URL+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:import.meta.env.VITE_SUPABASE_PUBLIC_KEY,Authorization:'Bearer '+verified.access_token}})
              const updated=await supabase.auth.updateUser({password:payload.next});if(updated.error)throw Error(updated.error.message)
              result={saved:true}
            }else if(action==='attachment-url'){
              const row=current.current.messages.messagesFor(owner.id).find(m=>m.id===payload.id)
              if(!row?.attachmentPath)throw Error('Attachment not found.')
              const signed=await supabase.storage.from('mobile-attachments').createSignedUrl(row.attachmentPath,900);if(signed.error)throw Error(signed.error.message)
              result={url:signed.data.signedUrl}
            }else if(action==='balance-artwork'){
              result=await readBalanceArtwork({scope:payload.scope,frames:payload.frames===true})
            }else if(action==='proof-download'||action==='proof-receipt-time'){
              const proof=latest.payments.find(p=>p.id===payload.id&&p.userId===owner.id)
              if(!proof)throw Error('Proof not found.')
              if(action==='proof-download')result={url:await latest.getProofUrl(proof),name:proof.fileName}
              else{
                if(proof.status!=='approved'||proof.retractedAt)throw Error('Approved proof not found.')
                const signal=AbortSignal.timeout(40000)
                if(!proof.filePath)result={timestamp:'',time:''}
                else{
                  const {data:blob,error}=await supabase.storage.from('payment-proofs').download(proof.filePath,{}, {signal})
                  if(error)throw Error('Proof file unavailable.')
                  if(!blob?.size||blob.size>10485760)result={timestamp:'',time:''}
                  else{
                    const extension=proof.filePath.split('.').pop()?.toLowerCase()
                    const mime={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'}[extension]||blob.type
                    const upload=new File([blob],proof.fileName||'receipt',{type:mime})
                    const {timestamp,time}=await readReceiptDetails(upload,signal,{knownDate:proof.paidDate,timestampOnly:true})
                    result={timestamp,time}
                  }
                }
              }
            }else if(action==='issued-invoice'){
              const invoice=current.current.invoices.invoices.find(i=>i.id===payload.id&&i.userId===owner.id)
              if(!invoice)throw Error('Invoice not found.')
              const {buildInvoiceDoc}=await import('../lib/invoicePdf');result={url:buildInvoiceDoc(invoice).output('bloburl'),id:invoice.invoiceNumber}
            }else{
              const allowed=['profile','preferences','avatar-upload','payment-submit','payment-retract','support-submit','notification-reply','notification-react','message-send','message-react','message-read','message-hide','message-restore','loan-submit','loan-cancel','loan-bank','disbursement-accept','statement-create','statement-delete']
              if(!allowed.includes(action))throw Error('Unsupported action.')
              result=await executeMobileCall(action,payload,owner)
              // Refresh only the records this action changed. Chat and profile
              // updates must not reload the full ledger or clear retained forms.
              if(['support-submit','notification-react','statement-create','statement-delete'].includes(action))await refreshExtras()
              else if(['profile','preferences','avatar-upload'].includes(action))await Promise.all([latest.refreshOwnProfile(),refreshExtras()])
              else if(['message-send','message-react','message-read','notification-reply'].includes(action))await current.current.messages.refreshMessages()
              else if(['message-hide','message-restore'].includes(action))await Promise.all([current.current.messages.refreshMessages(),refreshExtras()])
              else if(['loan-submit','loan-cancel','loan-bank'].includes(action))await current.current.requests.refreshRequests()
              else if(action==='disbursement-accept')await current.current.disbursements.refreshDisbursements()
              else if(['payment-submit','payment-retract'].includes(action))await latest.refreshData({preservePageState:true})
            }
          }
          if(action!=='token-login'&&current.current.app.session?.user.id!==owner?.id)throw Error('The account changed before this request completed.')
          post({type:'mobile-result',requestId,ok:true,result})
        }catch(error){post({type:'mobile-result',requestId,ok:false,error:mobileActionError(action,error),login:error.login})}
        return
      }
      if (type === 'avatar') {
        if (!latest.session?.user || latest.session.user.status === 'disabled') return
        const allowed=['rosie-cat','sunny-fox','bamboo-panda','astro-bot','cloud-bunny','ocean-owl','honey-bear','little-penguin']
        if (id!==null && !allowed.includes(id)) return
        const row={user_id:latest.session.user.id,avatar_id:id,use_profile_photo:event.data.usePhoto===true,updated_at:new Date().toISOString()}
        const {error}=await supabase.from('borrower_preferences').upsert(row,{onConflict:'user_id'})
        if (error) post({type:'error',message:'Avatar could not be saved. Please retry.'})
        else {setPreference(old=>({...old,...row}));await refreshExtras();post({type:'avatar-saved'})}
      }
      if (type === 'notification-read') {
        const inbox=current.current.notifications
        if (!inbox.notifications.some(n=>n.id===id)) return
        if (event.data.read) await inbox.markRead(id);else await inbox.markUnread(id)
      }
      if (type === 'proof') {
        const proof = latest.payments.find(p => p.id === id && p.userId === latest.session?.user.id)
        if (!proof) return
        try { post({type:'proof', id, url:await latest.getProofUrl(proof), mime:proof.fileType}) }
        catch { post({type:'error', message:'Unable to open this proof. Please retry.'}) }
      }
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [active,refreshExtras])
  useEffect(() => {
    if (!active || !ready || (app.session && releaseEnabled && !borrower.ready)) return
    const session=state=>{const key='session:'+state;if(lastDelivery.current===key)return;lastDelivery.current=key;post({type:'session',state})}
    const user = app.users.find(u=>u.id===app.session?.user.id)||app.session?.user
    if (!user) { session(app.authLoading?'loading':'signed-out');if(!app.authLoading&&app.syncError)post({type:'error',message:app.syncError});return }
    if (user.status === 'disabled') { session('blocked'); return }
    if (!app.dataReady || app.syncError) { session(app.syncError?'error':'loading'); return }
    const own = rows => rows.filter(row => row.userId === user.id)
    // Proof previews request a fresh signed URL on demand. Background URL
    // renewal does not change payment details and must not redraw the frame.
    const ownPayments=own(app.payments).map(payment=>{const row={...payment};delete row.fileUrl;return row})
    // Every payload is borrower-scoped even if a provider carries cached data.
    const extra=extras?.userId===user.id?extras:null
    const data={user, integrationError:extrasError, tickets:extra?.tickets||[],notificationReactions:extra?.notificationReactions||[],ticketEvents:extra?.ticketEvents||[],hiddenMessages:extra?.hiddenMessages||[],statements:extra?.statements||[],requestRates:requests.rates,canRequest:requests.canRequest,requestEvents:own(requests.requests).flatMap(r=>requests.eventsFor(r.id)),preference:preference?.user_id===user.id?preference:null, loans:own(app.loans), transactions:own(app.transactions), payments:ownPayments, paymentLogs:own(app.paymentLogs), overrides:app.paymentDueOverrides.filter(o=>o.borrowerId===user.id), messages:messages.messagesFor(user.id), notifications:notifications.notifications.map(n=>({...n,isRead:notifications.isRead(n.id)})), invoices:own(invoices.invoices), disbursements:own(disbursements.disbursements), requests:own(requests.requests).map(r=>({...r,schedule:buildRequestSchedule(r),monthly:monthlyInstallment(r.amount,r.monthlyRate,r.termMonths)}))}
    data.retroProofAvailable=companionEnabled&&app.isLive&&!app.isViewingAs&&user.role==='user'
    data.notificationCategories=notifications.categoriesAll
    const ownBrandTargets=new Set([...data.loans.map(l=>'loan:'+l.id),...data.transactions.map(t=>'transaction:'+t.id)])
    data.branding={ready:brands.ready,clientId:brands.clientId,rules:brands.rules,groupLogos:brands.groupLogos,...scopeRetailBranding(brands.assignments,brands.assets||[],ownBrandTargets)}
    data.paymentAdjustments=buildPaymentAdjustments({ownerId:user.id,postings:app.paymentPostings,transactions:[...app.transactions,...app.archivedTransactions],logs:app.paymentLogs,hiddenPostingIds:app.hiddenPaymentBreakdowns.map(row=>row.posting_id)})
    data.creditApplications=buildCreditActivity({ownerId:user.id,postings:app.paymentPostings,transactions:[...app.transactions,...app.archivedTransactions],logs:app.paymentLogs})
    const key=JSON.stringify(data)
    if(lastDelivery.current===key)return
    if(!lastDelivery.current||lastDelivery.current.startsWith('session:')){
      lastDelivery.current=key;post({type:'snapshot',data});return
    }
    // Group closely arriving provider updates and skip identical snapshots.
    const timer=setTimeout(()=>{lastDelivery.current=key;post({type:'snapshot',data})},80)
    return ()=>clearTimeout(timer)
  }, [active, ready, releaseEnabled, borrower.ready, frameGeneration, preference, extras,extrasError,app.isLive,app.isViewingAs,app.users,app.session, app.authLoading, app.dataReady, app.syncError, app.loans, app.transactions, app.archivedTransactions,app.paymentPostings,app.hiddenPaymentBreakdowns,app.payments, app.paymentLogs, app.paymentDueOverrides, messages, notifications, invoices.invoices, disbursements.disbursements, requests,brands])
  if (!active) return children
  return <div style={{position:'fixed',inset:0,zIndex:100,display:'flex',flexDirection:'column',background:'#101a31'}}>
    {app.isViewingAs && <section aria-label="Borrower preview controls" className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950" style={{paddingTop:'max(8px, env(safe-area-inset-top))'}}>
      <span className="min-w-0 break-words">Viewing as <strong>{app.session.user.name}</strong></span>
      <button type="button" className="min-h-10 shrink-0 rounded-lg bg-amber-900 px-3 py-2 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-900" onClick={()=>{app.stopViewAs();navigate('/admin/users')}}>Return to Admin view</button>
    </section>}
    {retroProofOwner&&retroProofOwner===app.session?.user.id&&!app.isViewingAs&&<RetroPaymentProof key={retroProofOwner} actor={app.session.user} borrowerId={retroProofOwner} initialIds={retroProofIds} transactions={app.transactions} onClose={()=>setRetroProofOwner(null)} onSaved={app.refreshData}/>}
    <iframe ref={frame} onLoad={()=>setReady(true)} title="LoanLedger PH · v4.12.26" allow="web-share" src="/borrower-v4.12.24.html" style={{flex:1,minHeight:0,width:'100%',border:0,background:'#101a31'}} />
  </div>
}
