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

test.each([401, 403])('J: session refresh returning %i removes stale privileges', async status => {
  const session = signIn(['admin', 'shop'], 'A')
  vi.spyOn(axios, 'get').mockRejectedValue({ response: { status } })
  await session.fetchSession()
  expect(session.sessionLoaded).toBe(false)
  expect(session.isAuthenticated).toBe(false)
  expect(session.isAdmin).toBe(false)
  expect(session.isWarehouse).toBe(false)
  expect(session.isShop).toBe(false)
  expect(session.isProduction).toBeFalsy()
})

test('J: a network interruption allows another refresh without signing out', async () => {
  const session = signIn(['user'])
  vi.spyOn(axios, 'get').mockRejectedValueOnce(Error('offline'))
    .mockResolvedValueOnce({ data: { currentSession: null } })
  await session.fetchSession()
  expect(session.sessionLoaded).toBe(false)
  expect(session.isAuthenticated).toBe(true)
  await session.fetchSession()
  expect(session.sessionLoaded).toBe(true)
  expect(session.isAuthenticated).toBe(false)
})

test('J: a delayed response cannot restore an expired session', async () => {
  const session = signIn(['admin'])
  const previous = session.session
  const older = Promise.withResolvers()
  vi.spyOn(axios, 'get').mockReturnValueOnce(older.promise)
    .mockRejectedValueOnce({ response: { status: 403 } })
  const pending = session.fetchSession()
  await session.fetchSession()
  older.resolve({ data: { currentSession: previous } })
  await pending
  expect(session.isAuthenticated).toBe(false)
  expect(session.sessionLoaded).toBe(false)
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
