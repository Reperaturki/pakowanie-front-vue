<script setup lang="ts">
import axios, { AxiosError } from 'axios';
import {
  useMessage,
  NDatePicker,
  NSpin,
  NTable,
  NSelect,
  NSwitch,
  NPagination,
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
import { useWindowSize, usePreferredColorScheme } from '@vueuse/core';

const { width } = useWindowSize();
let intervalId: ReturnType<typeof setInterval> | undefined;

const preferedColorScheme = usePreferredColorScheme();

const backgroundColor =
  preferedColorScheme.value === 'light' ? '#FFFFFF' : '#242424';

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
  user: User;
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

const packedOrdersCount = ref();

const packedOrdersCountSplittedByWorker = ref();

let usedColors: string[] = [];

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
      packedOrdersCount.value = countPackedOrders();
      packedOrdersCountSplittedByWorker.value = countPackedOrdersByEmployee();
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

  const sortedTimes: { [key: string]: number } = {};

  let format: string;
  if (diffDays <= 1) {
    format = 'H';

    for (let i = 5; i < 18; i++) {
      sortedTimes[i + 1] = 0;
    }
  } else if (diffMonth <= 1) {
    format = 'YYYY-MM-DD';

    let current = moment(start);

    while (current <= moment(end)) {
      sortedTimes[moment(current).format('YYYY-MM-DD')] = 0;
      current.add(1, 'day');
    }
  } else if (diffMonth <= 12) {
    format = 'YYYY-MM';

    let current = moment(start);

    while (current <= moment(end)) {
      sortedTimes[moment(current).format('YYYY-MM')] = 0;
      current.add(1, 'month');
    }
  } else {
    format = 'YYYY';

    let current = moment(start);

    while (current <= moment(end)) {
      sortedTimes[moment(current).format('YYYY')] = 0;
      current.add(1, 'year');
    }
  }

  for (const key in responseData.value?.data) {
    const currentDateOrTime = moment(
      //@ts-expect-error
      responseData.value?.data[key].updatedAt,
    ).format(format);

    sortedTimes[currentDateOrTime]++;
  }

  return sortedTimes;
};

const countPackedOrdersByEmployee = () => {
  const start = moment(dateRange.value[0]);
  const end = moment(dateRange.value[1]);
  const diffDays = end.diff(start, 'days');
  const diffMonth = end.diff(start, 'month');

  if (!responseData.value?.data) return {};

  // 🔥 dynamiczni pracownicy tylko z aktualnych danych
  const employeeOrders: EmployeeOrders = {};

  responseData.value.data.forEach((order) => {
    if (!order.user) return;
    const fullName = `${order.user.firstName} ${order.user.lastName}`;
    if (!employeeOrders[fullName]) {
      employeeOrders[fullName] = {};
    }
  });

  // ---- określenie zakresu czasu ----
  let format: string;
  const timeSlots: string[] = [];

  if (diffDays <= 1) {
    format = 'H';
    for (let i = 6; i <= 18; i++) {
      timeSlots.push(i.toString());
    }
  } else if (diffMonth <= 1) {
    format = 'YYYY-MM-DD';
    let current = moment(start);
    while (current <= end) {
      timeSlots.push(current.format(format));
      current.add(1, 'day');
    }
  } else if (diffMonth <= 12) {
    format = 'YYYY-MM';
    let current = moment(start).startOf('month');
    while (current <= end) {
      timeSlots.push(current.format(format));
      current.add(1, 'month');
    }
  } else {
    format = 'YYYY';
    let current = moment(start).startOf('year');
    while (current <= end) {
      timeSlots.push(current.format(format));
      current.add(1, 'year');
    }
  }

  // 🔥 inicjalizacja zer dla wszystkich pracowników
  Object.keys(employeeOrders).forEach((employee) => {
    timeSlots.forEach((slot) => {
      employeeOrders[employee][slot] = 0;
    });
  });

  // 🔥 właściwe zliczanie
  responseData.value.data.forEach((order) => {
    if (!order.user) return;

    const fullName = `${order.user.firstName} ${order.user.lastName}`;
    const slot = moment(order.updatedAt).format(format);

    if (employeeOrders[fullName]?.[slot] !== undefined) {
      employeeOrders[fullName][slot]++;
    }
  });

  return employeeOrders;
};

const updateChartData = (view: 'employee' | 'time') => {
  if (!packedOrdersCount.value) return;
  if (!packedOrdersCountSplittedByWorker.value) return;

  if (view === 'time') {
    const color = colorFromString('all');

    chartData.value = {
      labels: Object.keys(packedOrdersCount.value),
      datasets: [
        {
          label: 'Wszyscy',
          backgroundColor: color,
          borderColor: color,
          color: colorFromString('sialabala2'),
          data: Object.values(packedOrdersCount.value),
        },
      ],
    };
  }

  if (view === 'employee') {
    const data = transformDataToChartFormat(
      packedOrdersCountSplittedByWorker.value,
    );

    chartData.value = {
      labels: data.labels,
      datasets: data.datasets,
    };
  }
};

const transformDataToChartFormat = (data: EmployeeOrders): ChartData => {
  const labels: string[] = [];
  const datasets: ChartDataset[] = [];

  for (const employee in data) {
    for (const date in data[employee]) {
      if (!labels.includes(date)) labels.push(date);
    }
  }

  labels.sort((a, b) => Number(a) - Number(b));

  for (const employee in data) {
    const employeeData = data[employee];
    const color = colorFromString(employee);

    datasets.push({
      label: employee,
      backgroundColor: color,
      borderColor: color,
      color: '#fff',
      data: labels.map((date) => employeeData[date] ?? 0),
    });
  }

  return { labels, datasets };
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
    usedColors = [];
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
