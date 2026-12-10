import {supabase} from '../supabaseClient'
import {serviceEndpoint} from './serviceEndpoint'
import {validateMobileFile} from './mobileLocalFlow'

const extensions={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'}
const bucket='retroactive-payment-proofs'

export async function retroProofAction(action,payload,signal){
 const {data}=await supabase.auth.getSession()
 if(!data.session)throw Error('Sign in again.')
 const response=await fetch(serviceEndpoint(action),{
  method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},
  body:JSON.stringify(payload),signal,
 })
 const result=await response.json()
 if(!response.ok)throw Error(result.error||'The proof request failed. Please retry.')
 return result
}

export async function uploadRetroProof(actorId,key,file){
 await validateMobileFile(file,'payment-submit')
 const path=actorId+'/'+key+'.'+extensions[file.type]
 const {error}=await supabase.storage.from(bucket).upload(path,file,{contentType:file.type,upsert:false})
 if(error && String(error.statusCode)!=='409')throw Error(error.message)
 await retroProofAction('validate-upload',{bucket,path})
 return path
}
