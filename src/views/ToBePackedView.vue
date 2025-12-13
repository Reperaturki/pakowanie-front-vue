<script setup lang="ts">
import axios, { AxiosError } from 'axios';
import {
  useMessage,
  NSpin,
  NTable,
  NImage,
  NDropdown,
  NButton,
} from 'naive-ui';
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import moment from 'moment';
import { useSessionStorage, useWindowSize } from '@vueuse/core';
import socket from '../socket';
import { useSessionStore } from '../stores/session';

const { width } = useWindowSize();
let intervalId: ReturnType<typeof setInterval> | undefined;

interface ResponseDataModel {
  data: RemainingPackageModel[];
  count: number;
}

interface RemainingPackageModel {
  baselinkerID: string;
  createdAt: string;
  carrierCode: string | null | undefined;
}

onMounted(async () => {
  loadData();
  initializeSocketListening();
  // intervalId = setInterval(() => {
  //   loadData();
  // }, 300000);
});

// onBeforeUnmount(() => {
//   if (intervalId) {
//     clearInterval(intervalId);
//   }
// });

const message = useMessage();

const loadingData = ref<boolean>(true);

const responseData = ref<null | ResponseDataModel>(null);

const tableData = ref<null | RemainingPackageModel[]>(null);

const availableCarriers = ref<null | string[]>(null);

const dropdownOptions = ref<any>([]);

const sessionStore = useSessionStore();

const packedToday = ref<number>(0);

const dateRange = ref<[number, number]>([
  moment().valueOf(),
  moment().valueOf(),
]);

const loadData = async () => {
  const loadingMessage = message.create('Ładowanie danych', {
    type: 'loading',
  });
  try {
    const response = await axios.get('/packing/remaining');

    if (response.status === 200) {
      responseData.value = response.data;
      if (responseData.value?.count && responseData.value?.count > 0) {
        tableData.value = response.data.data;
        filterCarriers();
      }
      loadingData.value = false;
      loadingMessage.type = 'success';
      loadingMessage.content = 'Załadowano dane!';
    }

    packedToday.value = await loadDataAboutPackedPackages();
  } catch (e) {
    if (e instanceof AxiosError) {
      loadingMessage.type = 'error';
      loadingMessage.content = `Wystąpił błąd: ${e.response?.status}, ${e.response?.data}`;
    } else {
      loadingMessage.type = 'error';
      console.log(e);
      loadingMessage.content =
        'Nie udało się załadować danych, spróbuj ponownie później!';
    }
  }
};

const loadDataAboutPackedPackages = async () => {
  try {
    const startDate = moment(dateRange.value[0]).format('YYYY-MM-DD');
    const endDate = moment(dateRange.value[1]).format('YYYY-MM-DD');

    const params: any = {
      startDate,
      endDate,
    };

    const selectedWorker = 'everyone';

    const response = await axios.get('packing/for-admin', {
      params,
    });

    return response.data.packedOrdersForSelectedTimePeriodAndWorker;
  } catch (e) {
    throw e;
  }
};

const initializeSocketListening = () => {
  socket.on('orderPacked', async () => {
    console.log('order packed emit received');
    loadData();
  });

  socket.on('newOrder', () => {
    loadData();
  });
};

const setAsPacked = async (baselinkerID: string) => {
  const loadingMessage = message.create(
    'Oznaczanie zamówienia jako spakowane',
    {
      type: 'loading',
    },
  );
  try {
    const response = await axios.head(
      `/packing/delivered?login=widmo&zamowienie=${baselinkerID}`,
    );

    if (response.status === 200) {
      loadingMessage.type = 'success';
      loadingMessage.content = 'Oznaczono zamówienie jako spakowane';
      loadData();
    }
  } catch (e) {
    if (e instanceof AxiosError) {
      loadingMessage.type = 'error';
      loadingMessage.content = `Wystąpił błąd: ${e.response?.status}, ${e.response?.data}`;
    } else {
      loadingMessage.type = 'error';
      loadingMessage.content =
        'Nie udało się oznaczyć zamówienia jakos spakowane, spróbuj ponownie później!';
    }
  }
};

const filterCarriers = () => {
  availableCarriers.value = [];

  for (let i = 0; i < responseData.value!.data.length; i++) {
    if (!responseData.value!.data[i].carrierCode) continue;
    if (
      availableCarriers.value.includes(responseData.value!.data[i].carrierCode!)
    )
      continue;
    availableCarriers.value.push(responseData.value!.data[i].carrierCode!);
  }

  fillCarriersDropdown();
};

const fillCarriersDropdown = () => {
  dropdownOptions.value = [];

  for (let i = 0; i < availableCarriers.value!.length; i++) {
    const option = {
      label: availableCarriers.value![i].toUpperCase(),
      key: availableCarriers.value![i],
    };

    dropdownOptions.value.push(option);
  }
};

