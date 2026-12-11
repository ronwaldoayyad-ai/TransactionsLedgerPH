import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { displayRecordReference } from '../../src/lib/displayRecordReference.js'

test('existing records get matching display references in both frontends', () => {
  const source = readFileSync('public/v41224-credit-activity.js', 'utf8')
  const borrowerFormat = runInNewContext(source.split('// Credit activity')[0] + '\ndisplayRecordReference')
  const uuid = 'fe97714e-246d-4e7b-94db-50764a488df0'
  for (const format of [displayRecordReference, borrowerFormat]) {
    assert.equal(format('CREDIT-' + uuid), 'CREDIT-4A488DF0')
    assert.equal(format('REV-' + uuid), 'REV-4A488DF0')
    assert.equal(format(uuid, 'LOAN'), 'LOAN-4A488DF0')
    assert.equal(format(uuid), uuid)
    assert.equal(format('FSX-10082026013540'), 'FSX-10082026013540')
    assert.equal(format('INV-2026-0001'), 'INV-2026-0001')
  }
})
