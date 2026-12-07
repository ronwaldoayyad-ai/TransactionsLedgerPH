-- Share the reviewed posting engine with successful borrower proof submissions.
-- The automatic entry point is private and receives only database-validated allocations.
begin;
set local lock_timeout = '5s';

alter table public.payments
 add column approval_source text check(approval_source in ('automatic','lender')),
 add column manual_review_reason text;

create policy prevent_borrower_approval_metadata on public.payments
 as restrictive for insert to authenticated
 with check (public.is_admin() or (approval_source is null and manual_review_reason is null));

create table mobile_private.proof_auto_approval_settings (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false
);
insert into mobile_private.proof_auto_approval_settings default values;
revoke all on mobile_private.proof_auto_approval_settings from public,anon,authenticated;

create index payment_proof_reference_lookup on public.payments
 (lower(regexp_replace(reference,'\s','','g'))) where retracted_at is null;

CREATE FUNCTION mobile_private.post_payment_internal(p_payload jsonb, p_credit_only boolean, p_automatic boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 actor uuid:=mobile_private.active_user();op uuid:=(p_payload->>'key')::uuid;prior mobile_private.operation_keys;
 proof public.payments;borrower uuid;credit_before numeric;cash numeric;used numeric;expected_credit numeric;added numeric;
 total numeric:=0;selected_due numeric:=0;balance numeric;value numeric;expected numeric;
 items jsonb:=p_payload->'allocations';item jsonb;ids text[];due public.transactions;
 posting uuid:=gen_random_uuid();log_key uuid:=gen_random_uuid();effective date;method public.pay_log_method;result jsonb;
 action_name text:=case when p_automatic then 'payment-auto-post' when p_credit_only then 'credit-apply' else 'payment-review' end;
begin
 if p_automatic and p_credit_only then raise exception 'Automated credit application is unavailable.';end if;
 if not p_automatic and not public.is_admin() then raise exception 'Only an active lender can post payments.' using errcode='42501';end if;
 if op is null or p_payload->'reviewed' is distinct from 'true'::jsonb then raise exception 'Review and confirm the allocation before posting.';end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text||op::text,0));
 select * into prior from mobile_private.operation_keys where actor_id=actor and key=op;
 if found then
  if prior.action<>action_name or prior.payload_hash<>md5(p_payload::text) then raise exception 'Retry details changed.';end if;
  return prior.result;
 end if;
 if p_credit_only then
  borrower:=(p_payload->>'userId')::uuid;cash:=0;effective:=(p_payload->>'paidDate')::date;method:='Manual Credit';
 else
  select * into proof from public.payments where id=(p_payload->>'id')::uuid;
  if not found then raise exception 'Payment proof unavailable.';end if;
  borrower:=proof.user_id;cash:=proof.amount;effective:=proof.paid_date;
  if p_automatic and borrower<>actor then raise exception 'Payment proof unavailable.' using errcode='42501';end if;
  method:=(case proof.method::text when 'Cash Deposit' then 'Cash' else proof.method::text end)::public.pay_log_method;
 end if;
 if effective is null or effective>(now() at time zone 'Asia/Manila')::date then raise exception 'Choose a valid payment date that is not in the future.';end if;
 perform pg_advisory_xact_lock(hashtextextended(borrower::text,53));
 select credit_balance into credit_before from public.profiles where id=borrower and role='user' for update;
 if not found then raise exception 'Choose a borrower account.';end if;
 if not p_credit_only then
  select * into proof from public.payments where id=proof.id for update;
  if proof.user_id<>borrower or proof.status<>'pending' or proof.retracted_at is not null or proof.posted_at is not null or exists(select 1 from public.payment_postings where payment_id=proof.id) then
   raise exception 'This proof changed, is withdrawn, or has already been reviewed. Refresh before retrying.';
  end if;
 end if;
 used:=mobile_private.money_value(p_payload->>'creditUsed');expected_credit:=mobile_private.money_value(p_payload->>'expectedCredit');
 if expected_credit<>credit_before then raise exception 'Available credit changed. Refresh and review the allocation again.';end if;
 if used>credit_before then raise exception 'The available credit is insufficient.';end if;
 if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items)>100 then raise exception 'Choose up to 100 allocation items.';end if;
 select array_agg(x->>'id') into ids from jsonb_array_elements(items) x;
 if exists(select 1 from jsonb_array_elements(items) x group by x->>'id' having count(*)>1) then raise exception 'Duplicate allocation items are not allowed.';end if;
 perform 1 from public.transactions where id=any(ids) order by id for update;
 for item in select * from jsonb_array_elements(items) loop
  select * into due from public.transactions where id=item->>'id';
  if not found or due.user_id<>borrower or due.archived_at is not null or due.status not in ('unpaid','past_due') then raise exception 'An allocation refers to an unavailable borrower due.';end if;
  value:=mobile_private.money_value(item->>'amount');expected:=mobile_private.money_value(item->>'expectedBalance');balance:=due.amount-due.amount_applied;
  if expected<>balance then raise exception 'An outstanding due changed. Refresh and review the allocation again.';end if;
  if value<=0 or value>balance then raise exception 'Each allocation must be positive and within its outstanding due.';end if;
  total:=total+value;selected_due:=selected_due+balance;
 end loop;
 if cash+used<=0 or used<>greatest(total-cash,0) then raise exception 'Explicitly choose only the prior credit needed to fund these allocations.';end if;
 added:=greatest(cash-total,0);
 if credit_before-used+added>9999999999.99 then raise exception 'The resulting credit exceeds the supported amount limit.';end if;
 insert into public.payment_postings(id,user_id,payment_id,actor_id,operation_key,cash_amount,credit_used,credit_added,allocated_amount,effective_date,note,log_id)
 values(posting,borrower,case when p_credit_only then null else proof.id end,actor,op,cash,used,added,total,effective,left(coalesce(p_payload->>'note',''),2000),log_key);
 for item in select * from jsonb_array_elements(items) loop
  select * into due from public.transactions where id=item->>'id';value:=mobile_private.money_value(item->>'amount');
  insert into public.payment_allocations(posting_id,transaction_id,user_id,amount,before_balance) values(posting,due.id,borrower,value,due.amount-due.amount_applied);
  update public.transactions set amount_applied=amount_applied+value,
   status=case when amount_applied+value=amount then 'paid'::public.txn_status else status end,
   date_paid=case when amount_applied+value=amount then (select max(p.effective_date) from public.payment_allocations a join public.payment_postings p on p.id=a.posting_id where a.transaction_id=due.id and p.reversal_of is null and not exists(select 1 from public.payment_postings r where r.reversal_of=p.id)) else null end
   where id=due.id;
 end loop;
 update public.profiles set credit_balance=credit_before-used+added where id=borrower;
 insert into public.payment_logs(id,user_id,kind,txn_date,reference,subject,amount_owed,method,funds_applied,remaining_balance,alloc_status,carry_applied,note,source_posting_id)
 values(log_key,borrower,'payment',effective,case when p_credit_only then 'CREDIT-'||posting::text else proof.reference end,
  case when p_credit_only then 'Available account credit applied' when p_automatic then 'Automatically approved payment posted' else 'Reviewed payment posted' end,selected_due,method,cash+used,added-(selected_due-total),
  (case when selected_due>total then 'Underpayment' when added>0 then 'Overpayment' when p_credit_only then 'Credited' else 'Settled' end)::public.pay_log_alloc,
  used,left(coalesce(p_payload->>'note',''),2000),posting);
 if not p_credit_only then
  update public.payments set status='approved',approval_source=case when p_automatic then 'automatic' else 'lender' end,manual_review_reason=null,note=left(coalesce(p_payload->>'note',''),2000),reviewed_at=(now() at time zone 'Asia/Manila')::date,posted_at=clock_timestamp(),
   posted_allocations=(select coalesce(jsonb_agg(jsonb_build_object('id',a.transaction_id,'description',t.description,'dueDate',t.due_date,'amount',a.amount,'remainingAmount',t.amount-t.amount_applied) order by t.due_date,t.id),'[]'::jsonb) from public.payment_allocations a join public.transactions t on t.id=a.transaction_id where a.posting_id=posting)
   where id=proof.id returning * into proof;
 end if;
 perform set_config('app.notification_event',jsonb_build_object('event_type',case when p_credit_only then 'payment.recorded' else 'payment.proof_approved' end,'payload',jsonb_build_object('amount',cash,'funds_applied',total,'remaining_balance',selected_due-total,'status','approved','approval_source',case when p_automatic then 'automatic' else 'lender' end,'source_id',coalesce(proof.id,posting),'reference',proof.reference))::text,true);
 insert into public.notifications(category,title,body,audience,target_user_ids,created_by)
 values('payment',case when p_credit_only then 'Account credit applied' when p_automatic then 'Payment automatically approved and posted' else 'Payment approved and posted' end,
  'Applied PHP '||to_char(total,'FM9999999990.00')||' to reviewed dues. Remaining on these dues: PHP '||to_char(selected_due-total,'FM9999999990.00')||'. Available credit: PHP '||to_char(credit_before-used+added,'FM9999999990.00')||'.','targeted',array[borrower],actor);
 insert into public.audit_log(actor,action,detail) select case when p_automatic then 'LoanLedger automation' else name end,'PAYMENT_APPROVED',(case when p_automatic then 'Automatic posting ' else 'Reviewed posting ' end)||posting::text||': allocated PHP '||total::text||'; credit change PHP '||(added-used)::text from public.profiles where id=actor;
 result:=case when p_credit_only then jsonb_build_object('saved',true) else to_jsonb(proof) end||jsonb_build_object('posting_id',posting,'allocated_amount',total,'credit_used',used,'credit_added',added,'credit_balance',credit_before-used+added);
 insert into mobile_private.operation_keys(actor_id,key,action,payload_hash,result) values(actor,op,action_name,md5(p_payload::text),result);
 return result;
