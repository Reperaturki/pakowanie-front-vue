import { test, expect, vi, afterEach, beforeEach } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import axios, { AxiosError } from 'axios'
import { useSessionStore } from '../../src/stores/session'
import { useUtilsStore, NavigationStatus } from '../../src/stores/utils'
import Root from '../../src/App.vue'
import Login from '../../src/views/LoginView.vue'
import Signup from '../../src/views/SignUpView.vue'
import Profile from '../../src/views/ProfileView.vue'
import Queue from '../../src/views/ToBePackedView.vue'
import Worker from '../../src/views/StatisticsView.vue'
import Admin from '../../src/views/AdminStatisticsView.vue'
import Logs from '../../src/views/LogsView.vue'
import Details from '../../src/views/LogDetailsView.vue'
import Home from '../../src/views/HomeView.vue'
import Wrapper from '../../src/views/AppWrapper.vue'
import Navbar from '../../src/components/navbar.vue'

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
let store, pinia, get, post, head, app, root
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
  head = vi.spyOn(axios, 'head')
  vi.spyOn(console, 'log').mockImplementation(() => {})
})
afterEach(() => {
  app?.unmount()
  app = undefined
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

test('I-UI: warehouse login stores the session and opens packing', async () => {
  const vm = mount(Login)
  vm.formRef = form()
  vm.logInData.login = 'test'
  post.mockResolvedValue(success({ user: { user: { ...user, permissionLevel: ['warehouse'] } } }))
  await vm.login()
  await flush()
  expect(post).toHaveBeenCalledWith('/auth/login', expect.objectContaining({ login: 'test', rememberMe: false }))
  expect(store.isWarehouse).toBe(true)
  expect(ui.push).toHaveBeenCalledWith('/to-pack')
  expect(vm.logginInProgress).toBe(false)
})
test('I-UI: invalid input prevents login and 401 shows an error without routing', async () => {
  const vm = mount(Login)
  vm.formRef = form([{}])
  await vm.login()
  expect(post).not.toHaveBeenCalled()
  vm.formRef = form()
  post.mockRejectedValue(failure(401))
  await vm.login()
  await flush()
  expect(last().type).toBe('error')
  expect(vm.logginInProgress).toBe(false)
  expect(ui.push).not.toHaveBeenCalled()
})
test('I-UI: sign-up enforces password strength, matching fields and names', () => {
  const vm = mount(Signup)
  for (const key of ['login', 'firstName', 'lastName']) {
    const validate = vm.rules[key][0].validator
    expect(validate({}, '')).toBeInstanceOf(Error)
    expect(validate({}, 'Sample')).toBe(true)
  }
  const validate = vm.rules.password[0].validator
  for (const input of ['', 'short', 'ABCDEFGHI1!', 'abcdefghi1!', 'Abcdefgh!', 'Abcdefg1'])
    expect(validate({}, input)).toBeInstanceOf(Error)
  vm.model.password = 'Abcdefg1!'
  expect(validate({}, vm.model.password)).toBe(true)
  expect(vm.validatePasswordStartsWith({}, 'Abc')).toBe(true)
  expect(vm.validatePasswordSame({}, 'Abc')).toBe(false)
})
test('I-UI: registration accepts 201 and directs the user to login', async () => {
  const vm = mount(Signup)
  vm.formRef = form()
  post.mockResolvedValue(success({}, 201))
  await vm.handleSubmit()
  await flush()
  expect(ui.push).toHaveBeenCalledWith('/login')
})
test('I-UI: rejected registration leaves the user on the form', async () => {
  const vm = mount(Signup)
  vm.formRef = form()
  post.mockRejectedValue(failure(422))
  await vm.handleSubmit()
  await flush()
  expect(last().type).toBe('error')
  expect(ui.push).not.toHaveBeenCalled()
})
test('I-UI: profile refuses empty confirmation and clears the previous password after success', async () => {
  const vm = mount(Profile)
  await vm.activateSudoMode()
  expect(post).not.toHaveBeenCalled()
  vm.password = 'test-value'
  post.mockResolvedValue(success({}))
  get.mockResolvedValue(success({ currentSession: { user, sudoModeExpires: new Date(Date.now() + 60000) } }))
  await vm.activateSudoMode()
  expect(vm.sudoModeActive).toBe(true)
  expect(vm.password).toBeNull()
})
test('I-UI: session loss during sudo confirmation clears the password and hides the profile', async () => {
  const vm = mount(Profile)
  vm.password = 'test-value'
  post.mockResolvedValue(success({}))
  get.mockRejectedValue(failure(403))
  await vm.activateSudoMode()
  await flush()
  expect(vm.password).toBeNull()
  expect(vm.sudoModeActive).toBe(false)
  expect(ui.success).not.toHaveBeenCalled()
  expect(root.textContent).toContain('Sesja wygasła')
})
test('I-UI: expired confirmation and invalid password show no success', async () => {
  const vm = mount(Profile)
  vm.checkSudoMode()
  expect(vm.sudoModeActive).toBe(false)
  vm.password = 'invalid'
  post.mockRejectedValue(failure(403))
  await vm.activateSudoMode()
  expect(ui.error).toHaveBeenCalled()
  expect(ui.success).not.toHaveBeenCalled()
})
test('I-UI: password update validates confirmation and clears both fields', async () => {
  const vm = mount(Profile)
  const validate = vm.rules.password[0].validator
  for (const input of ['', 'tiny', 'ABCDEFGHI1!', 'abcdefghi1!', 'Abcdefgh!', 'Abcdefg1'])
    expect(validate({}, input)).toBeInstanceOf(Error)
  const value = 'Example1!'
  vm.model = { password: value, rePassword: value }
  expect(vm.validatePasswordStartsWith({}, 'Ex')).toBe(true)
  expect(vm.validatePasswordSame({}, value)).toBe(true)
  expect(validate({}, value)).toBe(true)
  vm.newPasswordFormRef = form()
  post.mockResolvedValue(success({}))
  await vm.handleSubmit()
  await flush()
  expect(vm.model).toEqual({ password: null, rePassword: null })
  expect(ui.success).toHaveBeenCalled()
})
const rows = ['gls', 'dpd', 'gls', null].map((carrierCode, i) => ({
  baselinkerID: String(100 + i), carrierCode, createdAt: '2026-01-02T08:00:00Z',
  updatedAt: '2026-01-02T08:00:00Z', user: i === 3 ? null : user,
}))
const queue = () => get.mockImplementation(async url => url === '/packing/remaining'
  ? success({ data: rows, count: 4, orderDetails: null })
  : success({ packedOrdersForSelectedTimePeriodAndWorker: 7 }))
test('I-UI: queue deduplicates carriers, filters orders and releases socket handlers', async () => {
  queue()
  const vm = mount(Queue)
  await flush()
  expect(vm.availableCarriers).toEqual(['gls', 'dpd'])
  expect(vm.packedToday).toBe(7)
  vm.handleCarrierSelect('gls')
  expect(vm.tableData.map(x => x.baselinkerID)).toEqual(['100', '102'])
  expect(ui.on).toHaveBeenCalledWith('newOrder', vm.loadData)
  app.unmount()
  app = undefined
  expect(ui.off).toHaveBeenCalledWith('orderPacked', vm.loadData)
})
test('I-UI: delivered order triggers refresh, failure leaves queue unchanged', async () => {
  queue()
  const vm = mount(Queue)
  await flush()
  head.mockResolvedValueOnce(success({})).mockRejectedValueOnce(failure(500))
  await vm.setAsPacked('100')
  await flush()
  expect(get.mock.calls.filter(([url]) => url === '/packing/remaining')).toHaveLength(2)
  await vm.setAsPacked('101')
  expect(last().type).toBe('error')
  expect(get.mock.calls.filter(([url]) => url === '/packing/remaining')).toHaveLength(2)
})
test('I-UI: worker date range changes request parameters, timer stops after unmount', async () => {
  const clear = vi.spyOn(globalThis, 'clearInterval')
  get.mockResolvedValue(success({ data: [], packedOrdersAtAllTimes: 3, packedOrdersFromSelectedRange: 0 }))
  const vm = mount(Worker)
  await flush()
  vm.dateRange = [Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 31)]
  await flush()
  expect(get).toHaveBeenLastCalledWith('/packing/for-worker', { params: { startDate: '2026-01-01', endDate: '2026-01-31' } })
  expect(vm.loadingData).toBe(false)
  app.unmount()
  app = undefined
  expect(clear).toHaveBeenCalled()
})
test('I-UI: admin chart groups by hour, day, month and year without dropping totals', async () => {
  get.mockResolvedValue(success({ data: rows }))
  const vm = mount(Admin)
  await flush()
  for (const [end, key] of [['2026-01-02', '9'], ['2026-01-05', '2026-01-02'], ['2026-04-02', '2026-01'], ['2028-01-02', '2026']]) {
    vm.dateRange = [Date.parse('2026-01-02'), Date.parse(end)]
    await flush()
    expect(vm.packedOrdersCount[key], key).toBe(4)
    vm.updateChartData('employee')
    expect(vm.chartData.datasets).toHaveLength(1)
    expect(vm.chartData.datasets[0].data.reduce((a,b) => a+b, 0)).toBe(3)
  }
})
test('I-UI: worker filter excludes unassigned orders and sends login', async () => {
  get.mockResolvedValue(success({ data: rows }))
  const vm = mount(Admin)
  await flush()
  expect(vm.workersOptions.map(x => x.value)).toEqual(['everyone', 'test'])
  vm.selectedWorker = 'test'
  await nextTick()
  await vm.loadData()
  expect(vm.isSplitSwitchDisabled).toBe(true)
  expect(get.mock.calls.at(-1)[1].params.worker).toBe('test')
})
test('I-UI: failed worker statistics notify the user', async () => {
  get.mockRejectedValue(failure(503))
  mount(Worker)
  await flush()
  expect(last().type).toBe('error')
  expect(last().content).toContain('503')
})
test('I-UI: log list loads names', async () => {
  get.mockResolvedValue(success({ logs: ['day.log'] }))
  const vm = mount(Logs)
  await flush()
  expect(vm.logs).toEqual(['day.log'])
  expect(vm.loadingData).toBe(false)
})
test('I-UI: log details parse severity and retain unstructured lines', async () => {
  get.mockResolvedValue(success({ logs: '2026-12-30 03:00:00 INFO: Ready\n  continuation ' }))
  const vm = mount(Details)
  await flush()
  expect(get).toHaveBeenCalledWith('logs/day.log')
  expect(vm.formattedLogs).toEqual([{ date: '2026-12-30 03:00:00', level: 'INFO', message: 'Ready' }, { date: '', level: 'UNKNOWN', message: 'continuation' }])
})
test('I-UI: monthly home chart keeps all orders', async () => {
  get.mockResolvedValue(success({ data: rows }))
  vi.useFakeTimers()
  const vm = mount(Home)
  await vi.advanceTimersByTimeAsync(1000)
  expect(get.mock.calls[0][0]).toBe('/packing/for-admin')
  expect(vm.countPackedOrders().get('01-2026')).toBe(4)
})
test('I-UI: navbar logout clears session, closes restricted views and navigates home', async () => {
  const vm = mount(Navbar)
  vm.toggleDrawer()
  expect(vm.isDrawerOpen).toBe(true)
  post.mockResolvedValue(success({}))
  await vm.logOut()
  expect(store.isAuthenticated).toBe(false)
  expect(ui.push).toHaveBeenCalledWith('/')
})
test('I-UI: shell reacts to navigation and subscribes to new warehouse orders', async () => {
  vi.useFakeTimers()
  store.session.user.permissionLevel = ['warehouse']
  mount(Wrapper)
  const utils = useUtilsStore()
  utils.setNavigationStatus(NavigationStatus.inProgress)
  await nextTick()
  utils.setNavigationStatus(NavigationStatus.success)
  await nextTick()
  await vi.advanceTimersByTimeAsync(5000)
  expect(ui.start).toHaveBeenCalled()
  expect(ui.finish).toHaveBeenCalled()
  expect(ui.on).toHaveBeenCalledWith('newOrder', expect.any(Function))
})
test('I-UI: ordinary home chart uses the worker API and chronological monthly labels', async () => {
  vi.useFakeTimers()
  store.session.user.permissionLevel = ['user']
  get.mockResolvedValue(success({ data: [
    { updatedAt: '2026-01-03' },
    { updatedAt: '2025-12-03' },
    { updatedAt: '2025-11-03' },
    { updatedAt: '2025-12-17' },
  ] }))
  const vm = mount(Home)
  await vi.advanceTimersByTimeAsync(1000)
  expect(get.mock.calls[0][0]).toBe('/packing/for-worker')
  expect(vm.chartData.labels).toEqual(['11-2025', '12-2025', '01-2026'])
  expect(vm.chartData.datasets[0].data).toEqual([1, 2, 1])
})
test('I-UI: shift totals remain finite for an order after 18:00', async () => {
  get.mockResolvedValue(success({ data: [{ ...rows[0], updatedAt: '2026-01-02T20:00:00Z' }] }))
  const vm = mount(Admin)
  vm.dateRange = [Date.parse('2026-01-02'), Date.parse('2026-01-02')]
  await flush()
  expect(Object.values(vm.packedOrdersCount).reduce((a,b) => a+b, 0)).toBe(1)
  expect(vm.chartData.labels[0]).toBe('6')
  expect(vm.chartData.labels.at(-1)).toBe('21')
  expect(vm.chartData.datasets[0].data.slice(-3)).toEqual([0, 0, 1])
})
test('I-UI: early and late orders extend the same hourly axis for all workers', async () => {
  const early = { ...rows[0], updatedAt: '2026-07-01T04:59:00+02:00' }
  const late = { ...rows[1], user: { ...user, firstName: 'Jan', login: 'jan' }, updatedAt: '2026-07-01T20:15:00+02:00' }
  get.mockResolvedValue(success({ data: [late, early, { ...early, baselinkerID: '200' }] }))
  const vm = mount(Admin)
  vm.dateRange = [Date.parse('2026-07-01'), Date.parse('2026-07-01')]
  await flush()
  const labels = Array.from({ length: 17 }, (_, index) => String(index + 4))
  const gap = Array(15).fill(0)
  expect(vm.chartData.labels).toEqual(labels)
  expect(vm.chartData.datasets[0].data).toEqual([2, ...gap, 1])
  vm.updateChartData('employee')
  expect(vm.chartData.labels).toEqual(labels)
  const series = Object.fromEntries(vm.chartData.datasets.map(({ label, data }) => [label, data]))
  expect(series['Ada Lab']).toEqual([2, ...gap, 0])
  expect(series['Jan Lab']).toEqual([0, ...gap, 1])
})
test('I-UI: hourly range resets to 6–18 after refreshing late or early orders', async () => {
  const early = { ...rows[0], updatedAt: '2026-01-02T00:01:00+01:00' }
  get.mockResolvedValue(success({ data: [early] }))
  const vm = mount(Admin)
  vm.dateRange = [Date.parse('2026-01-02'), Date.parse('2026-01-02')]
  await flush()
  expect(vm.chartData.labels[0]).toBe('0')
  expect(vm.chartData.labels.at(-1)).toBe('18')
  expect(vm.chartData.datasets[0].data[0]).toBe(1)

  const standardHours = Array.from({ length: 13 }, (_, index) => String(index + 6))
  get.mockResolvedValue(success({ data: rows }))
  await vm.loadData()
  expect(vm.chartData.labels).toEqual(standardHours)
  get.mockResolvedValue(success({ data: [] }))
  await vm.loadData()
  expect(vm.chartData.labels).toEqual(standardHours)
  expect(vm.chartData.datasets[0].data).toEqual(Array(13).fill(0))
})
test('I-UI: a 503 from the log API is surfaced', async () => {
  get.mockRejectedValue(failure(503))
  mount(Logs)
  await flush()
  expect(last().type).toBe('error')
})
test('I-UI: invalid confirmation prevents password change', async () => {
  const vm = mount(Profile)
  vm.newPasswordFormRef = form([{}])
  await vm.handleSubmit()
  expect(ui.error).toHaveBeenCalled()
  expect(post).not.toHaveBeenCalled()
})
test('I-UI: root restores session through the provider tree', async () => {
  get.mockResolvedValue(success({ currentSession: { user: { ...user, login: 'restored' } } }))
  mount(Root)
  await flush()
  expect(store.session.user.login).toBe('restored')
  expect(get).toHaveBeenCalledExactlyOnceWith('/users/me')
})
test('I-UI: login fields are required and a department worker goes home', async () => {
  const vm = mount(Login)
  for (const key of ['login', 'password']) {
    const validate = vm.rules[key][0].validator
    expect(validate({}, '')).toBeInstanceOf(Error)
    expect(validate({}, 'value')).toBe(true)
  }
  vm.formRef = form()
  post.mockResolvedValue(success({ user: { user: { ...user, department: 'A', permissionLevel: ['user'] } } }))
  await vm.login()
  await flush()
  expect(ui.push).toHaveBeenCalledWith('/')
})
test.each([
  ['user', '/statistics'],
  ['admin', '/admin-statistics'],
  ['shop', '/to-pack'],
])('I-UI: login routes %s to %s', async (role, path) => {
  const vm = mount(Login)
  vm.formRef = form()
  post.mockResolvedValue(success({ user: { user: { ...user, permissionLevel: [role] } } }))
  await vm.login()
  await flush()
  expect(ui.push).toHaveBeenCalledWith(path)
})
test('I-UI: navbar renders identity; failed logout preserves current session', async () => {
  post.mockRejectedValue(failure(500))
  const vm = mount(Navbar)
  const info = vm.renderProfileInfo().children.map(line => line.children.default())
  expect(info[0]).toContain('Ada Lab')
  expect(info[1]).toContain('test')
  vm.handleSelect('edit-profile')
  expect(ui.push).toHaveBeenCalledWith('/profile')
  vm.handleSelect('logout')
  await flush()
  expect(ui.error).toHaveBeenCalled()
  expect(store.isAuthenticated).toBe(true)
})
function pretendAudio() {
  const played = vi.fn()
  vi.stubGlobal('Audio', class { play = played })
  return played
}
test('I-UI: notification leads to packing; teardown removes warehouse handler', async () => {
  vi.useFakeTimers()
  const played = pretendAudio()
  store.session.user.permissionLevel = ['warehouse']
  mount(Wrapper)
  await vi.advanceTimersByTimeAsync(2100)
  const notify = ui.on.mock.calls.find(([key]) => key === 'newOrder')[1]
  const destroy = vi.fn()
  ui.create.mockReturnValueOnce({ destroy })
  notify()
  expect(played).toHaveBeenCalledOnce()
  ui.create.mock.calls.at(-1)[0].action().props.onClick()
  expect(ui.push).toHaveBeenCalledWith('/to-pack')
  expect(destroy).toHaveBeenCalledOnce()
  app.unmount()
  app = undefined
  expect(ui.off).toHaveBeenCalledWith('newOrder', notify)
})
test('I-UI: failed second query reports incomplete packing dashboard', async () => {
  get.mockResolvedValueOnce(success({ data: [], count: 0 })).mockRejectedValueOnce(failure(503))
  mount(Queue)
  await flush()
  expect(last().type).toBe('error')
  expect(last().content).toContain('503')
})
