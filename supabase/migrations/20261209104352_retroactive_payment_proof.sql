-- Keep retroactive attachments separate from proofs that can post or allocate funds.
create table mobile_private.retro_proofs (
 id uuid primary key,
 revision bigint generated always as identity unique,
 borrower_id uuid not null references public.profiles(id) on delete restrict,
 actor_id uuid not null references public.profiles(id) on delete restrict,
 actor_role text not null check (actor_role in ('admin','user')),
 name text not null check (length(name) between 1 and 255),
 path text not null unique,
 sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
 receipt_timestamp timestamp without time zone not null,
 date_source text not null check (date_source in ('extracted','manual')),
 reason text not null check (length(reason)<=2000),
 request_hash text not null,
 created_at timestamptz not null default clock_timestamp()
);

create table mobile_private.retro_proof_items (
 proof_id uuid not null references mobile_private.retro_proofs(id) on delete restrict,
 transaction_id text not null,
 previous_date date,
 paid_date date not null,
 primary key (proof_id,transaction_id)
);

create index retro_proof_items_transaction on mobile_private.retro_proof_items(transaction_id,proof_id);
create index retro_proofs_borrower on mobile_private.retro_proofs(borrower_id,revision desc);
alter table mobile_private.retro_proofs enable row level security;
alter table mobile_private.retro_proof_items enable row level security;
revoke all on mobile_private.retro_proofs,mobile_private.retro_proof_items from public,anon,authenticated;
create trigger immutable_retro_proof before update or delete on mobile_private.retro_proofs
 for each row execute function mobile_private.protect_accounting_record();
create trigger immutable_retro_proof_item before update or delete on mobile_private.retro_proof_items
 for each row execute function mobile_private.protect_accounting_record();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('retroactive-payment-proofs','retroactive-payment-proofs',false,5242880,
 array['image/jpeg','image/png','image/webp','application/pdf']);

create policy retro_proof_upload_own on storage.objects for insert to authenticated
 with check(bucket_id='retroactive-payment-proofs'
 and split_part(name,'/',1)=(select auth.uid())::text and (select mobile_private.valid_session()));
create policy retro_proof_read_own on storage.objects for select to authenticated
 using(bucket_id='retroactive-payment-proofs'
 and split_part(name,'/',1)=(select auth.uid())::text and (select mobile_private.valid_session()));
-- Verified attachments are immutable for signed-in clients, including app admins.
create policy retro_proof_no_client_update on storage.objects as restrictive for update to authenticated
 using(bucket_id<>'retroactive-payment-proofs') with check(bucket_id<>'retroactive-payment-proofs');
create policy retro_proof_no_client_delete on storage.objects as restrictive for delete to authenticated
 using(bucket_id<>'retroactive-payment-proofs');