end $function$;
-- Keep the original lender RPC and permissions; the automatic mode has no client grant.
revoke all on function mobile_private.post_payment_internal(jsonb,boolean,boolean) from public,anon,authenticated;

create or replace function mobile_private.post_reviewed_payment(p_payload jsonb,p_credit_only boolean default false)
 returns jsonb language sql security definer set search_path=''
 as $$select mobile_private.post_payment_internal(p_payload,p_credit_only,false)$$;

create function mobile_private.try_auto_proof(p_proof public.payments, p_requested jsonb)
 returns public.payments language plpgsql set search_path=''
as $$
declare
 proof public.payments:=p_proof;
 items jsonb;
 total numeric;
 credit numeric;
 failure text;
 ref text:=lower(regexp_replace(proof.reference,'\s','','g'));
 fingerprint text;
begin
 if (select enabled from mobile_private.proof_auto_approval_settings) is distinct from true then return proof;end if;
 -- Serialize matching references and verified-file digests between borrowers.
 perform pg_advisory_xact_lock(hashtextextended(ref,147));
 select v.sha256 into fingerprint from mobile_private.verified_uploads v
 join storage.objects o on o.id=v.object_id and o.updated_at=v.updated_at
 where o.bucket_id='payment-proofs' and o.name=proof.file_path and v.owner_id=proof.user_id;
 if fingerprint is not null then
  perform pg_advisory_xact_lock(hashtextextended(fingerprint,148));
 end if;
 if exists(select 1 from public.payments prior where prior.id<>proof.id and prior.retracted_at is null
  and lower(regexp_replace(prior.reference,'\s','','g'))=ref
  and (prior.user_id=proof.user_id or prior.method=proof.method)
  and (prior.status in ('pending','approved') or (prior.status='rejected' and prior.id is distinct from proof.correction_of))) then
  failure:='Duplicate payment reference.';
 elsif fingerprint is null then
  failure:='The uploaded proof could not be revalidated.';
 elsif exists(select 1 from mobile_private.verified_uploads v join public.payments prior on prior.file_path=v.path
  where v.bucket='payment-proofs' and v.sha256=fingerprint and prior.id<>proof.id
  and prior.retracted_at is null and prior.status in ('pending','approved')) then
  failure:='This proof file was already submitted.';
 elsif jsonb_array_length(p_requested)>100 then
  failure:='This submission has more than 100 selected dues.';
 else
  perform pg_advisory_xact_lock(hashtextextended(proof.user_id::text,53));
  select credit_balance into credit from public.profiles where id=proof.user_id and role='user' and status='active' for update;
  perform 1 from public.transactions t where t.id in (select j->>'id' from jsonb_array_elements(p_requested) j)
   order by t.id for update;
  if exists(select 1 from jsonb_array_elements(p_requested) j
   left join public.transactions t on t.id=j->>'id' and t.user_id=proof.user_id
   where t.id is null or t.archived_at is not null or t.status not in ('unpaid','past_due') or t.amount-t.amount_applied<=0
   or case when coalesce(j->>'expectedBalance','')~'^[0-9]{1,10}(\.[0-9]{1,2})?$'
     then (j->>'expectedBalance')::numeric is distinct from t.amount-t.amount_applied else true end
   or j->>'expectedDueDate' is distinct from t.due_date::text) then
   failure:='One or more selected dues changed or could not be matched.';
  else
   select jsonb_agg(jsonb_build_object('id',t.id,'amount',t.amount-t.amount_applied,'expectedBalance',t.amount-t.amount_applied) order by t.id),
    sum(t.amount-t.amount_applied) into items,total
   from public.transactions t join jsonb_array_elements(p_requested) j on t.id=j->>'id';
   if proof.amount<total then
    failure:='The submitted amount is lower than the total selected dues.';
   else
    perform mobile_private.post_payment_internal(jsonb_build_object(
     'id',proof.id,'key',gen_random_uuid(),'reviewed',true,'expectedCredit',credit,'creditUsed',0,'allocations',items
    ),false,true);
    select * into strict proof from public.payments where id=proof.id;
    return proof;
   end if;
  end if;
 end if;
 update public.payments set manual_review_reason=failure where id=proof.id returning * into proof;
 return proof;
