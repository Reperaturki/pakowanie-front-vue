// @vitest-environment node
import { test, expect } from 'vitest'
import config from '../../vite.config'
test('J: Vite proxy strips only leading API prefix for requests and sockets', () => {
  const proxy = config.server.proxy['/api']
  expect(proxy.ws).toBe(true)
  expect(proxy.secure).toBe(true)
  expect(proxy.rewrite('/api/users/me')).toBe('/users/me')
  expect(proxy.rewrite('/path/api/next')).toBe('/path/api/next')
})
