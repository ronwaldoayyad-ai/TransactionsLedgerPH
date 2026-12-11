const {createHash}=require('node:crypto');
const supabaseHeaders=require('./supabase-headers.cjs');
const {objectPath}=require('./upload-security.cjs');

const bucket='retroactive-payment-proofs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const reject=(message,status=400)=>Object.assign(Error(message),{status});
const mirrorsSql=`
 select t.id,t.description,t.amount::text as amount,t.due_date::text as due_date,t.date_paid::text as paid_date,
 (select f.id from mobile_private.retro_proof_items i
 join mobile_private.retro_proofs f on f.id=i.proof_id
 where i.transaction_id=t.id and f.borrower_id=t.user_id order by f.revision desc limit 1) as current_proof
 from public.transactions t
 where t.user_id=$1 and t.id=any($2::text[]) and t.status='paid' and t.archived_at is null
 and (t.type='Installment' or case
   when t.transaction_group is not null then t.transaction_group<>'adjustments'
   when t.fee_kind is not null or trim(t.description) ~* '^(?:\\d+(?:\\.\\d+)?\\s*%\\s*)?finance\\s+charge\\y|^late\\s+(?:payment\\s+)?fee\\y' then true
   else t.amount>=0 and trim(t.description) !~* '^(?:partial\\s+payment|overpayment|account\\s+credit|credit\\s+applied)\\y'
 end)
 order by t.id`;
const originalsSql=`
 select distinct p.id,p.file_name as name
 from public.payment_allocations a join public.payment_postings b on b.id=a.posting_id
 join public.payments p on p.id=b.payment_id and p.user_id=b.user_id
 where a.transaction_id=any($2::text[]) and a.user_id=$1 and b.user_id=$1
 and p.file_path is not null and b.reversal_of is null and p.status='approved'`;

const coveredSql=`
 select i.transaction_id from mobile_private.retro_proof_items i
 join mobile_private.retro_proofs f on f.id=i.proof_id
 join public.transactions t on t.id=i.transaction_id and t.user_id=f.borrower_id
 where f.borrower_id=$1 and t.status='paid' and t.archived_at is null
 union
 select a.transaction_id from public.payment_allocations a
 join public.payment_postings b on b.id=a.posting_id and b.user_id=a.user_id
 join public.payments p on p.id=b.payment_id and p.user_id=b.user_id
 join public.transactions t on t.id=a.transaction_id and t.user_id=a.user_id
 where a.user_id=$1 and p.file_path is not null and b.reversal_of is null
 and p.status='approved' and t.status='paid' and t.archived_at is null`;

