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
import { ref, onMounted, watch, onBeforeUnmount } from 'vue';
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

const workersOptions = ref([
  {
    label: 'Wszyscy',
    value: 'everyone',
  },
  {
    label: 'Dawid Orzeł',
    value: 'dorzelreperaturki',
  },
  {
    label: 'Renata Jonik',
    value: 'rjonikreperaturki',
  },
  {
    label: 'Grażyna Błaż',
    value: 'gblazreperaturki',
  },
  {
    label: 'Paulina Orzeł',
    value: 'porzelreperaturki',
  },
  {
    label: 'Jolanta Jonik',
    value: 'jjonikreperaturki',
  },
  {
    label: 'Kacper Orzeł',
    value: 'korzelreperaturki',
  },
]);

const selectedWorker = ref('everyone');

const loadingData = ref<boolean>(true);

const responseData = ref<null | ResponseDataModelForAdmin>(null);

const chartSelected = ref<boolean>(false);
const splitChartPerWorker = ref<boolean>(false);
const page = ref<number>(1);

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

watch(splitChartPerWorker, (oldValue, newValue) => {
  if (newValue === false) {
    usedColors = [];
    updateChartData('employee');
  }
  if (newValue === true) {
    updateChartData('time');
  }
});

let usedColors: string[] = [];

