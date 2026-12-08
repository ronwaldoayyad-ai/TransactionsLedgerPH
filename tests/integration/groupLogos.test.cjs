const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),{Client,Pool}=require('pg');
const {assertSingleTransaction}=require('../../release/option3/sql-transaction-boundaries.cjs'),{createGroupLogos}=require('../../server/group-logos.cjs');
const port=Number(process.env.PAYMENT_TEST_PORT||54322);if(![54322,25432].includes(port))throw Error('Local isolated rehearsal only');
const config={host:'127.0.0.1',port,user:'postgres',password:'postgres',connectionTimeoutMillis:5000,statement_timeout:30000},name='qa_group_logos_'+crypto.randomBytes(6).toString('hex'),control=new Client(config);let db,created=false,seeded=false;
const filename='20261026133642_transaction_group_logos.sql',migration=fs.readFileSync('supabase/migrations/'+filename,'utf8'),boundaries=assertSingleTransaction(migration),body=migration.slice(boundaries[0].end,boundaries.at(-1).start),people=['admin','user','user'].map(role=>({id:crypto.randomUUID(),sid:crypto.randomUUID(),role}));
const svg='<svg viewBox="0 0 24 24"><path d="M2 2 L22 2 L22 22 Z" fill="#10b981"/></svg>';
before(async()=>{await control.connect();await control.query('create database '+name);created=true;db=new Pool({...config,database:name,max:6});const clean=s=>s.replace(/^\\.*$/gm,'');await db.query(clean(fs.readFileSync('tests/fixtures/sql/platform-pre.sql','utf8')));await db.query('alter table auth.users add primary key(id);alter table auth.sessions add primary key(id);alter table storage.objects add primary key(id);alter table storage.buckets add primary key(id)');await db.query(clean(fs.readFileSync('tests/fixtures/sql/classic-public-schema.sql','utf8')));await db.query('create publication supabase_realtime');const candidate=fs.readFileSync('release/option3/forward-candidate.sql','utf8'),marker=candidate.indexOf('-- '+filename);assert.ok(marker>0);await db.query(candidate.slice(0,marker)+'\ncommit;')});
after(async()=>{await db?.end();if(created)await control.query('drop database '+name);await control.end()});
async function fixture(){if(!seeded){for(const p of people){await db.query('insert into auth.users(id,email) values($1,$2)',[p.id,p.id+'@test.invalid']);await db.query("insert into public.profiles(id,email,name,role,status) values($1,$2,$3,$4,'active')",[p.id,p.id+'@test.invalid','Group logo QA '+p.role,p.role]);await db.query('insert into auth.sessions(id,user_id) values($1,$2)',[p.sid,p.id])}await db.query("insert into public.loans(id,user_id,label,principal,duration_months,txn_date,first_payment_date,loan_category) values('group-cash',$1,'PAYPAL SEND',1000,2,'2026-10-01','2026-11-01','cash_loan'),('group-retail',$2,'Retail purchase',2000,2,'2026-10-01','2026-11-01','retail_installment')",[people[1].id,people[2].id]);await db.query("insert into public.transactions(id,loan_id,user_id,n,description,amount,type,due_date,txn_date,status) values('group-cash-row','group-cash',$1,1,'PAYPAL SEND',500,'Installment','2026-11-01','2026-10-01','unpaid'),('group-fee-row',null,$1,1,'Late Payment Fee',1500,'Straight','2026-11-01','2026-10-01','unpaid'),('group-adjustment-row',null,$1,1,'Partial Payment',-100,'Straight','2026-11-01','2026-10-01','unpaid'),('group-retail-row','group-retail',$2,1,'Retail purchase',1000,'Installment','2026-11-01','2026-10-01','unpaid')",[people[1].id,people[2].id]);seeded=true}
 const active=async req=>{const row=(await db.query('select id,role,status from public.profiles where id=$1',[req.person.id])).rows[0];if(!(await db.query('select 1 from auth.sessions where id=$1 and user_id=$2',[req.person.sid,req.person.id])).rowCount)throw Object.assign(Error('Sign in again.'),{status:401});return row};return {service:createGroupLogos({db,active}),active,req:{person:people[0]}}}
