import { test, expect, vi, afterEach, beforeEach } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import axios, { AxiosError } from 'axios'
import { useSessionStore } from '../../src/stores/session'
import Profile from '../../src/views/ProfileView.vue'
import Queue from '../../src/views/ToBePackedView.vue'
import Wrapper from '../../src/views/AppWrapper.vue'

const ui = vi.hoisted(() => ({
  push: vi.fn(), on: vi.fn(), off: vi.fn(), start: vi.fn(), finish: vi.fn(),
  create: vi.fn(() => ({})), success: vi.fn(), error: vi.fn(),
}))
vi.mock('../../src/socket', () => ({ default: ui }))
vi.mock('vue-router', () => ({
  useRouter: () => ui, useRoute: () => ({ params: { filename: 'day.log' } }),
  RouterView: { render: () => null }, RouterLink: { render: () => null },
}))
vi.mock('vue-chartjs', () => ({ Line: { render: () => null } }))
vi.mock('naive-ui', () => {
  const component = { inheritAttrs: false, render() { return h('div', this.$slots.default?.()) } }
  const names = 'NDatePicker NSpin NTable NSelect NSwitch NInput NForm NFormItem NRow NCol NButton NModal NAlert NCheckbox NBackTop NImage NDropdown NCard NAvatar NText NDrawer NDrawerContent NConfigProvider NMessageProvider NLoadingBarProvider NDialogProvider NNotificationProvider'.split(' ')
  return { darkTheme: {}, lightTheme: {}, ...Object.fromEntries(names.map(name => [name, component])), useMessage: () => ui, useLoadingBar: () => ui, useNotification: () => ui }
})
let store, pinia, get, post, app, root
const user = { login: 'test', firstName: 'Ada', lastName: 'Lab', permissionLevel: ['admin'] }
const success = (data, status = 200) => ({ status, data })
const failure = status => new AxiosError('Test', 'ERR_BAD_REQUEST', {}, {}, { status, data: { message: 'Test' } })
const flush = async () => { await nextTick(); await new Promise(resolve => setImmediate(resolve)); await nextTick() }
const form = errors => ({ validate: cb => cb(errors) })
const last = () => ui.create.mock.results.at(-1).value
function mount(component) {
  app = createApp(component).use(pinia)
  app.component('RouterLink', { render: () => null })
  root = document.createElement('div')
  app.mount(root)
  return app._instance.setupState
}
beforeEach(() => {
  vi.clearAllMocks()
  pinia = createPinia()
  setActivePinia(pinia)
  store = useSessionStore()
  store.session = { user: { ...user }, sudoModeExpires: null }
  store.sessionLoaded = true
  get = vi.spyOn(axios, 'get')
  post = vi.spyOn(axios, 'post')
  vi.spyOn(console, 'log').mockImplementation(() => {})
})
afterEach(() => {
  app?.unmount()
  app = undefined
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const row = { baselinkerID: 'A', carrierCode: 'dpd', createdAt: '2026-03-29T08:00:00Z' }
function respond(data) {
  get.mockImplementation(async url => url === '/packing/remaining'
    ? success({ count: data.length, data })
    : success({ packedOrdersForSelectedTimePeriodAndWorker: 2 }))
}

test('I-UI: po opróżnieniu kolejki znika ostatni wiersz i filtr przewoźnika', async () => {
  respond([row])
  const vm = mount(Queue)
  await flush()
  expect(vm.tableData).toHaveLength(1)
  respond([])
  await vm.loadData()
  expect(vm.responseData.count).toBe(0)
  expect.soft(vm.tableData ?? []).toHaveLength(0)
  expect.soft(vm.dropdownOptions).toHaveLength(0)
})
test('I-UI: pusta kolejka magazynu z wpisem null usuwa poprzednią paczkę', async () => {
  store.session.user.permissionLevel = ['warehouse']
  respond([row])
  const vm = mount(Queue)
  await flush()
  get.mockResolvedValueOnce(success({ count: 0, data: [null] }))
  await vm.loadData()
  expect(vm.tableData).toEqual([])
  expect(vm.availableCarriers).toEqual([])
})
test('I-UI: późna odpowiedź odświeżenia nie przywraca już zdjętej paczki', async () => {
  const wait = Promise.withResolvers()
  respond([{ ...row, baselinkerID: 'B' }])
  get.mockImplementationOnce(() => wait.promise)
  const vm = mount(Queue)
  await flush()
  await vm.loadData()
  expect(vm.tableData[0].baselinkerID).toBe('B')
  wait.resolve(success({ count: 1, data: [row] }))
  await flush()
  expect(vm.tableData[0].baselinkerID).toBe('B')
})
test('I-UI: spóźniony błąd nie kończy ładowania nowszego żądania', async () => {
  const older = Promise.withResolvers()
  const newer = Promise.withResolvers()
  respond([row])
  get.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise)
  const vm = mount(Queue)
  const refresh = vm.loadData()
  older.reject(failure(503))
  await flush()
  expect(vm.loadingData).toBe(true)
  expect(ui.create.mock.results[0].value.type).not.toBe('error')
  newer.resolve(success({ count: 1, data: [row] }))
  await refresh
  expect(vm.loadingData).toBe(false)
  expect(vm.tableData).toEqual([row])
})
test('I-UI: starszy wynik statystyk nie nadpisuje aktualnej liczby paczek', async () => {
  const older = Promise.withResolvers()
  respond([row])
  get.mockResolvedValueOnce(success({ count: 1, data: [row] })).mockReturnValueOnce(older.promise)
  const vm = mount(Queue)
  await flush()
  await vm.loadData()
  older.resolve(success({ packedOrdersForSelectedTimePeriodAndWorker: 1 }))
  await flush()
  expect(vm.packedToday).toBe(2)
})
test('I-UI: błąd początkowej kolejki zwalnia wskaźnik i pozwala ponowić pobranie', async () => {
  respond([row])
  get.mockRejectedValueOnce(failure(503))
  const vm = mount(Queue)
  await flush()
  expect(last().type).toBe('error')
  expect.soft(vm.loadingData).toBe(false)
  expect(root.textContent).toContain('Spróbuj ponownie')
  await vm.loadData()
  expect(root.textContent).not.toContain('Spróbuj ponownie')
  expect(vm.tableData[0]).toMatchObject(row)
  expect(vm.packedToday).toBe(2)
})
test('I-UI: brak przewoźnika nie tworzy pustej opcji, zmiana filtra korzysta z pełnego źródła', async () => {
  respond([row, { ...row, baselinkerID: 'B', carrierCode: null }, { ...row, baselinkerID: 'C', carrierCode: 'gls' }])
  const vm = mount(Queue)
  await flush()
  vm.handleCarrierSelect('missing')
  expect(vm.tableData).toHaveLength(0)
  vm.handleCarrierSelect('gls')
  expect(vm.tableData.map(x => x.baselinkerID)).toEqual(['C'])
  expect(vm.dropdownOptions.map(o => o.label)).toEqual(['DPD', 'GLS'])
})
test('I-UI: po wygaśnięciu potwierdzenia nie ma aktywnego trybu zmiany hasła', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-11-01T10:00:00Z'))
  store.session.sudoModeExpires = new Date(Date.now() + 1000)
  const vm = mount(Profile)
  vm.checkSudoMode()
  expect(vm.sudoModeActive).toBe(true)
  vi.setSystemTime(new Date('2026-11-01T10:00:01Z'))
  vm.checkSudoMode()
  expect(vm.sudoModeActive).toBe(false)
})
test('I-UI: odrzucone potwierdzenie uprawnień nie zamyka okna i nie wyświetla sukcesu', async () => {
  const vm = mount(Profile)
  vm.modalActive = true
  vm.model = { password: 'TestOnly1!', rePassword: 'TestOnly1!' }
  vm.newPasswordFormRef = form()
  post.mockRejectedValueOnce(failure(409))
  await vm.handleSubmit()
  await flush()
  expect(ui.error).toHaveBeenCalledOnce()
  expect(ui.success).not.toHaveBeenCalled()
  expect(vm.modalActive).toBe(true)
})
test('I-UI: po zmianie hasła powtórzenie jest ponownie sprawdzane, wadliwy formularz zostaje lokalnie', async () => {
  const vm = mount(Profile)
  vm.model = { password: 'TestOnly1!', rePassword: 'TestOnly2!' }
  vm.rPasswordFormItemRef = { validate: vi.fn() }
  vm.handlePasswordInput()
  expect(vm.rPasswordFormItemRef.validate).toHaveBeenCalledWith({ trigger: 'password-input' })
  expect(vm.validatePasswordSame({}, vm.model.rePassword)).toBe(false)
  vm.newPasswordFormRef = form([{ message: 'invalid' }])
  await vm.handleSubmit()
  await flush()
  expect(post).not.toHaveBeenCalled()
})
test('I-UI: przedwczesne opuszczenie strony usuwa oczekującą subskrypcję', async () => {
  vi.useFakeTimers()
  store.session.user.permissionLevel = ['warehouse']
  mount(Wrapper)
  app.unmount()
  app = undefined
  await vi.advanceTimersByTimeAsync(2200)
  expect(ui.on).not.toHaveBeenCalled()
})
test('I-UI: sklep otrzymuje powiadomienia o zamówieniach i odłącza nasłuchiwanie po zamknięciu', async () => {
  vi.useFakeTimers()
  store.session.user.permissionLevel = ['shop']
  mount(Wrapper)
  await vi.advanceTimersByTimeAsync(2200)
  expect(ui.on).toHaveBeenCalledExactlyOnceWith('newOrder', expect.any(Function))
  const notify = ui.on.mock.calls[0][1]
  app.unmount()
  app = undefined
  expect(ui.off).toHaveBeenCalledWith('newOrder', notify)
})
