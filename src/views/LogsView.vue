<script lang="ts" setup>
import axios, { AxiosError } from 'axios';
import { ref, onMounted } from 'vue';
import { useMessage } from 'naive-ui';

const message = useMessage();

const loadingData = ref<Boolean>(true);
const logs = ref<string[]>([]);

const loadLogs = async () => {
  const loadingMessage = message.create('Ładowanie logów', {
    type: 'loading',
  });

  try {
    const response = await axios.get('logs');

    if (response.status === 200) {
      logs.value = response.data.logs;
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

onMounted(async () => {
  await loadLogs();
});
</script>

<template>
  <div class="logs-page-wrapper">
    <h1>Logi</h1>
    <ul v-if="logs.length > 0">
      <li v-for="log in logs" :key="log">
        <router-link :to="`/logs/${log}`">
          {{ log.split('.')[0] }}
        </router-link>
      </li>
    </ul>
    <p v-else>Brak logów do wyświetlenia</p>
  </div>
</template>

<style lang="scss" scoped>
.logs-page-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  ul {
    list-style-type: none;
    padding: 0;
    li {
      a {
        color: rgba(255, 255, 255, 0.87);
        text-decoration: none;
        @media (prefers-color-scheme: light) {
          color: #231547;
        }
      }
    }
  }
}
</style>