async function finance(){return (await db.query("select jsonb_build_object('loans',(select jsonb_agg(to_jsonb(l) order by id) from public.loans l),'transactions',(select jsonb_agg(to_jsonb(t) order by id) from public.transactions t),'credit',(select jsonb_agg(jsonb_build_array(id,credit_balance) order by id) from public.profiles),'postings',(select count(*) from public.payment_postings)) value")).rows[0].value}
async function payload(group='cash_loan'){return {group,svg,filename:'fixture.svg',expectedVersion:(await db.query('select version from public.transaction_group_logos where group_key=$1',[group])).rows[0].version,key:crypto.randomUUID(),reviewed:true}}
test('group-logo metadata migration rolls back early, middle and late failures, then retries safely',async()=>{
 const absent=async()=>assert.equal((await db.query("select to_regclass('public.transaction_group_logos') table_name")).rows[0].table_name,null);await absent();const middle=body.indexOf('create policy');assert.ok(middle>0);
 for(const offset of [0,middle,body.length]){const c=await db.connect();try{await c.query('begin');await assert.rejects(c.query(body.slice(0,offset)+'\nselect 1/0;\n'+body.slice(offset)),e=>e.code==='22012');await c.query('rollback')}finally{c.release()}await absent();assert.equal((await db.query("select count(*)::int n from pg_publication_tables where pubname='supabase_realtime' and tablename='transaction_group_logos'")).rows[0].n,0)}
 await db.query(migration);assert.equal((await db.query('select count(*)::int n from public.transaction_group_logos')).rows[0].n,3)
});
test('shared artwork saves once, retries idempotently and never edits financial records',async()=>{
 const f=await fixture(),before=await finance(),p=await payload(),saved=await f.service.save(f.req,p);assert.equal(saved.group_key,'cash_loan');assert.match(saved.svg,/xmlns=/);const audit=(await db.query('select count(*)::int n from public.audit_log')).rows[0].n;assert.deepEqual(JSON.parse(JSON.stringify(await f.service.save(f.req,p))),JSON.parse(JSON.stringify(saved)));assert.equal((await db.query('select count(*)::int n from public.audit_log')).rows[0].n,audit);await assert.rejects(f.service.save(f.req,{...p,filename:'changed.svg'}),e=>e.status===409);assert.deepEqual(await finance(),before)
});
test('stale and concurrent reviews cannot overwrite a newer shared logo',async()=>{
 const f=await fixture(),p=await payload('fees'),r=await Promise.allSettled([f.service.save(f.req,p),f.service.save(f.req,{...p,key:crypto.randomUUID(),svg:svg.replace('#10b981','#38bdf8')})]);assert.equal(r.filter(x=>x.status==='fulfilled').length,1);assert.equal(r.filter(x=>x.status==='rejected'&&x.reason.status===409).length,1);await assert.rejects(f.service.save(f.req,{...p,key:crypto.randomUUID()}),e=>e.status===409)
});
test('failure after metadata update rolls back SVG, audit and retry key, and a safe retry succeeds',async()=>{
 const f=await fixture(),before=(await db.query("select * from public.transaction_group_logos where group_key='adjustments'")).rows[0],funds=await finance(),p=await payload('adjustments');const failingDb={connect:async()=>{const c=await db.connect();return {query:(sql,args)=>sql.startsWith('insert into mobile_private.operation_keys')?Promise.reject(Error('Fixture failure before commit')):c.query(sql,args),release:()=>c.release()}}};const failing=createGroupLogos({db:failingDb,active:f.active});await assert.rejects(failing.save(f.req,p),/Fixture failure/);assert.deepEqual((await db.query("select * from public.transaction_group_logos where group_key='adjustments'")).rows[0],before);assert.equal((await db.query('select count(*)::int n from mobile_private.operation_keys where key=$1',[p.key])).rows[0].n,0);assert.ok((await f.service.save(f.req,p)).svg);assert.deepEqual(await finance(),funds)
});
test('borrowers read global logos but neither borrowers nor admins can bypass validation through the Data API',async()=>{
 const f=await fixture();for(const p of people){const c=await db.connect();try{await c.query('begin');await c.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:p.id,role:'authenticated',session_id:p.sid})]);await c.query('set local role authenticated');assert.equal((await c.query('select group_key from public.transaction_group_logos')).rowCount,3);await c.query('savepoint denied');await assert.rejects(c.query("update public.transaction_group_logos set svg='<svg><script></script></svg>'"),/permission denied/);await c.query('rollback to savepoint denied');await c.query('rollback')}finally{c.release()}}
 await assert.rejects(f.service.save({person:people[1]},await payload()),e=>e.status===403);const c=await db.connect();try{await c.query('begin');await c.query('set local role anon');await assert.rejects(c.query('select * from public.transaction_group_logos'),/permission denied/);await c.query('rollback')}finally{c.release()}
});
test('removing a group logo restores its default appearance without editing transactions',async()=>{
 const f=await fixture(),before=await finance(),p={...await payload(),svg:null,filename:null},result=await f.service.save(f.req,p);assert.equal(result.svg,null);assert.equal(result.filename,null);assert.deepEqual(await finance(),before)
});

