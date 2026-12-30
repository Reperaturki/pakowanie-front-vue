import { test, expect } from 'vitest'
import { data } from '../fixtures/session.mjs'
import axios from 'axios'
const baseURL = 'http://127.0.0.1:4000'
function session(http) {
  let cookie
  http.defaults.baseURL = baseURL
  http.defaults.timeout = 10000
  http.interceptors.request.use(config => {
    if (cookie) config.headers.set('Cookie', cookie)
    return config
  })
  http.interceptors.response.use(response => {
    const set = response.headers['set-cookie']?.[0]
    if (set) cookie = set.split(';')[0]
    return response
  })
  return http
}
import { createPinia, setActivePinia } from 'pinia'
import { useSessionStore } from '../../src/stores/session'
import { io } from 'socket.io-client'
import { once } from 'node:events'
session(axios)
async function login(role) {
  const result = await axios.post('/auth/login', { login: data[role], password: data.password, rememberMe: false })
  expect(result.data.user.user.login).toBe(data[role])
  setActivePinia(createPinia())
  const store = useSessionStore()
  await store.fetchSession()
  return store
}
test('PAIR: guest cannot restore session', async () => {
  setActivePinia(createPinia())
  const store = useSessionStore()
  await store.fetchSession()
  expect(store.isAuthenticated).toBe(false)
  expect(store.sessionLoaded).toBe(false)
})
test('PAIR: regular session cannot see warehouse queue', async () => {
  const store = await login('user')
  expect(store.isAuthenticated).toBe(true)
  expect(store.isWarehouse).toBe(false)
  await expect(axios.get('/packing/remaining')).rejects.toMatchObject({ response: { status: 403 } })
  await axios.post('/auth/logout')
})
test('PAIR: admin gets order list with a matching count', async () => {
  const store = await login('admin')
  expect(store.isAdmin).toBe(true)
  const result = await axios.get('/packing/remaining')
  expect(result.data.count).toBe(result.data.data.length)
  expect(result.data.data.map(o => o.baselinkerID)).toContain(data.order)
  await axios.post('/auth/logout')
})
test('PAIR: signed-out warehouse store must drop cached rights after refresh', async () => {
  const store = await login('warehouse')
  expect(store.isWarehouse).toBe(true)
  await axios.post('/auth/logout')
  await store.fetchSession()
  expect(store.sessionLoaded).toBe(false)
  expect(store.isWarehouse).toBe(false)
})
test('API: missing and unknown packing IDs produce different errors', async () => {
  await expect(axios.head('/packing/start')).rejects.toMatchObject({ response: { status: 422 } })
  await expect(axios.head('/packing/start', { params: { zamowienie: 'no-such-order' } })).rejects.toMatchObject({ response: { status: 404 } })
})
test('API: starting an order emits the real Socket.IO event', async () => {
  const socket = io(baseURL, { transports: ['websocket'], reconnection: false })
  try {
    await once(socket, 'connect', { signal: AbortSignal.timeout(4000) })
    const event = once(socket, 'orderPacked', { signal: AbortSignal.timeout(4000) })
    const [response, args] = await Promise.all([axios.head('/packing/start', { params: { zamowienie: data.order } }), event])
    expect(response.status).toBe(200)
    expect(args).toEqual([])
  } finally { socket.close() }
})
