# Automatic payment proof approval

A successfully saved, validated borrower proof can post to the selected dues for all borrower accounts. The proof is the basis for automatic approval. The workflow uses no bank or wallet feed.

- The server compares the due date and outstanding balance shown at submission to the current ledger before posting. It applies the outstanding amount to each selected due.
- An excess becomes available account credit. The workflow does not spend existing account credit.
- Underpayments, duplicate references or proof files, and stale or unconfirmed selections stay pending. A lender sees the reason and can review the proof and allocation manually.
- Approval source is recorded on the proof and in the posting audit. The posting actor ID identifies the initiating borrower for automatic postings. The audit records LoanLedger automation as the approver. Prior approvals can have no recorded source.
- Both production web interfaces use verified proof uploads and selected dues. Older clients and lender submissions made on behalf of a borrower retain manual review when they do not provide a verified proof and selected dues.

Deploy the incremental migration with automatic approval disabled. Verify application and database behavior before enabling the singleton setting in `mobile_private.proof_auto_approval_settings`. Set `enabled` to false to suspend future automatic approvals. Existing postings retain their audit history and use the regular reviewed reversal flow if a correction is needed.
