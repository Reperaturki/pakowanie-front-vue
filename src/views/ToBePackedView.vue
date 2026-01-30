<script setup lang="ts">
import axios, { AxiosError } from 'axios';
import {
  useMessage,
  NSpin,
  NTable,
  NImage,
  NDropdown,
  NButton,
  NCard,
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
  orderDetails: OrderDetails | null;
  count: number;
}

interface OrderDetails {
  products: OrderProduct[];
  user_comments: string;
  payment_method: string;
  custom_extra_fields: {
    [id: string]: string;
  };
}

interface OrderProduct {
  images: Record<string, string> | null;
  sku: string;
  name: string;
  quantity: number;
}

interface RemainingPackageModel {
  baselinkerID: string;
  createdAt: string;
  carrierCode: string | null | undefined;
}

onMounted(async () => {
  loadData();
  initializeSocketListening();
});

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
    console.log(response);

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
  let newArrayWithOnlySelectedCarrier: RemainingPackageModel[] = [];

  for (let i = 0; i < responseData.value!.data.length; i++) {
    if (responseData.value!.data[i].carrierCode !== key) continue;

    newArrayWithOnlySelectedCarrier.push({
      baselinkerID: responseData.value!.data[i].baselinkerID,
      carrierCode: responseData.value!.data[i].carrierCode,
      createdAt: responseData.value!.data[i].createdAt,
    });
  }

  tableData.value! = newArrayWithOnlySelectedCarrier;
};
</script>

<template>
  <div class="remaining-wrapper">
    <h1 :class="{ bigger: sessionStore.isWarehouse && !sessionStore.isAdmin }">
      Zamówienia do spakowania: {{ responseData?.count }}
    </h1>
    <!-- <h3>Zamówienia spakowane dzisiajjjjjj: {{ packedToday }}</h3> -->
    <div class="content-wrapper">
      <n-spin size="large" :show="loadingData">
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
                    data.carrierCode === 'gls' ||
                    data.carrierCode === 'dpd' ||
                    data.carrierCode === 'inpost-kurier' ||
                    data.carrierCode === 'inpost-paczkomat' ||
                    data.carrierCode === 'inpost-minikurier' ||
                    data.carrierCode === 'orlen-paczka' ||
                    data.carrierCode === 'allegro-one-box' ||
                    data.carrierCode === 'olza-logistics'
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
          class="order-to-pack-container"
        >
          <div class="card-wrapper">
            <n-card title="Produkty zamówienia" :segmented="{ content: true }">
              <div
                v-if="responseData?.orderDetails?.products?.length"
                class="products-list"
              >
                <div
                  v-for="(product, index) in responseData.orderDetails.products"
                  :key="index"
                >
                  <div class="product-row">
                    <n-image
                      v-if="product.images"
                      width="80"
                      height="80"
                      object-fit="contain"
                      :src="Object.values(product.images)[0]"
                    />

                    <div class="product-info">
                      <div class="product-name">{{ product.name }}</div>
                      <div class="product-sku">SKU: {{ product.sku }}</div>
                      <div class="product-qty">× {{ product.quantity }}</div>
                    </div>
                  </div>

                  <hr class="product-separator" />
                </div>
              </div>

              <div v-else class="no-products">
                Problem podczas pobierania produktów zamówienia
              </div>
            </n-card>
          </div>
          <div class="card-wrapper">
            <n-card
              title="Aktualnie pakowane zamówienie"
              :segmented="{
                content: true,
              }"
            >
              <div class="order-to-pack-link">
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
            </n-card>
          </div>
          <div class="card-wrapper">
            <n-card
              title="Wiadomość od klienta"
              :segmented="{
                content: true,
              }"
            >
              <div v-if="responseData?.orderDetails">
                <div class="client-message">
                  {{
                    responseData.orderDetails?.user_comments ||
                    'Brak uwag klienta'
                  }}
                </div>
                <div class="delivery-info">
                  <div class="delivery-item">
                    <span class="label">Kurier</span>
                    <span class="value">
                      {{
                        responseData.orderDetails.custom_extra_fields[77990] ||
                        '—'
                      }}
                    </span>
                  </div>

                  <div class="delivery-item">
                    <span class="label">Płatność</span>
                    <span class="value">
                      {{ responseData.orderDetails.payment_method }}
                    </span>
                  </div>
                </div>
              </div>
              <div v-else class="no-order-details">
                Problem podczas pobierania szczegółów zamówienia
              </div>
            </n-card>
          </div>
        </div>
      </n-spin>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.remaining-wrapper {
  .content-wrapper {
    /* =====================
       FILTRY / SELECT
    ====================== */
    .select-carrier {
      display: flex;
      gap: 2rem;
      align-items: center;
      justify-content: center;
      padding-bottom: 1rem;
    }

    /* =====================
       TABELA
    ====================== */
    table {
      tbody {
        tr {
          td {
            text-align: center;
          }
        }
      }
    }

    /* =====================
       KONTENER KART
    ====================== */
    .order-to-pack-container {
      display: flex;
      flex-wrap: wrap;
      gap: 2rem;
      align-items: flex-start;

      > .card-wrapper {
        flex: 1 1 300px;
      }
    }

    /* =====================
       AKTUALNIE PAKOWANE
    ====================== */
    .order-to-pack-link {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2rem;
      text-decoration: none;

      canvas {
        width: 25rem;
      }
    }

    /* =====================
       WIADOMOŚĆ OD KLIENTA
    ====================== */
    .client-message {
      padding: 0.75rem;
      border-radius: 6px;
      background-color: rgba(100, 108, 255, 0.08);
      font-size: 0.95rem;
    }

    /* =====================
       DOSTAWA / PŁATNOŚĆ
    ====================== */
    .delivery-info {
      margin-top: 1rem;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;

      .delivery-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 0.6rem 0.75rem;
        border-radius: 6px;
        background-color: rgba(255, 255, 255, 0.05);

        .label {
          font-size: 0.8rem;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: #888;
        }

        .value {
          font-weight: 500;
          color: inherit;
        }
      }
    }
  }

  /* =====================
     NAGŁÓWEK
  ====================== */
  .bigger {
    font-size: 5rem;
  }

  /* =====================
     LISTA PRODUKTÓW
  ====================== */
  .product-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.5rem 0;
  }

  .product-info {
    display: flex;
    flex-direction: column;
    justify-content: center; // <<< to wyrównuje do środka zdjęcia
    gap: 0.15rem;
  }

  .product-name {
    font-weight: 600;
    line-height: 1.2;
  }

  .product-sku {
    font-size: 0.85rem;
    color: #888;
  }

  .product-qty {
    font-size: 0.85rem;
    color: #aaa;
  }

  .product-separator {
    border: none;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    margin: 0.5rem 0;
  }

  .no-products,
  .no-order-details {
    font-style: italic;
    color: #888;
  }
}
</style>