exception when others then
 -- Roll back all posting changes inside this block and keep the valid submission.
 raise log 'Automatic proof posting failed for % (SQLSTATE %)',p_proof.id,sqlstate;
 update public.payments set manual_review_reason='Automatic posting could not be completed. Please review this payment.'
 where id=p_proof.id returning * into proof;
 return proof;
end $$;
revoke all on function mobile_private.try_auto_proof(public.payments,jsonb) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION mobile_private.action(p_action text, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 u uuid:=mobile_private.active_user();k uuid:=(p_payload->>'key')::uuid;v_hash text:=md5(p_payload::text);v_old mobile_private.operation_keys;
 v_result jsonb;v_pay public.payments;v_loan public.loan_requests;v_ticket public.support_tickets;v_msg public.messages;
 v_alloc jsonb;v_requested jsonb;v_auto boolean;v_ids text[];v_first text;v_reference text;v_date date;v_amount numeric;v_path text;v_id uuid;v_topic text;v_description text;v_fingerprint text;v_name text;v_is_admin boolean;
begin
 perform set_config('app.notification_event',(jsonb_build_object('event_type',case p_action when 'payment-submit' then 'payment.proof_submitted_admin' when 'support-submit' then 'support.submitted' when 'support-status' then 'support.updated' when 'notification-react' then 'notification.reaction' when 'notification-reply' then 'notification.reply' else 'system.admin_notice' end,'payload',jsonb_build_object('amount',p_payload->'amount','status',p_payload->>'status','method',p_payload->>'method','reference',p_payload->>'reference','topic',p_payload->>'topic','source_id',p_payload->>'id')))::text,true);
 if k is null then raise exception 'A retry key is required.';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text||k::text,0));
 select * into v_old from mobile_private.operation_keys where actor_id=u and key=k;
 if found then
  if v_old.action<>p_action or v_old.payload_hash<>v_hash then raise exception 'Retry key was reused for different details.';end if;
  return v_old.result;
 end if;
 select role='admin',name into v_is_admin,v_name from public.profiles where id=u;
 case p_action
 when 'profile' then
  if length(btrim(coalesce(p_payload->>'fullName',''))) not between 2 and 120 or coalesce(p_payload->>'phone','')!~'^\+63[0-9]{10}$' then raise exception 'Enter a name and a valid +63 mobile number.';end if;
  if coalesce(p_payload->>'email','')<>(select email from public.profiles where id=u) then raise exception 'Contact your lender to change the login email.';end if;
  v_date:=nullif(p_payload->>'birthDate','')::date;
  if v_date>(now() at time zone 'Asia/Manila')::date then raise exception 'Birth date cannot be in the future.';end if;
  if length(coalesce(p_payload->>'address',''))>500 or length(coalesce(p_payload->>'occupation',''))>150 or length(coalesce(p_payload->>'nickname',''))>80 then raise exception 'Profile text is too long.';end if;
  update public.profiles set name=btrim(p_payload->>'fullName'),first_name=split_part(btrim(p_payload->>'fullName'),' ',1),last_name=substr(btrim(p_payload->>'fullName'),length(split_part(btrim(p_payload->>'fullName'),' ',1))+2),nickname=btrim(coalesce(p_payload->>'nickname','')),phone=p_payload->>'phone' where id=u;
  insert into public.borrower_preferences(user_id,birth_date,address,occupation) values(u,v_date,btrim(coalesce(p_payload->>'address','')),btrim(coalesce(p_payload->>'occupation',''))) on conflict(user_id) do update set birth_date=excluded.birth_date,address=excluded.address,occupation=excluded.occupation,updated_at=now();
  v_result:=jsonb_build_object('saved',true);
 when 'preferences' then
  if jsonb_typeof(p_payload->'options')<>'object' or length((p_payload->'options')::text)>3000 then raise exception 'Invalid preferences.';end if;
  insert into public.borrower_preferences(user_id,ui_options) values(u,p_payload->'options') on conflict(user_id) do update set ui_options=excluded.ui_options,updated_at=now();v_result:=jsonb_build_object('saved',true);
 when 'avatar-upload' then
  perform mobile_private.check_file('avatars',p_payload->>'path',array['image/jpeg','image/png','image/webp'],2097152);
  update public.profiles set avatar_path=p_payload->>'path' where id=u;
  insert into public.borrower_preferences(user_id,avatar_id,use_profile_photo) values(u,null,true) on conflict(user_id) do update set avatar_id=null,use_profile_photo=true,updated_at=now();v_result:=jsonb_build_object('saved',true);
 when 'payment-submit' then
  if v_is_admin then raise exception 'Use a borrower account for proof submissions.';end if;
  v_amount:=(p_payload->>'amount')::numeric;v_date:=(p_payload->>'paidDate')::date;v_reference:=btrim(p_payload->>'reference');v_path:=p_payload->>'path';
  if v_amount is null or v_amount<=0 or v_amount>9999999999 or v_amount<>round(v_amount,2) or v_date is null or v_date>(now() at time zone 'Asia/Manila')::date or length(coalesce(v_reference,'')) not between 1 and 120 then raise exception 'Check the amount, payment date and reference.';end if;
  if coalesce(p_payload->>'method','') not in ('bank_transfer','gcash','maya','cash') then raise exception 'Choose a payment method.';end if;
  select enabled into v_auto from mobile_private.proof_auto_approval_settings;
  v_alloc:=p_payload->'allocations';v_requested:=v_alloc;
  if jsonb_typeof(v_alloc) is distinct from 'array' or jsonb_array_length(v_alloc) not between 1 and 500 then raise exception 'Select payable items.';end if;
  select array_agg(item->>'id'),min(item->>'id') into v_ids,v_first from jsonb_array_elements(v_alloc) item;
  if (select count(distinct x) from unnest(v_ids) x)<>cardinality(v_ids) or (select count(*) from public.transactions t where t.id=any(v_ids) and t.user_id=u and (v_auto or (t.archived_at is null and t.status in ('unpaid','past_due') and t.amount>0)))<>cardinality(v_ids) then raise exception 'Selected items must be your transactions.';end if;
  -- Preserve requested values from authoritative rows, never a client amount/title.
  select jsonb_agg(jsonb_build_object('id',id,'loanId',loan_id,'title',description,'amount',case when v_auto then greatest(amount-amount_applied,0) else amount end,'dueDate',due_date,'transactionDate',txn_date) order by id),min(loan_id) into v_alloc,v_first from public.transactions where id=any(v_ids);
  if v_first is null then raise exception 'Selected transactions have no loan reference.';end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text||lower(regexp_replace(v_reference,'\s','','g')),1));
  if not v_auto and exists(select 1 from public.payments where user_id=u and retracted_at is null and status in ('pending','approved') and lower(regexp_replace(reference,'\s','','g'))=lower(regexp_replace(v_reference,'\s','','g'))) then raise exception 'This reference already has a pending or approved proof.';end if;
  v_id:=nullif(p_payload->>'correctionOf','')::uuid;
  if v_id is not null and (not exists(select 1 from public.payments where id=v_id and user_id=u and status='rejected') or length(btrim(coalesce(p_payload->>'correctionNote','')))<10) then raise exception 'A rejected proof and correction note are required.';end if;
  if not v_auto and v_id is null and exists(select 1 from public.payments where user_id=u and status='rejected' and lower(regexp_replace(reference,'\s','','g'))=lower(regexp_replace(v_reference,'\s','','g'))) then raise exception 'Use Retry on the rejected proof and explain the correction.';end if;
  perform mobile_private.check_file('payment-proofs',v_path,array['image/jpeg','image/png','image/webp','application/pdf'],10485760);
  insert into public.payments(user_id,loan_id,amount,method,reference,file_name,file_type,file_path,paid_date,requested_allocations,submission_key,correction_of,correction_note,receipt_number,submission_notes)
   values(u,v_first,v_amount,(case p_payload->>'method' when 'gcash' then 'GCash' when 'maya' then 'Maya' when 'bank_transfer' then 'Bank Transfer' when 'cash' then 'Cash Deposit' end)::public.payment_method,v_reference,p_payload->>'fileName',case when p_payload->>'mime'='application/pdf' then 'pdf' else 'image' end,v_path,v_date,v_alloc,k,v_id,p_payload->>'correctionNote','AR-'||k::text,left(coalesce(p_payload->>'notes',''),2000)) returning * into v_pay;
  if v_auto then v_pay:=mobile_private.try_auto_proof(v_pay,v_requested);end if;
  if v_pay.status='pending' then
   perform mobile_private.notify_admins('payment','Payment proof submitted','A borrower submitted proof '||v_pay.receipt_number||' for review. '||coalesce(v_pay.manual_review_reason,'Requested allocations are attached.'));
  end if;
  v_result:=to_jsonb(v_pay);
 when 'payment-retract' then
  update public.payments set retracted_at=now() where id=(p_payload->>'id')::uuid and user_id=u and status='pending' and retracted_at is null returning * into v_pay;
  if not found then raise exception 'Only your pending proof can be withdrawn.';end if;v_result:=to_jsonb(v_pay);
 when 'support-submit' then
  v_topic:=btrim(coalesce(p_payload->>'topic',''));v_description:=btrim(coalesce(p_payload->>'description',''));
  if length(v_topic) not between 1 and 100 or length(v_description) not between 10 and 5000 or coalesce(p_payload->>'email','')!~'^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'Complete the topic, email and issue description.';end if;
  v_fingerprint:=md5(lower(regexp_replace(v_topic,'\s+',' ','g'))||'|'||lower(regexp_replace(v_description,'\s+',' ','g')));
  perform pg_advisory_xact_lock(hashtextextended(u::text||v_fingerprint,2));
  if exists(select 1 from public.support_tickets where user_id=u and fingerprint=v_fingerprint) then raise exception 'This issue already has a support ticket. Open the existing ticket.';end if;
  v_path:=nullif(p_payload->>'path','');if v_path is not null then perform mobile_private.check_file('mobile-attachments',v_path,array['image/jpeg','image/png','image/webp','image/gif','image/bmp','image/avif'],5242880);end if;
  insert into public.support_tickets(user_id,ticket_number,email,topic,description,fingerprint,attachment_path,attachment_name) values(u,'SUP-'||upper(replace(k::text,'-','')),p_payload->>'email',v_topic,v_description,v_fingerprint,v_path,p_payload->>'fileName') returning * into v_ticket;
  insert into public.support_ticket_events(ticket_id,status,actor_id) values(v_ticket.id,'Submitted',u);
  perform mobile_private.notify_admins('account','Support ticket '||v_ticket.ticket_number,v_name||' submitted a support request: '||v_topic);v_result:=to_jsonb(v_ticket);
 when 'support-status' then
  if not v_is_admin or coalesce(p_payload->>'status','') not in ('Seen by lender','In progress','Resolved') then raise exception 'A lender must choose a supported ticket status.' using errcode='42501';end if;
  select * into v_ticket from public.support_tickets where id=(p_payload->>'id')::uuid for update;
  if not found then raise exception 'Ticket not found.';end if;
  update public.support_tickets set status=p_payload->>'status',status_note=left(coalesce(p_payload->>'note',''),2000),updated_at=now() where id=v_ticket.id returning * into v_ticket;
  insert into public.support_ticket_events(ticket_id,status,note,actor_id) values(v_ticket.id,v_ticket.status,v_ticket.status_note,u);
  if v_ticket.user_id is not null then insert into public.notifications(category,title,body,audience,target_user_ids,created_by) values('account','Support ticket updated',v_ticket.ticket_number||': '||v_ticket.status,'targeted',array[v_ticket.user_id],u);end if;v_result:=to_jsonb(v_ticket);

 when 'notification-reply','notification-react' then
  if v_is_admin then raise exception 'Use the lender notification controls.';end if;
  v_id:=(p_payload->>'id')::uuid;
  if not exists(select 1 from public.notifications where id=v_id and (audience='all' or u=any(target_user_ids))) then raise exception 'Notification unavailable.' using errcode='42501';end if;
  if p_action='notification-react' then
   v_topic:=p_payload->>'emoji';
   if v_topic is null or v_topic not in ('👍','❤️','😂','😮','😢','🙏') then raise exception 'Choose a supported reaction.';end if;
   perform pg_advisory_xact_lock(hashtextextended(u::text||v_id::text,6));
   if exists(select 1 from public.notification_reactions where notification_id=v_id and user_id=u and emoji=v_topic) then
    delete from public.notification_reactions where notification_id=v_id and user_id=u;v_topic:=null;
   else
    insert into public.notification_reactions(notification_id,user_id,emoji) values(v_id,u,v_topic) on conflict(notification_id,user_id) do update set emoji=excluded.emoji,updated_at=now();
    perform mobile_private.notify_admins('account','Reaction to notification',v_name||' reacted '||v_topic||' to '||(select title from public.notifications where id=v_id));
   end if;
   v_result:=jsonb_build_object('notificationId',v_id,'emoji',v_topic);
  else
   v_description:=btrim(coalesce(p_payload->>'body',''));
   if length(v_description) not between 1 and 2000 then raise exception 'Write a reply of up to 2000 characters.';end if;
   select '↳ Reply to notification · '||title||E'\n> '||left(body,2500)||E'\n\n'||v_description into v_description from public.notifications where id=v_id;
   insert into public.messages(borrower_id,sender_id,from_admin,body,notification_id,client_key) values(u,u,false,v_description,v_id,k) returning * into v_msg;
   perform mobile_private.notify_admins('account','Reply: '||(select title from public.notifications where id=v_id),v_name||E'\n'||v_description);
   v_result:=to_jsonb(v_msg);
  end if;
 when 'message-send' then
  v_id:=coalesce(nullif(p_payload->>'borrowerId','')::uuid,u);if not v_is_admin and v_id<>u then raise exception 'Conversation ownership mismatch.' using errcode='42501';end if;
  if not exists(select 1 from public.profiles where id=v_id and role='user' and status='active') then raise exception 'Conversation unavailable.';end if;
  if length(coalesce(p_payload->>'body',''))>5000 then raise exception 'Message is too long.';end if;
  if nullif(p_payload->>'replyTo','') is not null and not exists(select 1 from public.messages where id=(p_payload->>'replyTo')::uuid and borrower_id=v_id) then raise exception 'Reply must belong to this conversation.';end if;
  v_path:=nullif(p_payload->>'path','');if v_path is not null then perform mobile_private.check_file('mobile-attachments',v_path,array['image/jpeg','image/png','image/webp','application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'],5242880);end if;
  insert into public.messages(borrower_id,sender_id,from_admin,body,reply_to_id,attachment_path,attachment_name,attachment_type,attachment_size,client_key) values(v_id,u,v_is_admin,btrim(coalesce(p_payload->>'body','')),nullif(p_payload->>'replyTo','')::uuid,v_path,p_payload->>'fileName',p_payload->>'mime',nullif(p_payload->>'size','')::integer,k) returning * into v_msg;v_result:=to_jsonb(v_msg);
 when 'message-react' then
  select * into v_msg from public.messages where id=(p_payload->>'id')::uuid and (borrower_id=u or v_is_admin) for update;
  if not found or coalesce(p_payload->>'emoji','') not in ('👍','❤️','😊','🙏','✅','🎉','😮','😢','😂') then raise exception 'Message or reaction unavailable.';end if;
  v_topic:=case when v_is_admin then 'admin' else 'borrower' end;
  update public.messages set reactions=case when reactions->>v_topic=p_payload->>'emoji' then reactions-v_topic else jsonb_set(reactions,array[v_topic],to_jsonb(p_payload->>'emoji')) end where id=v_msg.id returning * into v_msg;v_result:=to_jsonb(v_msg);
 when 'message-hide','message-restore' then
  if not exists(select 1 from public.messages where id=(p_payload->>'id')::uuid and (borrower_id=u or v_is_admin)) then raise exception 'Message unavailable.';end if;
  if p_action='message-hide' then insert into public.message_hidden(user_id,message_id) values(u,(p_payload->>'id')::uuid) on conflict do nothing;else delete from public.message_hidden where user_id=u and message_id=(p_payload->>'id')::uuid;end if;v_result:=jsonb_build_object('saved',true);
 when 'message-read' then
  update public.messages set read_at=coalesce(read_at,now()) where borrower_id=coalesce(nullif(p_payload->>'borrowerId','')::uuid,u) and (borrower_id=u or v_is_admin) and from_admin<>v_is_admin;v_result:=jsonb_build_object('saved',true);
 when 'loan-submit' then
  v_amount:=(p_payload->>'amount')::numeric;
  if v_amount not between 5000 and 500000 or v_amount<>round(v_amount,2) or coalesce(p_payload->>'accountNumber','')!~'^[0-9]{4,34}$' or length(btrim(coalesce(p_payload->>'accountName',''))) not between 2 and 120 or length(btrim(coalesce(p_payload->>'bank',''))) not between 2 and 120 or coalesce(p_payload->>'accountConfirmed','')<>'true' or coalesce(p_payload->>'termsAccepted','')<>'true' then raise exception 'Check the loan amount, bank details and confirmations.';end if;
  select * into v_loan from public.submit_loan_request(v_amount,(p_payload->>'term')::integer,p_payload->>'bank',p_payload->>'accountNumber',p_payload->>'accountName');
  update public.loan_requests set purpose=left(coalesce(p_payload->>'purpose',''),500),consent_at=now(),account_confirmed=true,terms_version='4.12.24' where id=v_loan.id returning * into v_loan;v_result:=to_jsonb(v_loan);
 when 'loan-cancel' then select * into v_loan from public.cancel_my_loan_request((p_payload->>'id')::uuid,coalesce(p_payload->>'note',''));v_result:=to_jsonb(v_loan);
 when 'loan-bank' then
  if coalesce(p_payload->>'accountNumber','')!~'^[0-9]{4,34}$' or length(btrim(coalesce(p_payload->>'bank','')))<2 or length(btrim(coalesce(p_payload->>'accountName','')))<2 then raise exception 'Check the bank details.';end if;
  select * into v_loan from public.update_my_loan_request_bank((p_payload->>'id')::uuid,p_payload->>'bank',p_payload->>'accountNumber',p_payload->>'accountName');v_result:=to_jsonb(v_loan);
 when 'disbursement-accept' then v_result:=to_jsonb(public.acknowledge_loan_disbursement((p_payload->>'id')::uuid));
 else raise exception 'Unsupported action.';
 end case;
 insert into mobile_private.operation_keys(actor_id,key,action,payload_hash,result) values(u,k,p_action,v_hash,v_result);
 return v_result;
end $function$;
notify pgrst,'reload schema';
commit;
