import { test, expect, beforeEach, afterEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import axios from 'axios'
import { useSessionStore } from '../../src/stores/session'
import { useUtilsStore, NavigationStatus } from '../../src/stores/utils'
import { noSpaces } from '../../src/helpers'
beforeEach(() => setActivePinia(createPinia()))
afterEach(() => vi.restoreAllMocks())
function signIn(permissionLevel, department = null) {
  const store = useSessionStore()
  store.session = { user: { permissionLevel, department } }
  store.sessionLoaded = true
  return store
}

test('J: role flags are reactive when a shop session becomes an admin session', () => {
  const session = signIn(['shop'])
  expect([session.isAdmin, session.isShop, session.isWarehouse]).toEqual([false, true, true])
  session.session.user.permissionLevel = ['admin']
  expect([session.isAdmin, session.isShop, session.isWarehouse]).toEqual([true, false, false])
})

test('J: failed refresh after a signed-in session must not keep stale privileges', async () => {
  const session = signIn(['admin'])
  vi.spyOn(axios, 'get').mockRejectedValue({ response: { status: 401 } })
  await session.fetchSession()
  expect(session.sessionLoaded).toBe(false)
  expect(session.isAdmin).toBe(false)
})

test('J: empty navigation state transitions to pending, failed and successful', () => {
  const utils = useUtilsStore()
  expect(utils.navigationStatus).toBeNull()
  for (const value of [NavigationStatus.inProgress, NavigationStatus.failed, NavigationStatus.success]) {
    utils.setNavigationStatus(value)
    expect(utils.navigationStatus).toBe(value)
  }
})

test('J: names with spaces rejected while separators are retained', () => {
  expect(noSpaces('AB-12')).toBe(true)
  expect(noSpaces('AB 12')).toBe(false)
})
