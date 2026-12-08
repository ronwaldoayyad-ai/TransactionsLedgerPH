import {supabase} from '../supabaseClient'
import {serviceEndpoint} from './serviceEndpoint'

export const maxBalanceGifBytes=13*1024*1024
const inlineGifBytes=1572864
const chunkBytes=2097150
const gifPrefix='data:image/gif;base64,'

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

export async function saveBalanceArtwork(payload,fileData){
 if(fileData===null||fileData.length<=gifPrefix.length+inlineGifBytes/3*4){
  return balanceArtworkRequest('save',{...payload,gif:fileData})
 }
 const uploadId=crypto.randomUUID()
 const encoded=fileData.slice(gifPrefix.length)
 const chunkLength=chunkBytes/3*4
 for(let start=0;start<encoded.length;start+=chunkLength){
  await balanceArtworkRequest('upload',{uploadId,offset:start/4*3,part:encoded.slice(start,start+chunkLength)})
 }
 const padding=encoded.endsWith('==')?2:encoded.endsWith('=')?1:0
 return balanceArtworkRequest('save',{...payload,uploadId,bytes:encoded.length/4*3-padding})
}

export async function readBalanceArtwork(payload){
 const result=await balanceArtworkRequest('read',payload)
 const artwork=result.artwork
 if(!artwork?.assetId)return result
 const {assetId,bytes,color,firstPart}=artwork
 const remaining=[]
 for(let offset=chunkBytes;offset<bytes;offset+=chunkBytes){
  remaining.push(balanceArtworkRequest('read',{scope:payload.scope,assetId,offset}))
 }
 const parts=await Promise.all(remaining)
 return {artwork:{data:gifPrefix+firstPart+parts.map(part=>part.part).join(''),color}}
}
