-- Store the result of an offline receipt read separately from approval and ledger dates.
alter table public.payments
  add column if not exists receipt_transaction_at timestamp without time zone,
  add column if not exists receipt_transaction_time time without time zone,
  add column if not exists receipt_scanned_at timestamp with time zone;

create or replace function mobile_private.guard_payment_receipt_scan() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user not in ('postgres', 'service_role') then
    if tg_op = 'INSERT' then
      if num_nonnulls(new.receipt_transaction_at, new.receipt_transaction_time, new.receipt_scanned_at) <> 0 then
        raise exception 'Receipt scan metadata is maintained by the service' using errcode = '42501';
      end if;
    elsif (new.receipt_transaction_at, new.receipt_transaction_time, new.receipt_scanned_at)
      is distinct from (old.receipt_transaction_at, old.receipt_transaction_time, old.receipt_scanned_at) then
      raise exception 'Receipt scan metadata is maintained by the service' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function mobile_private.guard_payment_receipt_scan() from public;
drop trigger if exists payment_receipt_scan_guard on public.payments;
create trigger payment_receipt_scan_guard
before insert or update of receipt_transaction_at, receipt_transaction_time, receipt_scanned_at
on public.payments for each row execute function mobile_private.guard_payment_receipt_scan();
