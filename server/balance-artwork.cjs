const sharp=require('sharp');
const publicError=require('./public-service-error.cjs');
const MAX_GIF=13*1024*1024, CHUNK_BYTES=2097150, MAX_REQUEST=3145728;
const scopes=['current','next'],uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail=(message,status=400)=>Object.assign(Error(message),{status});

function gifDataBytes(value){
 const match=typeof value==='string'&&/^data:image\/gif;base64,([a-z0-9+/]+={0,2})$/i.exec(value);
 return match&&Buffer.from(match[1],'base64');
}

async function prepareGif(value){
 const input=Buffer.isBuffer(value)?value:gifDataBytes(value);
 if(!input?.length||input.length>MAX_GIF)throw fail('Choose an animated GIF up to 13 MB.');
 try{
  const image=sharp(input,{animated:true,limitInputPixels:16000000,failOn:'error'});
  const {format,width,pageHeight,height,pages}=await image.metadata(),frameHeight=pageHeight||height;
  if(format!=='gif'||!Number.isInteger(pages)||pages<2||pages>120||width>720||frameHeight>720||width*frameHeight*pages>16000000)throw Error();
  const first=sharp(input,{limitInputPixels:16000000}).resize(12,12,{fit:'fill'}).toColourspace('srgb').ensureAlpha();
  const pixels=await first.raw().toBuffer(),sums=[0,0,0];let weight=0;
  for(let i=0;i<pixels.length;i+=4){
   const opacity=pixels[i+3]/255,spread=Math.max(...pixels.subarray(i,i+3))-Math.min(...pixels.subarray(i,i+3)),w=opacity*(1+spread/100);
   for(let channel=0;channel<3;channel++)sums[channel]+=pixels[i+channel]*w;
   weight+=w;
  }
  const color=weight?'#'+sums.map(sum=>Math.round(sum/weight).toString(16).padStart(2,'0')).join(''):'#23649a';
  const bytes=await image.gif({effort:3}).toBuffer();
  // Never increase transfer size relative to the validated original.
  return {bytes:bytes.length<input.length?bytes:input,color};
 }catch{throw fail('Choose a valid animated GIF, up to 720 × 720 pixels and 120 frames. Try reducing its size or duration.');}
}

