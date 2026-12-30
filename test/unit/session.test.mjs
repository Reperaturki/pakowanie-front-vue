import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { createPinia, setActivePinia } from 'pinia';
import axios from 'axios';
import { useSessionStore } from '../../src/stores/session.ts';

test('GET /users/me restores warehouse and shop permissions', async () => {
  setActivePinia(createPinia());
  const store = useSessionStore();
  assert.equal(store.isAuthenticated, false);
  vi.spyOn(axios, 'get').mockImplementation(async (url) => {
    assert.equal(url, '/users/me');
    return { data: { currentSession: { user: { permissionLevel: ['shop'] } } } };
  });
  await store.fetchSession();
  assert.equal(store.sessionLoaded, true);
  assert.equal(store.isShop, true);
  assert.equal(store.isWarehouse, true);
  assert.equal(store.isAdmin, false);
});

test('a failed session request keeps a visitor signed out', async () => {
  setActivePinia(createPinia());
  vi.spyOn(axios, 'get').mockImplementation(async () => { throw new Error('offline'); });
  const store = useSessionStore();
  await store.fetchSession();
  assert.equal(store.sessionLoaded, false);
  assert.equal(store.isAuthenticated, false);
});
