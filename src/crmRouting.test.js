import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { getLegacyCrmRedirect, isCrmHost } from './crmRouting.js'

test('redirects old admin links only when the CRM subdomain is enabled', () => {
  const oldLink = new URL('https://shayyangarments.com/#admin')
  assert.equal(getLegacyCrmRedirect(oldLink, true), 'https://crm.shayyangarments.com/#admin')
  assert.equal(getLegacyCrmRedirect(oldLink, false), null)
  assert.equal(getLegacyCrmRedirect(new URL('https://www.shayyangarments.com/#admin'), true), 'https://crm.shayyangarments.com/#admin')
})

test('leaves recovery links, other routes, and other hosts untouched', () => {
  assert.equal(getLegacyCrmRedirect(new URL('https://shayyangarments.com/#admin-reset'), true), null)
  assert.equal(getLegacyCrmRedirect(new URL('https://shayyangarments.com/#access_token=secret&type=recovery'), true), null)
  assert.equal(getLegacyCrmRedirect(new URL('https://shayyangarments.com/#admin?access_token=secret&type=recovery'), true), null)
  assert.equal(getLegacyCrmRedirect(new URL('https://shayyangarments.com/#home'), true), null)
  assert.equal(getLegacyCrmRedirect(new URL('http://localhost:5173/#admin'), true), null)
  assert.equal(isCrmHost('crm.shayyangarments.com'), true)
  assert.equal(isCrmHost('shayyangarments.com'), false)
})
