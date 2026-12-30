import { test, expect, beforeEach, afterEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import axios from 'axios'
import { useSessionStore } from '../../src/stores/session'
import { useUtilsStore, NavigationStatus } from '../../src/stores/utils'
import router from '../../src/router'

// Use the real router and guards; avoid view side effects in this suite.
for (const record of router.getRoutes()) record.components.default = { template: '<div />' }
beforeEach(() => setActivePinia(createPinia()))
afterEach(() => vi.restoreAllMocks())
function signIn(permissionLevel, department = null) {
  const store = useSessionStore()
  store.session = { user: { permissionLevel, department } }
  store.sessionLoaded = true
  return store
}
test('I-UI: guest session restored once, protected profile redirects to login', async () => {
  const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: { currentSession: null } })
  await router.push('/profile')
  expect(router.currentRoute.value.name).toBe('Login')
  expect(get).toHaveBeenCalledExactlyOnceWith('/users/me')
})
test('I-UI: signed-in user leaves registration for home', async () => {
  signIn([])
  await router.push('/sign-up')
  expect(router.currentRoute.value.name).toBe('Home')
})
test('I-UI: department worker goes home instead of opening statistics', async () => {
  signIn([], 'production')
  for (const path of ['/statistics', '/admin-statistics']) {
    await router.push(path)
    expect(router.currentRoute.value.name).toBe('Home')
  }
})
test('I-UI: warehouse gets extended statistics and packing queue', async () => {
  signIn(['warehouse'])
  await router.push('/statistics')
  expect(router.currentRoute.value.name).toBe('AdminStatistics')
  await router.push('/to-pack')
  expect(router.currentRoute.value.name).toBe('ToPack')
  expect(useUtilsStore().navigationStatus).toBe(NavigationStatus.success)
})
test('I-UI: regular user cannot use packing queue or admin statistics', async () => {
  signIn([])
  await router.push('/')
  await router.push('/to-pack')
  expect(router.currentRoute.value.name).toBe('Home')
  await router.push('/admin-statistics')
  expect(router.currentRoute.value.name).toBe('Statistics')
})
test('I-UI: logs require administrator rights and preserve filename', async () => {
  signIn(['warehouse'])
  await router.push('/logs/day.txt')
  expect(router.currentRoute.value.name).toBe('Home')
  signIn(['admin'])
  await router.push('/logs/day.txt')
  expect(router.currentRoute.value.params.filename).toBe('day.txt')
})
