alter table mobile_private.retro_proofs
 add column receipt_details jsonb check (receipt_details is null or jsonb_typeof(receipt_details) = 'object');
