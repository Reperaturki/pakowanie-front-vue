<script setup lang="ts">
import axios, { AxiosError } from 'axios';
import {
  useMessage,
  NDatePicker,
  NSpin,
  NTable,
  NSelect,
  NSwitch,
} from 'naive-ui';
import { ref, onMounted, watch, onBeforeUnmount, computed } from 'vue';
import moment from 'moment';
import type { User } from './StatisticsView.vue';
import { Line } from 'vue-chartjs';
import {
  Chart as ChartJS,
  Title,
  Tooltip,
  Legend,
  PointElement,
  LineElement,
  CategoryScale,
  LinearScale,
} from 'chart.js';
import { useWindowSize } from '@vueuse/core';

const { width } = useWindowSize();
let intervalId: ReturnType<typeof setInterval> | undefined;

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
);

interface ResponseDataModelForAdmin {
  data: DataArrayForAdmin[];
  packedOrdersAtAllTimes: number;
  packedOrdersAtAllTimesForSelectedWorker: number;
  packedOrdersForSelectedTimePeriodAndWorker: number;
}

interface DataArrayForAdmin {
  baselinkerID: string;
  createdAt: string;
  updatedAt: string;
  user: User | null;
}

interface TimeOrders {
  [key: string]: number;
}

interface EmployeeOrders {
  [employee: string]: TimeOrders;
}

interface ChartDataset {
  label: string;
  backgroundColor: string;
  color: string;
  borderColor: string;
  data: number[];
}

interface ChartData {
  labels: string[];
  datasets: ChartDataset[];
}

const message = useMessage();

const workersOptions = computed(() => {
  const options = [
    {
      label: 'Wszyscy',
      value: 'everyone',
    },
  ];

  if (!responseData.value?.data) return options;

  const usersMap = new Map<string, string>();

  responseData.value.data.forEach((item) => {
    if (!item.user) return;

    const fullName = `${item.user.firstName} ${item.user.lastName}`;

    usersMap.set(item.user.login, fullName);
  });

  for (const [login, fullName] of usersMap) {
    options.push({
      label: fullName,
      value: login,
    });
  }

  return options;
});

const isSplitSwitchDisabled = computed(() => {
  return selectedWorker.value !== 'everyone';
});

const selectedWorker = ref('everyone');

const loadingData = ref<boolean>(true);

const responseData = ref<null | ResponseDataModelForAdmin>(null);

const chartSelected = ref<boolean>(false);
const splitChartPerWorker = ref<boolean>(false);

const dateRange = ref<[number, number]>([
  moment().valueOf(),
  moment().valueOf(),
]);

onMounted(async () => {
  loadData();
  intervalId = setInterval(() => {
    loadData();
  }, 300000);
});

onBeforeUnmount(() => {
  if (intervalId) {
    clearInterval(intervalId);
  }
});

watch(dateRange, (newRange, oldRange) => {
  if (newRange[0] !== oldRange[0] || newRange[1] !== oldRange[1]) {
    loadData();
  }
});

const packedOrdersCount = ref<TimeOrders>({});
const packedOrdersCountSplittedByWorker = ref<EmployeeOrders>({});

const chartData = ref<ChartData>({
  labels: [],
  datasets: [],
});

const loadData = async () => {
  const loadingMessage = message.create('Ładowanie danych', {
    type: 'loading',
  });

  try {
    const startDate = moment(dateRange.value[0]).format('YYYY-MM-DD');
    const endDate = moment(dateRange.value[1]).format('YYYY-MM-DD');

    const params: any = {
      startDate,
      endDate,
    };

    if (selectedWorker.value !== 'everyone')
      params.worker = selectedWorker.value;

    const response = await axios.get('packing/for-admin', {
      params,
    });

    if (response.status === 200) {
      responseData.value = response.data;
      loadingData.value = false;
      countPackedOrders();
      updateChartData(!splitChartPerWorker.value ? 'time' : 'employee');
      loadingMessage.type = 'success';
      loadingMessage.content = 'Załadowano dane!';
    }
  } catch (e) {
    if (e instanceof AxiosError) {
      loadingMessage.type = 'error';
      loadingMessage.content = `Wystąpił błąd: ${e.response?.status}, ${e.response?.data}`;
    } else {
      console.log(e);
      loadingMessage.type = 'error';
      loadingMessage.content =
        'Nie udało się załadować danych, spróbuj ponownie później!';
    }
  }
};

const countPackedOrders = () => {
  const start = moment(dateRange.value[0]);
  const end = moment(dateRange.value[1]);
  const diffDays = end.diff(start, 'days');
  const diffMonth = end.diff(start, 'month');
  const totals: TimeOrders = {};
  const byEmployee: EmployeeOrders = {};
  let firstHour = 6;
  let lastHour = 18;

  let format: string;
  if (diffDays <= 1) {
    format = 'H';
  } else {
    const unit = diffMonth <= 1 ? 'day' : diffMonth <= 12 ? 'month' : 'year';
    format = { day: 'YYYY-MM-DD', month: 'YYYY-MM', year: 'YYYY' }[unit];

    const current = start.clone().startOf(unit);
    while (current <= end) {
      totals[current.format(format)] = 0;
      current.add(1, unit);
    }
  }

  for (const order of responseData.value?.data ?? []) {
    const packedAt = moment(order.updatedAt);
    if (!packedAt.isValid()) continue;

    const slot = packedAt.format(format);
    if (format === 'H') {
      firstHour = Math.min(firstHour, packedAt.hour());
      lastHour = Math.max(lastHour, packedAt.hour());
    }

    totals[slot] = (totals[slot] ?? 0) + 1;
    if (!order.user) continue;

    const fullName = `${order.user.firstName} ${order.user.lastName}`;
    const employee = (byEmployee[fullName] ??= {});
    employee[slot] = (employee[slot] ?? 0) + 1;
  }

  if (format === 'H') {
    for (let hour = firstHour; hour <= lastHour; hour++) {
      totals[hour] ??= 0;
    }
  }

  packedOrdersCount.value = totals;
  packedOrdersCountSplittedByWorker.value = byEmployee;
};

