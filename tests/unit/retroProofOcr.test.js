import {test} from 'node:test'
import assert from 'node:assert/strict'
import {receiptTimestamp,validReceiptTimestamp,receiptDetails,receiptTimeOnly} from '../../src/lib/retroProofOcr.js'

test('receipt text preserves the printed date and converts 12-hour time',()=>{
 assert.equal(receiptTimestamp('Transaction date: Nov 30, 2026 at 9:07:15 PM'),'2026-11-30T21:07:15')
 assert.equal(receiptTimestamp('2026-11-30\n12:01 AM'),'2026-11-30T00:01')
 assert.equal(receiptTimestamp('11/30/2026 14:03'),'2026-11-30T14:03')
})

test('ambiguous, missing and invalid receipt dates require manual transcription',()=>{
 assert.equal(receiptTimestamp('11/12/2026 16:00'),'')
 assert.equal(receiptTimestamp('Nov 30, 2026'),'')
 assert.equal(receiptTimestamp('2026-11-30 11:00\n2026-12-01 00:00'),'')
 assert.equal(validReceiptTimestamp('2026-02-30T18:00'),false)
 assert.equal(validReceiptTimestamp('2026-11-30T24:00'),false)
})

test('legacy transfer slips recognize time-first, labelled time and known numeric date formats',()=>{
 assert.equal(receiptTimestamp('Transfer completed: 3:42 p.m. · 22 Oct 2026'),'2026-10-22T15:42')
 assert.equal(receiptTimestamp('Payment date: 10/01/2026   Time: 5:14 AM','2026-10-01'),'2026-10-01T05:14')
 assert.equal(receiptTimestamp('Printed Oct 23, 2026 12:01 AM\nTransfer on Oct 22, 2026 09:20 AM'),'2026-10-22T09:20')
 assert.equal(receiptTimeOnly('Payment time: 8:34 P.M.'),'20:34')
 assert.equal(receiptTimeOnly('Page printed at 8:34 PM'),'')
})
test('classifies completed proof separately from failures, bills and unreadable files',()=>{
 assert.equal(receiptDetails('Money sent\nAug 27, 2026 11:19 AM\nAmount sent: PHP 52,918.00\nReference no. TEST-12345').classification,'receipt')
 assert.equal(receiptDetails('Funds transfer\nStatus Pending\nTransfer amount: PHP 1,500.00').classification,'invalid')
 assert.equal(receiptDetails('Tax invoice\nInvoice total PHP 1,500.00').classification,'invalid')
 assert.equal(receiptDetails('No readable fields').classification,'inconclusive')
})

test('BPI confirmation slips retain printed seconds after a semicolon',()=>{
 const sample='Transfer successful!\nThursday, Oct 22 2026; 07:44:50 PM (GMT +8)\nConfirmation No. SAMPLE-48012\nTransfer amount PHP 111,967.00'
 const result=receiptDetails(sample)
 assert.equal(result.timestamp,'2026-10-22T19:44:50')
 assert.equal(result.reference,'SAMPLE-48012')
 assert.equal(result.classification,'receipt')
})