// Return a compact still-image strip for devices that freeze native GIF playback.
async function balanceArtworkFrames(gif){
 const image=sharp(gif,{animated:true,limitInputPixels:16000000});
 const {pages,delay}=await image.metadata();
 if(!Number.isInteger(pages)||pages<2||pages>120)return null;
 const {data,info}=await image.resize({width:128,height:128,fit:'inside',withoutEnlargement:true}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const frameHeight=info.height/pages;
 if(!Number.isInteger(frameHeight)||frameHeight<1||frameHeight>128||info.width>128)return null;
 const bytes=await sharp(data,{raw:{width:info.width,height:info.height,channels:info.channels}}).webp({quality:85}).toBuffer();
 return {data:'data:image/webp;base64,'+bytes.toString('base64'),width:info.width,height:frameHeight,delays:Array.from({length:pages},(_,index)=>Math.min(10000,Math.max(30,delay?.[index]||100)))};
}
function createBalanceArtwork({db,active}){
 async function admin(req){const user=await active(req,true);if(user.role!=='admin'||user.status!=='active')throw fail('An active admin is required.',403);return user;}
 async function read(req,body){
  const user=await active(req);
  if(user.role!=='user'||user.status!=='active')throw fail('An active borrower is required.',403);
  if(!scopes.includes(body.scope))throw fail('Choose a balance card.');
  const selection=`
   from mobile_private.balance_artwork_assignments s join mobile_private.balance_artwork_assets a on a.id=s.asset_id
   where s.scope=$1 and (s.borrower_id=$2 or s.borrower_id is null)
   order by (s.borrower_id is null) limit 1`;
  if(body.assetId!==undefined){
   if(typeof body.assetId!=='string'||!uuid.test(body.assetId)||!Number.isInteger(body.offset)||body.offset<0||body.offset>=MAX_GIF||body.offset%CHUNK_BYTES!==0)throw fail('Invalid GIF part.');
   const row=(await db.query(`select a.id,substring(a.gif from $3 for ${CHUNK_BYTES}) as part ${selection}`,[body.scope,user.id,body.offset+1])).rows[0];
   if(row?.id!==body.assetId||!row.part.length)throw fail('The balance artwork changed. Try again.',409);
   return {part:row.part.toString('base64')};
  }
  if(typeof body.knownAssetId==='string'&&uuid.test(body.knownAssetId)){
   const existing=(await db.query(`select a.id ${selection}`,[body.scope,user.id])).rows[0];
   if(existing?.id===body.knownAssetId)return {unchanged:true,assetId:existing.id};
  }
  const artwork=(await db.query(`select a.id,a.gif,a.color ${selection}`,[body.scope,user.id])).rows[0];
  if(artwork&&body.frames===true){
   try{const frames=await balanceArtworkFrames(artwork.gif);if(frames)return {assetId:artwork.id,artwork:{...frames,color:artwork.color}};}catch{/* Fall back to the uploaded GIF. */}
  }
  if(artwork?.gif.length>CHUNK_BYTES){
   return {assetId:artwork.id,artwork:{assetId:artwork.id,bytes:artwork.gif.length,color:artwork.color,firstPart:artwork.gif.subarray(0,CHUNK_BYTES).toString('base64')}};
  }
  return {assetId:artwork?.id||null,artwork:artwork?{data:'data:image/gif;base64,'+artwork.gif.toString('base64'),color:artwork.color}:null};
 }
 async function list(req){
  await admin(req);
  const {rows}=await db.query(`
   select s.scope,s.borrower_id as "borrowerId",a.filename,a.color
   from mobile_private.balance_artwork_assignments s join mobile_private.balance_artwork_assets a on a.id=s.asset_id
   order by s.scope,s.borrower_id nulls first`);
  return {assignments:rows};
 }
 async function upload(req,body){
  const user=await admin(req);
  const {uploadId,offset,part}=body;
  if(typeof uploadId!=='string'||!uuid.test(uploadId)||!Number.isInteger(offset)||offset<0||offset%CHUNK_BYTES!==0||typeof part!=='string'||!/^[a-z0-9+/]+={0,2}$/i.test(part))throw fail('Invalid GIF part.');
  const bytes=Buffer.from(part,'base64');
  if(!bytes.length||bytes.length>CHUNK_BYTES||offset+bytes.length>MAX_GIF)throw fail('Choose an animated GIF up to 13 MB.');
  if(offset===0){
   await db.query('delete from mobile_private.balance_artwork_uploads where expires_at<=now()');
   await db.query(`insert into mobile_private.balance_artwork_uploads(admin_id,upload_id,gif,expires_at)
    values($1,$2,$3,now()+interval '15 minutes')
    on conflict(admin_id) do update set upload_id=excluded.upload_id,gif=excluded.gif,expires_at=excluded.expires_at`,[user.id,uploadId,bytes]);
  }else{
   const {rowCount}=await db.query(`update mobile_private.balance_artwork_uploads
    set gif=gif||$4,expires_at=now()+interval '15 minutes'
    where admin_id=$1 and upload_id=$2 and octet_length(gif)=$3 and expires_at>now()`,[user.id,uploadId,offset,bytes]);
   if(!rowCount)throw fail('This GIF upload expired or was interrupted. Try saving it again.',409);
  }
  return {uploaded:true};
 }
 async function save(req,body){
  const user=await admin(req);
  const targets=Array.isArray(body.scopes)&&[...new Set(body.scopes)];
  const ids=Array.isArray(body.borrowerIds)&&[...new Set(body.borrowerIds)];
  if(!targets||!targets.length||targets.some(scope=>!scopes.includes(scope)))throw fail('Choose one or both balance cards.');
  if(!ids||ids.length>100||ids.some(id=>typeof id!=='string'||!uuid.test(id))||!['all','selected'].includes(body.audience)||(body.audience==='all'?ids.length:!ids.length))throw fail('Choose all borrowers or up to 100 specific borrowers.');
  const uploadId=body.uploadId;
  if(uploadId!==undefined&&(typeof uploadId!=='string'||!uuid.test(uploadId)||!Number.isInteger(body.bytes)||body.bytes<1||body.bytes>MAX_GIF))throw fail('Invalid GIF upload.');
  let asset=uploadId===undefined&&body.gif!==null?await prepareGif(body.gif):null;
  const filename=String(body.filename||'balance-card.gif').replace(/[\u0000-\u001f\u007f]/g,'').slice(0,120)||'balance-card.gif';
  const client=await db.connect();
  try{
   await client.query('begin');
   if(uploadId!==undefined){
    const staged=(await client.query(`delete from mobile_private.balance_artwork_uploads
     where admin_id=$1 and upload_id=$2 and octet_length(gif)=$3 and expires_at>now() returning gif`,[user.id,uploadId,body.bytes])).rows[0];
    if(!staged)throw fail('This GIF upload expired or was interrupted. Try saving it again.',409);
    asset=await prepareGif(staged.gif);
   }
   await client.query('select pg_advisory_xact_lock(724077)');
   if(ids.length&&asset){
    const result=await client.query("select id from public.profiles where id=any($1::uuid[]) and role='user' and status='active' for share",[ids]);
    if(result.rowCount!==ids.length)throw fail('One or more selected borrowers are unavailable.');
   }
   const audience=ids.length?ids:[null];
   if(asset){
    const {rows:[{id}]}=await client.query('insert into mobile_private.balance_artwork_assets(gif,color,filename) values($1,$2,$3) returning id',[asset.bytes,asset.color,filename]);
    await client.query(`insert into mobile_private.balance_artwork_assignments(scope,borrower_id,asset_id)
     select cards.scope,targets.borrower_id,$3 from unnest($1::text[]) as cards(scope) cross join unnest($2::uuid[]) as targets(borrower_id)
     on conflict(scope,borrower_id) do update set asset_id=excluded.asset_id`,[targets,audience,id]);
   }else{
    await client.query(`delete from mobile_private.balance_artwork_assignments
     where scope=any($1::text[]) and (borrower_id=any($2::uuid[]) or ($3 and borrower_id is null))`,[targets,ids,body.audience==='all']);
   }
   await client.query('delete from mobile_private.balance_artwork_assets a where not exists (select 1 from mobile_private.balance_artwork_assignments s where s.asset_id=a.id)');
   await client.query('commit');
   return {saved:true};
  }catch(error){await client.query('rollback');throw error;}
  finally{client.release();}
 }
 return {read,list,save,upload};
}

function balanceArtworkHandler({db,active,origin}){
 const service=createBalanceArtwork({db,active});
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','application/json');
  try{
   if(req.headers.origin&&req.headers.origin!==origin)throw fail('This request is not allowed.',403);
   const action=req.url.slice('/balance-artwork/'.length);
   if(req.method!=='POST'||!['read','list','save','upload'].includes(action))throw fail('Unsupported request.',404);
   const chunks=[];let size=0;
   for await(const chunk of req){size+=chunk.length;if(size>(['save','upload'].includes(action)?MAX_REQUEST:65536))throw fail('The artwork upload is too large.',413);chunks.push(chunk);}
   const result=await service[action](req,JSON.parse(Buffer.concat(chunks).toString()||'{}'));
   res.end(JSON.stringify(result));
  }catch(error){const result=publicError(error);res.writeHead(result.status);res.end(JSON.stringify(result.body));}
 };
}
module.exports={balanceArtworkHandler,createBalanceArtwork,prepareGif};