const updateChartData = (view: 'employee' | 'time') => {
  const labels = Object.keys(packedOrdersCount.value);
  const datasets: ChartDataset[] = [];

  if (view === 'time') {
    const color = colorFromString('all');
    datasets.push({
      label: 'Wszyscy',
      backgroundColor: color,
      borderColor: color,
      color: colorFromString('sialabala2'),
      data: Object.values(packedOrdersCount.value),
    });
  } else {
    for (const [employee, counts] of Object.entries(
      packedOrdersCountSplittedByWorker.value,
    )) {
      const color = colorFromString(employee);
      datasets.push({
        label: employee,
        backgroundColor: color,
        borderColor: color,
        color: '#fff',
        data: labels.map((slot) => counts[slot] ?? 0),
      });
    }
  }

  chartData.value = { labels, datasets };
};

const colorFromString = (str: string) => {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return `hsl(${Math.abs(hash) % 360}, 70%, 50%)`;
};

const chartOptions = { responsive: true };

watch(workersOptions, (options) => {
  const exists = options.some((o) => o.value === selectedWorker.value);

  if (!exists) {
    selectedWorker.value = 'everyone';
  }
});

watch(selectedWorker, (newWorker) => {
  splitChartPerWorker.value = newWorker !== 'everyone';
});

watch(splitChartPerWorker, (oldValue, newValue) => {
  if (selectedWorker.value !== 'everyone') {
    splitChartPerWorker.value = true;
  }

  if (newValue === false) {
    updateChartData('employee');
  }
  if (newValue === true) {
    updateChartData('time');
  }
});
</script>

<template>
  <div class="statistics-wrapper">
    <div class="date-range-and-worker-selection">
      <h3>Wybierz zakres dat i pracownika</h3>
      <n-date-picker
        :size="width < 720 ? 'small' : 'large'"
        v-model:value="dateRange"
        type="daterange"
      ></n-date-picker>
      <n-select
        :size="width < 720 ? 'small' : 'large'"
        v-model:value="selectedWorker"
        :options="workersOptions"
        filterable
        @update:value="loadData"
      ></n-select>
    </div>
    <div class="data-content-for-admin-wraper">
      <n-spin size="large" :show="loadingData">
        <n-switch v-model:value="chartSelected">
          <template #unchecked> Wykres </template>
          <template #checked> Tabela </template>
        </n-switch>
        <h4 v-if="!responseData && !loadingData">Brak spakowanych paczek</h4>
        <h4 v-if="!responseData && loadingData">
          Ładuję danę o spakowanych paczkach
        </h4>
        <h4 v-if="responseData">
          Łączna liczba spakowanych paczek:
          {{ responseData.packedOrdersAtAllTimes }}
        </h4>
        <h4 v-if="responseData && selectedWorker !== 'everyone'">
          Łączna liczba spakowanych paczek dla wybranego pracownika:
          {{ responseData.packedOrdersAtAllTimesForSelectedWorker }}
        </h4>
        <h4 v-if="responseData">
          Liczba spakowanych paczek przez
          {{
            selectedWorker === 'everyone'
              ? 'wszysktich pracowników'
              : 'wybranego pracownika'
          }}
          w wybranym przedziale czasowym:
          {{ responseData.packedOrdersForSelectedTimePeriodAndWorker }}
        </h4>
        <div class="table-view-wrapper" v-if="!chartSelected">
          <n-table
            striped
            :single-line="false"
            v-if="responseData && responseData.data.length !== 0"
            :size="width < 720 ? 'small' : 'large'"
          >
            <thead>
              <tr>
                <th>Lp.</th>
                <th>Pracownik</th>
                <th>Numer zamówienia</th>
                <th>Data</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(data, index) in responseData!.data">
                <td>{{ index + 1 }}</td>
                <td>
                  {{ data.user ? data.user.firstName : 'Widmo' }}
                  {{ data.user ? data.user.lastName : '' }}
                </td>
                <td>
                  <a
                    v-bind:href="
                      'https://panel-d.baselinker.com/orders.php#order:' +
                      data.baselinkerID
                    "
                    target="_blank"
                  >
                    {{ data.baselinkerID }}
                  </a>
                </td>
                <td>{{ moment(data.updatedAt).format('DD-MM-YYYY') }}</td>
              </tr>
            </tbody>
          </n-table>
          <br />
        </div>
        <div class="chart-view-wrapper" v-if="chartSelected">
          <n-switch
            v-model:value="splitChartPerWorker"
            :disabled="isSplitSwitchDisabled"
          >
            <template #checked>Wykres łączony</template>
            <template #unchecked>Osobne wykresy</template>
          </n-switch>
          <Line
            id="packing-char"
            :key="chartSelected + '-' + splitChartPerWorker"
            :options="chartOptions"
            :data="chartData"
          />
        </div>
        <template #description>Trwa ładowanie danych</template>
      </n-spin>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.statistics-wrapper {
  display: flex;
  flex-direction: column;
  gap: 3rem;
  .date-range-and-worker-selection {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1rem;
  }
  .data-content-for-admin-wraper {
    table {
      tbody {
        tr {
          td {
            text-align: center;
            a {
              text-decoration: none;
              color: rgba(255, 255, 255, 0.87);
              @media (prefers-color-scheme: light) {
                color: #213547;
              }
            }
          }
        }
      }
    }
  }
}
</style>
