begin;

alter table public.borrower_statements add column date_filter jsonb;

create or replace function mobile_private.statement(p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=mobile_private.active_user();k uuid:=(p_payload->>'key')::uuid;v_row public.borrower_statements;v_rows jsonb;v_total numeric;v_old mobile_private.operation_keys;v_status text:=p_payload->>'status';v_scope text:=coalesce(p_payload->>'scope','all');
 v_filter jsonb:=p_payload->'dateFilter';v_mode text;v_dates date[];v_from date;v_to date;v_last date;v_months integer;
 v_today date:=(now() at time zone 'Asia/Manila')::date;
begin
 if k is null then raise exception 'A retry key is required.';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text||k::text,0));
 select * into v_old from mobile_private.operation_keys where actor_id=u and key=k;
 if found then if v_old.action<>'statement-create' or v_old.payload_hash<>md5(p_payload::text) then raise exception 'Retry details changed.';end if;return v_old.result;end if;
 if coalesce(v_status,'') not in ('All','Unpaid','Upcoming','Past Due','Paid','Cancelled','Refunded') or v_scope not in ('all','excludePaid','excludeCancelled','excludeRefunded') then raise exception 'Unsupported statement filter.';end if;
 if v_filter is null then
  v_filter:=jsonb_build_object('mode','selected','dates',jsonb_build_array(p_payload->>'dueDate'));
 end if;
 v_mode:=v_filter->>'mode';
 if jsonb_typeof(v_filter)<>'object' or coalesce(v_mode,'') not in ('selected','range','recent','all') then raise exception 'Choose a valid statement period.';end if;
 if v_mode='selected' then
  if jsonb_typeof(v_filter->'dates') is distinct from 'array' then raise exception 'Choose one or more due dates.';end if;
  if exists(select 1 from jsonb_array_elements_text(v_filter->'dates') d(value) where value is null or value !~ '^\d{4}-\d{2}-\d{2}$') then raise exception 'Choose valid due dates.';end if;
  select array_agg(distinct value::date order by value::date) into v_dates from jsonb_array_elements_text(v_filter->'dates') d(value);
  if v_dates is null then raise exception 'Choose one or more due dates.';end if;
  v_filter:=jsonb_build_object('mode',v_mode,'dates',v_dates);
 elsif v_mode='range' then
  if coalesce(v_filter->>'from','') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(v_filter->>'to','') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Enter both due dates.';end if;
  v_from:=(v_filter->>'from')::date;v_to:=(v_filter->>'to')::date;
  if v_from>v_to then raise exception 'The start date must be on or before the end date.';end if;
  v_filter:=jsonb_build_object('mode',v_mode,'from',v_from,'to',v_to);
 elsif v_mode='recent' then
  if coalesce(v_filter->>'months','') not in ('3','6','12','18','24') then raise exception 'Choose a supported period.';end if;
  v_months:=(v_filter->>'months')::integer;v_to:=v_today;
  v_from:=(v_to-make_interval(months=>v_months))::date;
  v_filter:=jsonb_build_object('mode',v_mode,'months',v_months,'from',v_from,'to',v_to);
 else
  v_filter:=jsonb_build_object('mode',v_mode);
 end if;
 select jsonb_agg(jsonb_build_object('id',id,'description',description,'transactionDate',txn_date,'amount',amount,'status',display_status,'paidDate',date_paid,'dueDate',due_date) order by due_date,id),coalesce(sum(case when status in ('paid','cancelled','refunded') then 0 else amount end),0),max(due_date) into v_rows,v_total,v_last from (
 select t.*,case when status in ('unpaid','past_due') then 'Unpaid' else initcap(status::text) end display_status from public.transactions t where user_id=u and archived_at is null and (v_mode='all' or v_mode='selected' and due_date=any(v_dates) or v_mode in ('range','recent') and due_date between v_from and v_to)
 ) t where (v_status='All' or v_status=display_status or v_status='Upcoming' and status='unpaid' and due_date>=(now() at time zone 'Asia/Manila')::date or v_status='Past Due' and (status='past_due' or status='unpaid' and due_date<(now() at time zone 'Asia/Manila')::date)) and not(v_scope='excludePaid' and status='paid' or v_scope='excludeCancelled' and status='cancelled' or v_scope='excludeRefunded' and status='refunded');
 if v_rows is null then raise exception 'No matching statement items.';end if;
 insert into public.borrower_statements(user_id,statement_number,due_date,status_filter,scope_filter,rows,total_due,date_filter) values(u,'BST-'||upper(replace(k::text,'-','')),v_last,v_status,v_scope,v_rows,v_total,v_filter) returning * into v_row;
 insert into mobile_private.operation_keys(actor_id,key,action,payload_hash,result) values(u,k,'statement-create',md5(p_payload::text),to_jsonb(v_row));return to_jsonb(v_row);
end $$;

commit;
