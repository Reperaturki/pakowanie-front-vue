import { test } from 'vitest'
import assert from 'node:assert/strict'
import { page, data, login, visit } from '../helpers/browser.mjs'
test('E2E: guest profile leads to login', async () => {
  await visit('/profile')
  await page.waitForURL(/\/login/)
  await page.getByPlaceholder('Login baselinker').waitFor()
})
test('E2E: wrong password leaves session unauthenticated', () => login('user', false))
test('E2E: worker session survives profile reload', async () => {
  await login('user')
  await visit('/profile')
  await page.getByRole('heading', { name: /Witaj, Test/ }).waitFor()
  const me = await page.request.get('/users/me')
  assert.equal((await me.json()).currentSession.user.login, data.user)
})
test('E2E: non-admin routed away from logs', async () => {
  await login('user')
  await visit('/logs')
  await page.waitForURL(u => u.pathname === '/')
  const logs = await page.request.get('/logs')
  assert.equal(logs.status(), 403)
})
test('E2E: warehouse opens queue and protected profile', async () => {
  await login('warehouse')
  await page.waitForURL(/\/to-pack/)
  await page.locator('h1').first().waitFor()
  await visit('/profile')
  await page.getByRole('heading', { name: /Witaj, Test/ }).waitFor()
})
