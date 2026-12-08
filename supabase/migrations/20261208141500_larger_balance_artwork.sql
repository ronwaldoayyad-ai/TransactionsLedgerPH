begin;

alter table mobile_private.balance_artwork_assets
  drop constraint balance_artwork_assets_gif_check,
  add constraint balance_artwork_assets_gif_check check (octet_length(gif) between 1 and 13631488);

create table mobile_private.balance_artwork_uploads (
  admin_id uuid primary key references public.profiles(id) on delete cascade,
  upload_id uuid not null,
  gif bytea not null check (octet_length(gif) between 1 and 13631488),
  expires_at timestamptz not null
);

alter table mobile_private.balance_artwork_uploads enable row level security;
revoke all on mobile_private.balance_artwork_uploads from public, anon, authenticated;

commit;
