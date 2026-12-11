import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

test('post-login navigation fetches a fresh document once and removes only its marker', () => {
  const replacements = []
  const state = { key: 'router' }
  const window = {
    location: {
      href: 'https://loanledger.example/portal?view=dashboard#balance',
      replace: href => replacements.push(href),
    },
    history: {
      state,
      replaceState: (current, title, href) => {
        assert.equal(current, state)
        replacements.push(href)
      },
    },
  }
  const source = readFileSync('src/lib/loginRefresh.js', 'utf8').replaceAll('export function', 'function')
  const scope = { window, URL, crypto: { randomUUID: () => 'fixture-nonce' } }
  runInNewContext(source + '\nrefreshAfterLogin(); refreshAfterLogin();', scope)
  assert.deepEqual(replacements, ['https://loanledger.example/portal?view=dashboard&_loginRefresh=fixture-nonce#balance'])

  window.location.href = replacements[0]
  runInNewContext(source + '\nrefreshAfterLogin(); clearLoginRefreshMarker();', { ...scope })
  assert.equal(replacements.length, 2)
  assert.equal(replacements[1], 'https://loanledger.example/portal?view=dashboard#balance')
})