module.exports=function retroProofService({db,active,api,jwt}){
 async function matchPaidRows(client,owner,ids){
  const {rows}=await client.query(mirrorsSql,[owner,ids]);
  if(rows.length!==ids.length)throw reject('Select paid transactions for one borrower. Refresh and try again.',409);
  return rows;
 }
 async function inspect(client,owner,ids){
  const rows=await matchPaidRows(client,owner,ids);
  const {rows:history}=await client.query(`
   select f.id,f.name,f.actor_id,f.actor_role,f.created_at,f.receipt_timestamp::text,f.date_source,f.reason,f.receipt_details,
    jsonb_agg(jsonb_build_object('id',i.transaction_id,'previousDate',i.previous_date,'paidDate',i.paid_date) order by i.transaction_id) as items
   from mobile_private.retro_proofs f join mobile_private.retro_proof_items i on i.proof_id=f.id
   where f.borrower_id=$1 and i.transaction_id=any($2::text[])
   group by f.id order by f.revision desc`,[owner,ids]);
  const {rows:originals}=await client.query(originalsSql,[owner,ids]);
  return {rows,history,originals};
 }
 async function sign(owner,id,original,ids){
  if(!uuid.test(id||''))throw reject('Choose an available proof.');
  const {rows}=original
   ?await db.query(`select p.file_path as path from public.payments p where p.id=$3 and p.user_id=$1 and p.id in (select id from (${originalsSql}) proofs)`,[owner,ids,id])
   :await db.query('select path from mobile_private.retro_proofs where borrower_id=$1 and id=$2',[owner,id]);
  if(!rows[0]?.path)throw reject('The proof is unavailable.',404);
  const storageBucket=original?'payment-proofs':bucket;
  const path=rows[0].path.split('/').map(encodeURIComponent).join('/');
  const response=await fetch(api+'/storage/v1/object/sign/'+storageBucket+'/'+path,{
   method:'POST',headers:{...supabaseHeaders(jwt('anon'),jwt('service_role')),'Content-Type':'application/json'},
   body:JSON.stringify({expiresIn:60}),redirect:'error',signal:AbortSignal.timeout(10000)
  });
  if(!response.ok)throw reject('The proof is unavailable.',404);
  const {signedURL}=await response.json();
  if(typeof signedURL!=='string'||!signedURL.startsWith('/object/sign/'))throw reject('The proof is unavailable.',404);
  return {url:api+'/storage/v1'+signedURL};
 }
 async function save(actor,owner,ids,body){
  const {key,path,timestamp,source,expected}=body;
  const reason=typeof body.reason==='string'?body.reason.trim():'';
  const name=typeof body.name==='string'?body.name.trim():'';
  if(!uuid.test(key||'')||!name||name.length>255||reason.length>2000||!['extracted','manual'].includes(source)||
   typeof timestamp!=='string'||!/^(?!0000)\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?$/.test(timestamp)||
   !Array.isArray(expected)||expected.length!==ids.length)throw reject('Complete the receipt timestamp and review the selected items.');
  const instant=new Date(timestamp+'Z');
  if(!Number.isFinite(+instant)||!instant.toISOString().startsWith(timestamp))throw reject('Enter a valid timestamp from the receipt.');
  objectPath(actor.id,path);
  if(!['jpg','png','webp','pdf'].some(ext=>path===actor.id+'/'+key+'.'+ext))throw reject('Choose a verified proof for this upload.');
  let receipt=null;
  if(body.receipt!==undefined){
   const {amount,reference}=body.receipt||{};
   if(typeof amount!=='string'||!/^\d{1,10}(?:\.\d{1,2})?$/.test(amount)||Number(amount)<=0||
    typeof reference!=='string'||!reference.trim()||reference.trim().length>80)
    throw reject('Enter a valid receipt amount and reference number.');
   receipt={amount:Number(amount).toFixed(2),reference:reference.trim()};
  }
  const digest=createHash('sha256').update(JSON.stringify({owner,ids,path,timestamp,source,expected,reason,name,...(receipt&&{receipt})})).digest('hex');
  const client=await db.connect();
  try{
   await client.query('begin');
   await client.query('select pg_advisory_xact_lock(hashtextextended($1,53))',[owner]);
   const prior=(await client.query('select id,request_hash,receipt_details from mobile_private.retro_proofs where actor_id=$1 and id=$2',[actor.id,key])).rows[0];
   if(prior){
    if(prior.request_hash!==digest)throw reject('Upload details changed. Reopen the form and try again.',409);
    await client.query('commit');
    return {id:prior.id,paidDate:timestamp.slice(0,10),receipt:prior.receipt_details};
   }
   const borrowerExists=(await client.query("select 1 from public.profiles where id=$1 and role='user'",[owner])).rowCount;
   if(!borrowerExists)throw reject('Choose a borrower.');
   await client.query('select id from public.transactions where user_id=$1 and id=any($2::text[]) order by id for update',[owner,ids]);
   const rows=await matchPaidRows(client,owner,ids);
   const {rows:originals}=await client.query(originalsSql,[owner,ids]);
   if(rows.some((row,i)=>expected[i]?.id!==row.id||expected[i].paid_date!==row.paid_date||expected[i].current_proof!==row.current_proof))
    throw reject('A payment date or proof changed. Reopen the form and review the latest records.',409);
   if((actor.role!=='admin'||body.newProofOnly===true)&&(rows.some(row=>row.current_proof)||originals.length))
    throw reject('A selected transaction already has a proof. Refresh the list and try again.',409);
   const date=timestamp.slice(0,10);
   if((await client.query("select $1::date>(now() at time zone 'Asia/Manila')::date as future",[date])).rows[0].future)
    throw reject('Date Paid cannot be in the future.');
   if((rows.some(row=>row.current_proof||(row.paid_date&&row.paid_date!==date))||originals.length)&&reason.length<1)
    throw reject('Enter a reason for replacing proof or changing an existing paid date.');
   const verified=(await client.query(`
    select v.sha256 from mobile_private.verified_uploads v join storage.objects o on o.id=v.object_id
    where v.owner_id=$1 and v.bucket=$2 and v.path=$3 and o.name=v.path and o.bucket_id=v.bucket
    and o.updated_at=v.updated_at and v.mime=o.metadata->>'mimetype' and v.size=(o.metadata->>'size')::bigint
    and v.size between 1 and 5242880`,[actor.id,bucket,path])).rows[0];
   if(!verified)throw reject('Upload and validate a supported proof within 5 MB.');
   const details={...receipt,timestamp,items:rows.map(row=>({description:row.description,amount:row.amount,dueDate:row.due_date,previousDate:row.paid_date}))};
   await client.query(`
    insert into mobile_private.retro_proofs
    (id,borrower_id,actor_id,actor_role,name,path,sha256,receipt_timestamp,date_source,reason,request_hash,receipt_details)
    values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,[key,owner,actor.id,actor.role,name,path,verified.sha256,timestamp,source,reason,digest,details]);
   await client.query(`
    insert into mobile_private.retro_proof_items(proof_id,transaction_id,previous_date,paid_date)
    select $1,id,date_paid,$4::date from public.transactions where user_id=$2 and id=any($3::text[])`,[key,owner,ids,date]);
   await client.query(`
    update public.transactions set date_paid=$3::date
    where user_id=$1 and id=any($2::text[]) and date_paid is distinct from $3::date`,[owner,ids,date]);
   await client.query('commit');
   return {id:key,paidDate:date,receipt:details};
  }catch(error){await client.query('rollback');throw error;}
  finally{client.release();}
 }
 async function recordReceiptScans(actor,results){
  if(actor.role!=='admin')throw reject('Only an admin can record receipt scans.',403);
  const validStamp=value=>typeof value==='string'&&/^(?!0000)\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?$/.test(value)&&
   Number.isFinite(Date.parse(value+'Z'))&&new Date(value+'Z').toISOString().startsWith(value);
  if(!Array.isArray(results)||!results.length||results.length>10||results.some(row=>!row||!uuid.test(row.id||'')||
   typeof row.path!=='string'||!row.path||row.path.length>400||row.stamp!==null&&!validStamp(row.stamp)||
   row.clock!==null&&!/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(row.clock)||row.stamp&&row.clock))
   throw reject('The receipt scan results are invalid.');
  const {rows}=await db.query(`
   update public.payments p
   set receipt_transaction_at=r.stamp, receipt_transaction_time=r.clock, receipt_scanned_at=now()
   from jsonb_to_recordset($1::jsonb) as r(id uuid,path text,stamp timestamp,clock time)
   where p.id=r.id and p.file_path=r.path and p.receipt_transaction_at is null and p.receipt_transaction_time is null
     and (p.receipt_scanned_at is null or r.stamp is not null or r.clock is not null)
   returning p.id`,[JSON.stringify(results)]);
  return {updatedIds:rows.map(row=>row.id)};
 }
 return async(req,body)=>{
  const actor=await active(req),{borrowerId,action,itemIds}=body||{};
  if(action==='record-receipt-scans')return recordReceiptScans(actor,body.results);
  const owner=actor.role==='admin'?borrowerId:actor.id;
  if(!uuid.test(owner||'')||(actor.role!=='admin'&&borrowerId!==owner))throw reject('Choose a borrower you can access.',403);
  if(action==='coverage'){
   const {rows}=await db.query(coveredSql,[owner]);
   return {coveredIds:rows.map(row=>row.transaction_id)};
  }
  if(!Array.isArray(itemIds)||!itemIds.length||itemIds.length>100||itemIds.some(id=>typeof id!=='string'||!id||id.length>160)||new Set(itemIds).size!==itemIds.length)
   throw reject('Choose between 1 and 100 paid transactions for one borrower.');
  const ids=[...itemIds].sort();
  if(action==='inspect')return inspect(db,owner,ids);
  if(action==='open'){
   if(body.original===true)await matchPaidRows(db,owner,ids);
   return sign(owner,body.id,body.original===true,ids);
  }
  if(action==='save')return save(actor,owner,ids,body);
  throw reject('Choose an available proof action.');
 };
};
