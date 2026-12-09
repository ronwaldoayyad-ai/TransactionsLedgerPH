import {test} from 'node:test'
import assert from 'node:assert/strict'
import {receiptTimestamp,validReceiptTimestamp} from '../../src/lib/retroProofOcr.js'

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