const handleCarrierSelect = (key: string | number) => {
  console.log(responseData.value);
  console.log(tableData.value);
  console.log(key);

  let newArrayWithOnlySelectedCarrier: RemainingPackageModel[] = [];

  for (let i = 0; i < responseData.value!.data.length; i++) {
    if (responseData.value!.data[i].carrierCode !== key) continue;

    newArrayWithOnlySelectedCarrier.push({
      baselinkerID: responseData.value!.data[i].baselinkerID,
      carrierCode: responseData.value!.data[i].carrierCode,
      createdAt: responseData.value!.data[i].createdAt,
    });
  }

  console.log(newArrayWithOnlySelectedCarrier);

  tableData.value! = newArrayWithOnlySelectedCarrier;
};
</script>

<template>
  <div class="remaining-wrapper">
    <h1 :class="{ bigger: sessionStore.isWarehouse && !sessionStore.isAdmin }">
      Zamówienia do spakowania: {{ responseData?.count }}
    </h1>
    <h3>Zamówienia spakowane dzisiaj: {{ packedToday }}</h3>
    <div class="content-wrapper">
      <n-spin size="large" :show="loadingData">
        <!-- <h4 v-if="!responseData && !loadingData">Brak paczek do spakowania</h4>
        <h4 v-if="!responseData && loadingData">
          Ładuję dane o paczkach do spakowania
        </h4>
        <h4 v-if="responseData">
          Liczba paczek do spakowania: {{ responseData.count }}
        </h4> -->
        <div
          class="select-carrier"
          v-if="!sessionStore.isWarehouse || sessionStore.isAdmin"
        >
          <n-dropdown
            trigger="hover"
            :options="dropdownOptions"
            @select="handleCarrierSelect"
          >
            <n-button>Wybierz kuriera</n-button>
          </n-dropdown>
          <n-button @click="loadData">Resetuj filtr</n-button>
        </div>
        <n-table
          striped
          :single-line="false"
          v-if="
            (tableData && !sessionStore.isWarehouse) || sessionStore.isAdmin
          "
          :size="width < 720 ? 'small' : 'large'"
        >
          <thead>
            <tr>
              <th>Lp.</th>
              <th>Numer zamówienia</th>
              <th>Czas rejestracji paczki</th>
              <th>Kurier</th>
              <th>Akcja</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(data, index) in tableData">
              <td>{{ index + 1 }}</td>
              <td>
                <a
                  v-bind:href="
                    'https://panel-d.baselinker.com/orders.php#order:' +
                    data.baselinkerID
                  "
                  target="_blank"
                  ><vue-barcode :value="data.baselinkerID"></vue-barcode
                ></a>
              </td>
              <td>
                {{ moment(data.createdAt).format('HH:mm DD-MM-YYYY') }}
              </td>
              <td>
                <n-image
                  v-if="
                    data.carrierCode === 'dhl' ||
                    data.carrierCode === 'dpd' ||
                    data.carrierCode === 'inpost' ||
                    data.carrierCode === 'gls' ||
                    data.carrierCode === 'ups' ||
                    data.carrierCode === 'orlen paczka'
                  "
                  lazy
                  width="100"
                  height="80"
                  :src="`/${data.carrierCode}.svg`"
                >
                </n-image>
                <p v-else>{{ data.carrierCode }}</p>
              </td>
              <td>
                <n-button type="success" @click="setAsPacked(data.baselinkerID)"
                  >Oznacz jako spakowane</n-button
                >
              </td>
            </tr>
          </tbody>
        </n-table>
        <div
          v-if="
            responseData?.count &&
            responseData?.count > 0 &&
            tableData &&
            tableData.length > 0 &&
            sessionStore.isWarehouse &&
            !sessionStore.isAdmin
          "
          class="order-to-pack-link"
        >
          <a
            v-bind:href="
              'https://panel-d.baselinker.com/orders.php#order:' +
              tableData[0].baselinkerID
            "
            target="_blank"
          >
            <vue-barcode width="800" :value="tableData[0].baselinkerID"
          /></a>
          <n-button
            type="success"
            @click="setAsPacked(tableData[0].baselinkerID)"
            >Oznacz jako spakowane</n-button
          >
        </div>
      </n-spin>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.remaining-wrapper {
  .content-wrapper {
    .select-carrier {
      display: flex;
      gap: 2rem;
      align-items: center;
      justify-content: center;
      padding-bottom: 1rem;
    }
    table {
      tbody {
        tr {
          td {
            text-align: center;
          }
        }
      }
    }
    .order-to-pack-link {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2rem;
      text-decoration: none;
      width: 100%;

      canvas {
        width: 25rem;
      }
    }
  }

  .bigger {
    font-size: 5rem;
  }
}
</style>