let chartData = ref({
  labels: ['Ilość'],
  datasets: [
    {
      label: 'Ilość',
      backgroundColor: '#F87979',
      borderColor: '',
      color: '#FFFFFF',
      data: [],
    },
  ],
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
      page: page.value,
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

  // const reducedData = responseData.value?.data.reduce(
  //   (acc: any, order: DataArrayForAdmin) => {
  //     const time = moment(order.updatedAt).format(format);

  //     if (!acc[time]) {
  //       acc[time] = 0;
  //     }

  //     acc[time]++;

  //     return acc;
  //   },
  //   {},
  // );

  for (const key in responseData.value?.data) {
    const currentDateOrTime = moment(
      //@ts-expect-error
      responseData.value?.data[key].updatedAt,
    ).format(format);

    sortedTimes[currentDateOrTime]++;
  }

  return sortedTimes;
  // const sortedTimes = Object.keys(reducedData).sort(([a], [b]) =>
  //   a < b ? -1 : 1,
  // );

  // const sortedDataMap = new Map<string, number>();

  // sortedTimes.forEach((key) => {
  //   sortedDataMap.set(key, reducedData[key]);
  // });

  // return sortedDataMap;
};

const countPackedOrdersByEmployee = () => {
  const start = moment(dateRange.value[0]);
  const end = moment(dateRange.value[1]);
  const diffDays = end.diff(start, 'days');
  const diffMonth = end.diff(start, 'month');

  const sortedTimes: { [key: string]: { [key: string]: number } } = {
    'Dawid Orzeł': {},
    'Renata Jonik': {},
    'Grażyna Błaż': {},
    'Paulina Orzeł': {},
  };

  let format: string;
  if (diffDays <= 1) {
    format = 'H';

    for (const key in sortedTimes) {
      for (let i = 5; i < 18; i++) {
        sortedTimes[key][i + 1] = 0;
      }
    }
  } else if (diffMonth <= 1) {
    format = 'YYYY-MM-DD';

    let current = moment(start);

    for (const key in sortedTimes) {
      while (current <= moment(end)) {
        sortedTimes[key][moment(current).format('YYYY-MM-DD')] = 0;
        current.add(1, 'day');
      }
      current = moment(start);
    }
  } else if (diffMonth <= 12) {
    format = 'YYYY-MM';

    let current = moment(start);

    for (const key in sortedTimes) {
      while (current <= moment(end)) {
        sortedTimes[key][moment(current).format('YYYY-MM')] = 0;
        current.add(1, 'month');
      }
      current = moment(start);
    }
  } else {
    format = 'YYYY';

    let current = moment(start);

    for (const key in sortedTimes) {
      while (current <= moment(end)) {
        sortedTimes[key][moment(current).format('YYYY')] = 0;
        current.add(1, 'year');
      }
      current = moment(start);
    }
  }

  for (const key in responseData.value?.data) {
    const currentDateOrTime = moment(
      //@ts-expect-error
      responseData.value?.data[key].updatedAt,
    ).format(format);

    console.log(currentDateOrTime);

    //@ts-expect-error
    if (!responseData.value?.data[key].user) {
      continue;
    }

    const employee =
      // @ts-expect-error
      responseData.value?.data[key].user.firstName +
      ' ' +
      // @ts-expect-error
      responseData.value?.data[key].user.lastName;

    console.log(employee);

    sortedTimes[employee][currentDateOrTime]++;
  }

  // const reducedData = responseData.value?.data.reduce(
  //   (acc: any, order: DataArrayForAdmin) => {
  //     const time = moment(order.updatedAt).format(format);
  //     const employee = order.user.firstName + ' ' + order.user.lastName;

  //     if (!acc[employee]) {
  //       acc[employee] = {};
  //     }

  //     if (!acc[employee][time]) {
  //       acc[employee][time] = 0;
  //     }

  //     acc[employee][time]++;

  //     return acc;
  //   },
  //   {},
  // );

  // return reducedData;

  // const employees: { [key: string]: { [key: string]: number } } = {};

  // for (const key in responseData.value?.data) {
  //   const employee =
  //     // @ts-expect-error
  //     responseData.value?.data[key].user.firstName +
  //     ' ' +
  //     // @ts-expect-error
  //     responseData.value?.data[key].user.lastName;

  //   if (!employees[employee]) {
  //     employees[employee] = { ...sortedTimes };
  //   }

  //   const currentDateOrTime = moment(
  //     //@ts-expect-error
  //     responseData.value?.data[key].updatedAt,
  //   ).format(format);

  //   employees[employee][currentDateOrTime]++;
  // }

  // return employees;

  return sortedTimes;

  // const sortedData: EmployeeOrders = {};

  // for (const employee in reducedData) {
  //   const sortedTimes = Object.entries(reducedData[employee]).sort(([a], [b]) =>
  //     a < b ? -1 : 1,
  //   );

  //   sortedData[employee] = sortedTimes.reduce((acc: any, [time, count]) => {
  //     acc[time] = count;
  //     return acc;
  //   }, {});
  // }

  // return sortedData;
};

const updateChartData = (view: 'employee' | 'time') => {
  if (view === 'time') {
    const color = getRandomColor('sialabala');
    chartData.value = {
      // labels: Array.from(packedOrdersCount.value.keys()),
      labels: Object.keys(packedOrdersCount.value),
      datasets: [
        {
          label: 'Wszyscy',
          backgroundColor: color,
          borderColor: color,
          color: getRandomColor('sialabala2'),
          // data: Array.from(packedOrdersCount.value.values()),
          data: Object.values(packedOrdersCount.value),
        },
      ],
    };
  } else if (view === 'employee') {
    const data = transformDataToChartFormat(
      packedOrdersCountSplittedByWorker.value,
    );
    chartData.value = {
      labels: data.labels,
      // @ts-expect-error
      datasets: data.datasets,
    };
  }
};

const transformDataToChartFormat = (data: EmployeeOrders): ChartData => {
  // const labelsSet = new Set<string>();
  let labels: any[] = [];
  const datasets: ChartDataset[] = [];

  for (const employee in data) {
    for (const date in data[employee]) {
      // labelsSet.add(date);
      // labelsSet.push(date);
      if (!labels.includes(date)) labels.push(date);
    }
  }

  // const labels = Array.from(labelsSet).sort((a: any, b: any) =>
  //   parseInt(a) < parseInt(b) ? -1 : 1,
  // );

  for (const employee in data) {
    const employeeData = data[employee];
    const datasetData = labels.map((date) => employeeData[date] || 0);

    const color = getRandomColor(employee);

    datasets.push({
      label: employee,
      backgroundColor: color,
      color: getRandomColor(employee + employee),
      borderColor: color,
      data: datasetData,
    });
  }

  return { labels, datasets };
};

const colorDifference = (color1: string, color2: string) => {
  const hexToRgb = (hex: string) => {
    const bigint = parseInt(hex.substring(1), 16);
    const r = (bigint >> 16) & 255;
    const g = (bigint >> 8) & 255;
    const b = bigint & 255;
    return [r, g, b];
  };

  const [r1, g1, b1] = hexToRgb(color1);
  const [r2, g2, b2] = hexToRgb(color2);

  const euclideanDistance = Math.sqrt(
    (r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2,
  );
  const maxDistance = Math.sqrt(255 ** 2 * 3);

  return euclideanDistance / maxDistance;
};

const getContrast = (color1: string, color2: string) => {
  const luminance = (color: string) => {
    const rgb = (hex: string) => parseInt(hex.substring(1), 16);
    const r = rgb(color) / 255;
    return r <= 0.03928 ? r / 12.92 : Math.pow((r + 0.055) / 1.055, 2.4);
  };

  const lum1 = luminance(color1);
  const lum2 = luminance(color2);

  const brighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);

  return (brighter + 0.05) / (darker + 0.05);
};

const getRandomColor = (id: string) => {
  const letters = '0123456789ABCDEF';
  let color = '#';
  let isUnique = false;

  const minDifference = 0.15;
  const minContrast = 4.5;

  while (!isUnique) {
    color = '#';
    for (let i = 0; i < 6; i++) {
      color += letters[Math.floor(Math.random() * 16)];
    }
    isUnique = true;

    for (const usedColor of usedColors) {
      if (colorDifference(color, usedColor) < minDifference) {
        isUnique = false;
        break;
      }
    }

    if (getContrast(color, backgroundColor) < minContrast) {
      isUnique = false;
    }
  }

  usedColors.push(color);
  return color;
};

const chartOptions = { responsive: true };

watch(page, async (oldValue, newValue) => {
  if (newValue !== oldValue) {
    await loadData();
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
                <td>{{ page > 1 ? index + page * 100 + 1 : index + 1 }}</td>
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
          <n-pagination
            v-if="!chartSelected && responseData?.packedOrdersForSelectedTimePeriodAndWorker! > 0"
            simple
            v-model:page="page"
            :page-count="
              Math.ceil(responseData?.packedOrdersForSelectedTimePeriodAndWorker! / 100)
            "
          />
        </div>
        <div class="chart-view-wrapper" v-if="chartSelected">
          <n-switch v-model:value="splitChartPerWorker">
            <template #checked>Wykres łączony</template>
            <template #unchecked>Osobne wykresy</template>
          </n-switch>
          <Line id="packing-char" :options="chartOptions" :data="chartData" />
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
