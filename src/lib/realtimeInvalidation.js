// Event-driven, borrower-scoped invalidation. No recurring polling or app reload.
export function subscribeToInvalidations({client,name,table,ownerId,ownerColumn='borrower_id',isAdmin,onChange,onError=()=>{},delay=80,visibility=globalThis.document}) {
 let stopped=false,timer=null,running=false,dirty=false
 async function flush(){
  timer=null
  if(stopped||running||visibility?.hidden)return
  running=true;dirty=false
  try{await onChange()}catch(error){if(!stopped)onError(error)}
  finally{running=false;if(dirty&&!stopped)schedule()}
 }
 function schedule(){if(stopped)return;dirty=true;if(!running&&!timer&&!visibility?.hidden)timer=setTimeout(flush,delay)}
 const resume=()=>{if(!visibility?.hidden&&dirty)schedule()}
 visibility?.addEventListener('visibilitychange',resume)
 const filter={event:'*',schema:'public',table,...(!isAdmin?{filter:ownerColumn+'=eq.'+ownerId}:{})}
 const channel=client.channel(name).on('postgres_changes',filter,schedule).subscribe(status=>{
  if(status==='SUBSCRIBED')schedule() // Reconcile the initial join and reconnect gaps.
  else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')onError(Error('Live updates are reconnecting.'))
 })
 return ()=>{stopped=true;if(timer)clearTimeout(timer);visibility?.removeEventListener('visibilitychange',resume);client.removeChannel(channel)}
}
