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
import { computed, ref, onMounted, onBeforeUnmount } from 'vue';
import moment from 'moment';
import { useWindowSize } from '@vueuse/core';
import socket from '../socket';
import { useSessionStore } from '../stores/session';

const { width } = useWindowSize();

interface ResponseDataModel {
  data: (RemainingPackageModel | null)[];
  orderDetails?: OrderDetails | null;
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

onMounted(() => {
  loadData();
  socket.on('orderPacked', loadData);
  socket.on('newOrder', loadData);
});

const message = useMessage();
const sessionStore = useSessionStore();

let latestRequestId = 0;
const loadingData = ref(true);
const responseData = ref<null | ResponseDataModel>(null);
const selectedCarrier = ref<string | number | null>(null);
const showTable = computed(
  () => !!responseData.value && (!sessionStore.isWarehouse || sessionStore.isAdmin),
);

const orders = computed(() => {
  if (!responseData.value?.count) return [];
  return responseData.value.data.filter(
    (order): order is RemainingPackageModel => order !== null,
  );
});

const tableData = computed(() =>
  selectedCarrier.value === null
    ? orders.value
    : orders.value.filter((order) => order.carrierCode === selectedCarrier.value),
);

const availableCarriers = computed(() => {
  const carriers = new Set<string>();
  for (const order of orders.value) {
    if (order.carrierCode) carriers.add(order.carrierCode);
  }
  return [...carriers];
});

const dropdownOptions = computed(() =>
  availableCarriers.value.map((key) => ({ label: key.toUpperCase(), key })),
);

const handleCarrierSelect = (key: string | number) => {
  selectedCarrier.value = key;
};

const packedToday = ref<number>(0);

const dateRange = ref<[number, number]>([
  moment().valueOf(),
  moment().valueOf(),
]);

const loadData = async () => {
  const requestId = ++latestRequestId;
  loadingData.value = responseData.value === null;
  const loadingMessage = message.create('Ładowanie danych', {
    type: 'loading',
  });
  try {
    const response = await axios.get<ResponseDataModel>('/packing/remaining');
    if (requestId !== latestRequestId) return;

    responseData.value = response.data;
    selectedCarrier.value = null;
    loadingData.value = false;

    const count = await loadDataAboutPackedPackages();
    if (requestId !== latestRequestId) return;

    packedToday.value = count;
    loadingMessage.type = 'success';
    loadingMessage.content = 'Załadowano dane!';
  } catch (e) {
    if (requestId !== latestRequestId) return;

    loadingData.value = false;
    loadingMessage.type = 'error';
    loadingMessage.content =
      e instanceof AxiosError
        ? `Wystąpił błąd: ${e.response?.status}, ${e.response?.data}`
        : 'Nie udało się załadować danych, spróbuj ponownie później!';
  } finally {
    if (requestId !== latestRequestId) loadingMessage.destroy?.();
  }
};

const loadDataAboutPackedPackages = async () => {
  const response = await axios.get('packing/for-admin', {
    params: {
      startDate: moment(dateRange.value[0]).format('YYYY-MM-DD'),
      endDate: moment(dateRange.value[1]).format('YYYY-MM-DD'),
    },
  });
  return response.data.packedOrdersForSelectedTimePeriodAndWorker;
};

onBeforeUnmount(() => {
  latestRequestId++;
  socket.off('orderPacked', loadData);
  socket.off('newOrder', loadData);
});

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
</script>

<template>
  <div class="remaining-wrapper">
    <h1 :class="{ bigger: sessionStore.isWarehouse && !sessionStore.isAdmin }">
      Zamówienia do spakowania: {{ responseData?.count }}
    </h1>
    <div class="content-wrapper">
      <n-spin size="large" :show="loadingData">
        <div v-if="!loadingData && !responseData" class="select-carrier">
          <n-button @click="loadData">Spróbuj ponownie</n-button>
        </div>
        <div v-if="showTable" class="select-carrier">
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
          v-if="showTable"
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
