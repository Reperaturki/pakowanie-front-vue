<script setup lang="ts">
import axios, { AxiosError } from 'axios';
import { useMessage, NDatePicker, NSpin, NTable } from 'naive-ui';
import { ref, onMounted, watch, onBeforeUnmount } from 'vue';
import moment from 'moment';
import { useWindowSize } from '@vueuse/core';

const { width } = useWindowSize();
let intervalId: ReturnType<typeof setInterval> | undefined;

interface ResponseDataModelForWorker {
  data: DataArrayForWorker[];
  packedOrdersAtAllTimes: number;
  packedOrdersFromSelectedRange: number;
}

interface DataArrayForWorker {
  baselinkerID: string;
  createdAt: string;
  updatedAt: string;
  user: User;
}

export interface User {
  login: string;
  firstName: string;
  lastName: string;
}

const message = useMessage();

const loadingData = ref<boolean>(true);

const responseData = ref<null | ResponseDataModelForWorker>(null);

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

const loadData = async () => {
  const loadingMessage = message.create('Ładowanie danych', {
    type: 'loading',
  });
  try {
    const startDate = moment(dateRange.value[0]).format('YYYY-MM-DD');
    const endDate = moment(dateRange.value[1]).format('YYYY-MM-DD');

    const response = await axios.get('/packing/for-worker', {
      params: {
        startDate,
        endDate,
      },
    });

    if (response.status === 200) {
      responseData.value = response.data;
      loadingData.value = false;
      loadingMessage.type = 'success';
      loadingMessage.content = 'Załadowano dane!';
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
</script>

<template>
  <div class="statistics-wrapper">
    <div class="date-range">
      <h3>Wybierz zakres dat</h3>
      <n-date-picker
        :size="width < 720 ? 'small' : 'large'"
        v-model:value="dateRange"
        type="daterange"
      ></n-date-picker>
    </div>
    <div class="data-content-for-worker">
      <n-spin size="large" :show="loadingData">
        <h4 v-if="!responseData && !loadingData">Brak spakowanych paczek</h4>
        <h4 v-if="!responseData && loadingData">
          Ładuję dane o spakowanych paczkach
        </h4>
        <h4 v-if="responseData">
          Łączna liczba spakowanych przez ciebie paczek:
          {{ responseData.packedOrdersAtAllTimes }}
        </h4>
        <h4 v-if="responseData">
          Liczba spakowanych przez ciebie paczek w wybranym okresie czasu:
          {{ responseData.packedOrdersFromSelectedRange }}
        </h4>
        <n-table
          striped
          :single-line="false"
          v-if="responseData && responseData.data.length !== 0"
          :size="width < 720 ? 'small' : 'large'"
        >
          <thead>
            <tr>
              <th>Lp.</th>
              <th>Numer zamówienia baselinker</th>
              <th>Data spakowania</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(data, index) in responseData.data">
              <td>{{ index + 1 }}</td>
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
              <td>
                {{ moment(data.updatedAt).format('DD-MM-YYYY') }}
              </td>
            </tr>
          </tbody>
        </n-table>
        <template #description> Trwa ładowanie danych </template>
      </n-spin>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.statistics-wrapper {
  display: flex;
  flex-direction: column;
  gap: 3rem;
  .date-range {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1rem;
  }
  .data-content-for-worker {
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
