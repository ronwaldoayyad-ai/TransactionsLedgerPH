import {supabase} from '../supabaseClient'
import {serviceEndpoint} from './serviceEndpoint'

export const maxBalanceGifBytes=1572864

export async function balanceArtworkRequest(action,payload={},signal){
 const {data,error}=await supabase.auth.getSession()
 if(error||!data.session)throw Error('Sign in again to manage balance card artwork.')
 const response=await fetch(serviceEndpoint('balance-artwork/'+action),{
  method:'POST',
  headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},
  body:JSON.stringify(payload),
  signal:signal||AbortSignal.timeout(20000)
 })
 const result=await response.json()
 if(!response.ok)throw Error(result.error||'Unable to load balance card artwork.')
 return result
}
