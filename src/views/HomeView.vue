<script setup lang="ts">
import { NButton, useMessage } from 'naive-ui';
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
import { onMounted, ref } from 'vue';
import axios, { AxiosError } from 'axios';
import { useSessionStore } from '../stores/session';
import moment from 'moment';

const sessionStore = useSessionStore();

const message = useMessage();

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
);

let chartData = ref({
  labels: [
    'Styczeń',
    'Luty',
    'Marzec',
    'Kwiecień',
    'Maj',
    'Czerwiec',
    'Lipiec',
    'Śierpień',
    'Wrzesień',
    'Październik',
    'Listopad',
    'Grudzień',
  ],
  datasets: [
    {
      label: 'Zamówienia',
      backgroundColor: '#F87979',
      borderColor: '#F87979',
      color: '#FFFFFF',
      data: [
        12883, 23422, 23425, 32454, 43543, 23452, 65444, 23435, 21234, 12324,
        87436, 23421,
      ],
    },
  ],
});

const responseData = ref(null);

const startDate = moment().subtract(12, 'months').format('YYYY-MM-DD');
const endDate = moment().format('YYYY-MM-DD');

const countPackedOrders = () => {
  // @ts-expect-error
  const reducedData = responseData.value?.data.reduce(
    (acc: any, order: any) => {
      const time = moment(order.updatedAt).format('MM-YYYY');

      if (!acc[time]) {
        acc[time] = 0;
      }

      acc[time]++;

      return acc;
    },
    {},
  );

  const sortedTimes = Object.keys(reducedData).sort(([a], [b]) =>
    a < b ? -1 : 1,
  );

  const sortedDataMap = new Map<string, number>();

  sortedTimes.forEach((key) => {
    sortedDataMap.set(key, reducedData[key]);
  });

  return sortedDataMap;
};

const fillChart = (data: any) => {
  const dataForChart = countPackedOrders();

  chartData.value = {
    labels: Array.from(dataForChart.keys()),
    datasets: [
      {
        label: 'Zamówienia',
        backgroundColor: '#F87979',
        borderColor: '#F87979',
        color: '#FFFFFF',
        data: Array.from(dataForChart.values()),
      },
    ],
  };
};

const loadChartDataForAdmin = async () => {
  const loadingMessage = message.create('Ładowanie danych', {
    type: 'loading',
  });
  try {
    const response = await axios.get('/packing/for-admin', {
      params: {
        startDate,
        endDate,
      },
    });

    if (response.status === 200) {
      responseData.value = response.data;
      fillChart(response.data);
      loadingMessage.type = 'success';
      loadingMessage.content = 'Załadowane dane!';
    }
  } catch (e) {
    if (e instanceof AxiosError) {
      loadingMessage.type = 'error';
      loadingMessage.content = `Wystąpił błąd: ${e.response?.status}, ${e.response?.data}`;
    } else {
      loadingMessage.type = 'error';
      loadingMessage.content =
        'Nie udało się załadować danych, spróbuj ponownie później!';
    }
  }
};

const loadChartDataForUser = async () => {
  const loadingMessage = message.create('Ładowanie danych', {
    type: 'loading',
  });
  try {
    const response = await axios.get('/packing/for-worker', {
      params: {
        startDate,
        endDate,
      },
    });

    if (response.status === 200) {
      responseData.value = response.data;
      fillChart(response.data);
      loadingMessage.type = 'success';
      loadingMessage.content = 'Załadowane dane!';
    }
  } catch (e) {
    if (e instanceof AxiosError) {
      loadingMessage.type = 'error';
      loadingMessage.content = `Wystąpił błąd: ${e.response?.status}, ${e.response?.data}`;
    } else {
      loadingMessage.type = 'error';
      loadingMessage.content =
        'Nie udało się załadować danych, spróbuj ponownie później!';
    }
  }
};

onMounted(async () => {
  setTimeout(() => {
    if (sessionStore.isAdmin || sessionStore.isWarehouse) {
      loadChartDataForAdmin();
    } else if (sessionStore.isAuthenticated && !sessionStore.isAdmin) {
      loadChartDataForUser();
    }
  }, 1000);
});

const chartOptions = { responsive: true };
</script>

<template>
  <h1>Statystyki pakowania</h1>
  <Line id="example-chart" :options="chartOptions" :data="chartData" />
  <NButton
    size="large"
    ghost
    round
    type="info"
    @click="$router.push('/statistics')"
    >Przejdź do statystyk</NButton
  >
</template>

<style lang="scss" scoped></style>