test('transparent PNG saves through existing metadata, retries safely and leaves every financial row unchanged',async()=>{
 const sharp=require('sharp'),{sanitizeGroupLogoImage}=require('../../server/group-logo-image.cjs'),f=await fixture(),before=await finance();
 const png=await sharp({create:{width:32,height:32,channels:4,background:{r:16,g:185,b:129,alpha:0.5}}}).png().toBuffer(),p={...await payload('fees'),svg:'data:image/png;base64,'+png.toString('base64'),filename:'transparent.png'};
 const saved=await f.service.save(f.req,p);assert.match(saved.svg,/<image.*data:image\/png;base64,/);assert.ok(Buffer.byteLength(saved.svg)<=65536);assert.equal(saved.svg,await sanitizeGroupLogoImage(p.svg));
 assert.deepEqual(JSON.parse(JSON.stringify(await f.service.save(f.req,p))),JSON.parse(JSON.stringify(saved)));const canonical={...await payload('fees'),svg:saved.svg,filename:'transparent.png'};assert.equal((await f.service.save(f.req,canonical)).svg,saved.svg);assert.deepEqual(await finance(),before);
});

test('balance GIFs use borrower overrides, fall back globally and never change financial records',async()=>{
 const {createBalanceArtwork}=require('../../server/balance-artwork.cjs');
 const f=await fixture(),before=await finance(),service=createBalanceArtwork({db,active:f.active});
 await db.query(fs.readFileSync('supabase/migrations/20261208064640_borrower_balance_artwork.sql','utf8'));
 await db.query(fs.readFileSync('supabase/migrations/20261208141500_larger_balance_artwork.sql','utf8'));
 const animation=(first,second)=>'data:image/gif;base64,'+Buffer.from('47494638396101000100800000ff880000bbff21f904000a0000002c0000000001000100000202'+first+'010021f904000a0000002c0000000001000100000202'+second+'01003b','hex').toString('base64');
 const global={scopes:['current','next'],audience:'all',borrowerIds:[],gif:animation('44','4c'),filename:'global.gif'};
 const selected={scopes:['next'],audience:'selected',borrowerIds:[people[1].id],gif:animation('4c','44'),filename:'selected.gif'};
 const first={person:people[1]},second={person:people[2]};
 await assert.rejects(service.save(first,global),error=>error.status===403);
 await assert.rejects(service.list(first),error=>error.status===403);
 await assert.rejects(service.save(f.req,{...global,gif:'data:image/gif;base64,AAAA'}),error=>error.status===400);
 await service.save(f.req,global);
 await service.save(f.req,selected);
 assert.equal((await service.list(f.req)).assignments.length,3);
 const shared=(await service.read(second,{scope:'next'})).artwork;
 const strip=(await service.read(second,{scope:'next',frames:true})).artwork;
 assert.match(strip.data,/^data:image\/webp;base64,/);
 assert.equal(strip.delays.length,2);
 const metadata=await require('sharp')(Buffer.from(strip.data.split(',')[1],'base64')).metadata();
 assert.equal(metadata.width,strip.width);
 assert.equal(metadata.height,strip.height*strip.delays.length);
 assert.match(shared.data,/^data:image\/gif;base64,/);
 assert.match(shared.color,/^#[0-9a-f]{6}$/);
 const original=Buffer.from(global.gif.split(',')[1],'base64');
 const block=Buffer.alloc(256,65);block[0]=255;
 const comments=Buffer.alloc(13*1024*1024-original.length-3);
 let cursor=0;
 while(cursor+block.length<=comments.length){block.copy(comments,cursor);cursor+=block.length;}
 if(cursor<comments.length){comments[cursor]=comments.length-cursor-1;comments.fill(65,cursor+1);}
 // A comment block can fill out the GIF without changing the animation.
 const gif=Buffer.concat([original.subarray(0,-1),Buffer.from([0x21,0xfe]),comments,Buffer.from([0,0x3b])]);
 assert.equal(gif.length,13*1024*1024);
 const uploadId=crypto.randomUUID(),partSize=2097150;
 await assert.rejects(service.upload(first,{uploadId,offset:0,part:'AAAA'}),error=>error.status===403);
 for(let offset=0;offset<gif.length;offset+=partSize){
  const part=gif.subarray(offset,offset+partSize).toString('base64');
  await service.upload(f.req,{uploadId,offset,part});
 }
 await assert.rejects(service.upload(f.req,{uploadId,offset:gif.length-gif.length%partSize,part:'AAAA'}),error=>error.status===409);
 await service.save(f.req,{...global,gif:undefined,uploadId,bytes:gif.length});
 assert.equal((await service.read(second,{scope:'next',frames:true})).artwork.delays.length,2);
 const {rows:[largeAsset]}=await db.query("update mobile_private.balance_artwork_assets set gif=$1 where filename='global.gif' returning id",[gif]);
 const manifest=(await service.read(second,{scope:'next'})).artwork;
 assert.equal(manifest.assetId,largeAsset.id);
 assert.equal(manifest.bytes,gif.length);
 await assert.rejects(service.read(first,{scope:'next',assetId:manifest.assetId,offset:partSize}),error=>error.status===409);
 const parts=[manifest.firstPart];
 for(let offset=partSize;offset<manifest.bytes;offset+=partSize){
  parts.push((await service.read(second,{scope:'next',assetId:manifest.assetId,offset})).part);
 }
 assert.ok(Buffer.from(parts.join(''),'base64').equals(gif));
 await service.save(f.req,global);
 assert.equal((await service.read(first,{scope:'current'})).artwork.data,shared.data);
 assert.notEqual((await service.read(first,{scope:'next'})).artwork.data,shared.data);
 assert.notEqual((await service.read(first,{scope:'next'})).artwork.color,shared.color);
 await service.save(f.req,{...selected,gif:null});
 assert.deepEqual((await service.read(first,{scope:'next'})).artwork,shared);
 await service.save(f.req,{...global,gif:null});
 assert.equal((await service.read(first,{scope:'next'})).artwork,null);
 assert.deepEqual(await finance(),before);
});

test('saved statements match due periods and only include the signed-in borrower',async()=>{
 await fixture();
 await db.query(fs.readFileSync('supabase/migrations/20261208081249_borrower_statement_due_periods.sql','utf8'));
 const person=people[1],client=await db.connect();
 try{
  await client.query('begin');
  await client.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:person.id,role:'authenticated',session_id:person.sid})]);
  await client.query('set local role authenticated');
  const create=async payload=>(await client.query("select public.mobile_action('statement-create',$1::jsonb) value",[{key:crypto.randomUUID(),status:'All',scope:'all',...payload}])).rows[0].value;
  const selected=await create({dateFilter:{mode:'selected',dates:['2026-11-01','2026-12-01']}});
  const range=await create({dateFilter:{mode:'range',from:'2026-11-01',to:'2026-11-01'}});
  const all=await create({dateFilter:{mode:'all'}});
  const recent=await create({dateFilter:{mode:'recent',months:24}});
  const legacy=await create({dueDate:'2026-11-01'});
  assert.deepEqual(range.rows,selected.rows);
  assert.deepEqual(legacy.rows,selected.rows);
  assert.deepEqual(all.rows,selected.rows);
  assert.deepEqual(recent.rows,selected.rows);
  assert.deepEqual(all.rows.map(row=>row.id),['group-adjustment-row','group-cash-row','group-fee-row']);
  assert.equal(all.total_due,1900);
  assert.equal(recent.date_filter.months,24);
 }finally{await client.query('rollback');client.release();}
});
