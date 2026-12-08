begin;

create table mobile_private.balance_artwork_assets (
  id uuid primary key default gen_random_uuid(),
  gif bytea not null check (octet_length(gif) between 1 and 1572864),
  color text not null check (color ~ '^#[0-9a-f]{6}$'),
  filename text not null check (char_length(filename) between 1 and 120)
);

create table mobile_private.balance_artwork_assignments (
  scope text not null check (scope in ('current','next')),
  borrower_id uuid references public.profiles(id) on delete cascade,
  asset_id uuid not null references mobile_private.balance_artwork_assets(id),
  unique nulls not distinct (scope, borrower_id)
);

create index balance_artwork_assignments_asset_idx on mobile_private.balance_artwork_assignments(asset_id);
create index balance_artwork_assignments_borrower_idx on mobile_private.balance_artwork_assignments(borrower_id);

alter table mobile_private.balance_artwork_assets enable row level security;
alter table mobile_private.balance_artwork_assignments enable row level security;
revoke all on mobile_private.balance_artwork_assets, mobile_private.balance_artwork_assignments from public, anon, authenticated;

commit;
