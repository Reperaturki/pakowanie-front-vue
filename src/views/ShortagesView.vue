<script setup lang="ts">
import axios, { AxiosError } from 'axios';
import { useMessage, NPagination, NTable, NButton } from 'naive-ui';
import { ref, onMounted, watch } from 'vue';
import { useWindowSize, usePreferredColorScheme } from '@vueuse/core';
import { useSessionStore } from '../stores/session';
import moment from 'moment';
import { eventBus } from '../eventBus';

const sessionStore = useSessionStore();

const preferedColorScheme = usePreferredColorScheme();

const { width } = useWindowSize();

const backgroundColor =
  preferedColorScheme.value === 'light' ? '#FFFFFF' : '#242424';

const message = useMessage();

const loadingData = ref<Boolean>(true);
const ongoingShortages = ref<any[]>([]);
const allShortages = ref<any[]>([]);
const allShortagesPage = ref<number>(1);
const allShortagesCount = ref<number>();

const loadOngoingShortages = async () => {
  const loadingMessage = message.create('Ładowanie danych', {
    type: 'loading',
  });

  try {
    const response = await axios.get('warehouse/ongoing-shortages');

    if (response.status === 200) {
      ongoingShortages.value = response.data.shortages;
      loadingData.value = false;
      loadingMessage.type = 'success';
      loadingMessage.content = 'Załadowano dane!';
    }
  } catch (e) {
    loadingMessage.type = 'error';

    if (e instanceof AxiosError) {
      loadingMessage.content = `Wystąpił błąd: ${e.response?.status}, ${e.response?.data}`;
    } else {
      loadingMessage.content =
        'Nie udało się załadować danych, spróbuj ponownie później!';
    }
  }
};

const loadAllShortages = async () => {
  if (!sessionStore.isAdmin) return;

  const loadingMessage = message.create('Ładowanie danych', {
    type: 'loading',
  });

  try {
    const response = await axios.get(
      `warehouse/all-shortages?page=${allShortagesPage.value}`,
    );

    if (response.status === 200) {
      allShortages.value = response.data.shortages;
      allShortagesCount.value = response.data.count;
      loadingData.value = false;
      loadingMessage.type = 'success';
      loadingMessage.content = 'Załadowano dane!';
    }
  } catch (e) {
    loadingMessage.type = 'error';

    if (e instanceof AxiosError) {
      loadingMessage.content = `Wystąpił błąd: ${e.response?.status}, ${e.response?.data}`;
    } else {
      loadingMessage.content =
        'Nie udało się załadować danych, spróbuj ponownie później!';
    }
  }
};

const markAsDone = async (sku: string) => {
  console.log('clicked');

  const loadingMessage = message.create('Oznaczanie jako zrobione', {
    type: 'loading',
  });

  try {
    const response = await axios.post('/warehouse/mark-as-done', {
      sku,
    });

    if (response.status === 204) {
      loadingMessage.type = 'success';
      loadingMessage.content = 'Oznaczono jako zrobione';
      loadOngoingShortages();
    }
  } catch (e) {
    loadingMessage.type = 'error';

    if (e instanceof AxiosError) {
      loadingMessage.content = `Wystąpił błąd: ${e.response?.status}, ${e.response?.data.msg}`;
    } else {
      loadingMessage.content =
        'Nie udało się załadować danych, spróbuj ponownie później!';
    }
  }
};

const refreshShortages = async () => {
  await loadOngoingShortages();
};

onMounted(async () => {
  await loadOngoingShortages();

  if (sessionStore.isAdmin) {
    await loadAllShortages();
  }

  eventBus.on('refreshShortages', refreshShortages);
});

watch(allShortagesPage, async (oldValue, newValue) => {
  if (oldValue !== newValue) {
    await loadAllShortages();
  }
});
</script>

<template>
  <div class="shortages-wrapper">
    <div class="ongoing-shortages">
      <h3>Obecnie zgłoszone braki</h3>
      <n-table
        striped
        :single-line="false"
        v-if="ongoingShortages && ongoingShortages.length !== 0"
        :size="width < 720 ? 'small' : 'large'"
      >
        <thead>
          <tr>
            <th>Lp.</th>
            <th>SKU</th>
            <th>Braki</th>
            <th>~Min. Produkcja</th>
            <th>Dział</th>
            <th>Allegro</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(data, index) in ongoingShortages" :key="data.key">
            <td>
              {{
                allShortagesPage > 1
                  ? index + allShortagesPage * 100 + 1
                  : index + 1
              }}
            </td>
            <td>
              <a
                :href="
                  'https://reperaturki.pl/pl/szukaj?controller=search&s=' +
                  data.key.split('.')[1]
                "
                target="_blank"
                >{{ data.key.split('.')[1] }}</a
              >
            </td>
            <td>{{ data.value.shortage }}</td>
            <td>
              {{
                parseInt(data.value.shortage, 10) +
                parseInt(data.value.minQuantity, 10)
              }}
            </td>
            <td>
              {{ data.value.department ? data.value.department : 'Brak Grupy' }}
            </td>
            <td>
              <a
                :href="
                  'https://allegro.pl/listing?string=' + data.key.split('.')[1]
                "
                target="_blank"
                ><img src="/allegro.png" alt="allegro" width="16" height="16"
              /></a>
            </td>
            <td>
              <n-button
                @click="markAsDone(data.key.split('.')[1])"
                type="success"
                >Oznacz jako zrobione</n-button
              >
            </td>
          </tr>
        </tbody>
      </n-table>
      <h4 v-else>Brak obecnie zgłoszonych braków</h4>
    </div>
    <div class="all-shortages" v-if="sessionStore.isAdmin">
      <h3>Historia zgłoszeń braków</h3>
      <n-table
        striped
        :single-line="false"
        v-if="allShortages && allShortages.length !== 0"
        :size="width < 720 ? 'small' : 'large'"
      >
        <thead>
          <tr>
            <th>Lp.</th>
            <th>SKU</th>
            <th>Ilość zgłosonych braków</th>
            <th>Dział produkcji</th>
            <th>Zgłaszający</th>
            <th>Data</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(data, index) in allShortages" :key="data.id">
            <td>{{ index + 1 }}</td>
            <td>{{ data.productSku }}</td>
            <td>{{ data.reportedShortages }}</td>
            <td>{{ data.department ? data.department : 'Brak' }}</td>
            <td>{{ data.worker }}</td>
            <td>{{ moment(data.createdAt).format('HH:mm DD-MM-YYYY') }}</td>
          </tr>
        </tbody>
      </n-table>
      <br />
      <n-pagination
        class="simple-pagination"
        v-if="allShortages && allShortages.length !== 0"
        simple
        v-model:page="allShortagesPage"
        :page-count="Math.ceil(allShortagesCount!/ 100)"
      />
      <h4 v-else>Brak historii zgłaszania braków</h4>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.shortages-wrapper {
  display: flex;
  flex-direction: column;
  gap: 3rem;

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
</style>
