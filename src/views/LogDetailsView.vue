<script setup lang="ts">
import axios, { AxiosError } from 'axios';
import { ref, onMounted, computed } from 'vue';
import { useRoute } from 'vue-router';
import { useMessage } from 'naive-ui';

const route = useRoute();
const message = useMessage();

const logContent = ref<string>('');
const loadingData = ref<Boolean>(true);
const filename = route.params.filename as string;

const loadLogDetails = async () => {
  const loadingMessage = message.create(`Ładowanie logu: ${filename}`, {
    type: 'loading',
  });

  try {
    const response = await axios.get(`logs/${filename}`);

    console.log(response);

    if (response.status === 200) {
      logContent.value = response.data.logs;
      loadingData.value = false;
      loadingMessage.type = 'success';
      loadingMessage.content = 'Załadowano log!';
    }
  } catch (e) {
    loadingMessage.type = 'error';

    if (e instanceof AxiosError) {
      loadingMessage.content = `Błąd: ${e.response?.status}, ${e.response?.data}`;
    } else {
      loadingMessage.content = 'Nie udało się załadować logu!';
    }
  }
};

onMounted(async () => {
  await loadLogDetails();
});

const formattedLogs = computed(() => {
  return logContent.value
    ? logContent.value.split('\n').map((line) => {
        const trimmedLine = line.trim(); // Usuwamy zbędne spacje
        console.log('🔍 Analizuję linię:', trimmedLine);

        // Sprawdzenie pierwszych znaków
        console.log('➡️ Pierwsze 20 znaków:', trimmedLine.substring(0, 20));

        const logRegex =
          /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\s+([A-Z]+):\s+(.+)$/;
        const match = trimmedLine.match(logRegex);

        if (match) {
          console.log('✅ Dopasowano:', match);
          const [, date, level, message] = match;
          return { date, level, message };
        } else {
          console.log('❌ Niedopasowano:', trimmedLine);
        }

        return { date: '', level: 'UNKNOWN', message: trimmedLine };
      })
    : [];
});
</script>

<template>
  <div class="log-details-page">
    <h1>Log: {{ filename }}</h1>
    <pre v-if="logContent">
      <template v-for="(log, index) in formattedLogs" :key="index">
        <div class="log-entry">
            <span class="log-date">{{ log.date }}</span>
            <span :class="['log-level', log.level.toLowerCase()]">{{ log.level }}</span>
            <span class="log-message">{{ log.message }}</span>
        </div>
      </template>
    </pre>
    <p v-else>Nie znaleziono treści logu.</p>
  </div>
</template>

<style lang="scss" scoped>
.log-details-page {
  pre {
    text-align: left;
    padding: 15px;
    border-radius: 5px;
    white-space: pre-wrap;
    word-wrap: break-word;
    font-family: monospace;
    font-size: 14px;
    line-height: 1.4;
  }

  .log-entry {
    display: flex;
    flex-direction: column;
    align-items: flex-start; /* Upewnia się, że linie są równo */
    gap: 10px; /* Dodaje odstęp między elementami */
  }

  .log-date {
    color: #bbbbbb; /* Szary kolor dla daty */
    margin-right: 10px;
  }

  .log-level {
    font-weight: bold;
    margin-right: 10px;
  }

  .log-level.info {
    color: #00aaff; /* Niebieski */
  }

  .log-level.error {
    color: #ff4444; /* Czerwony */
  }

  .log-level.success {
    color: #44ff44; /* Zielony */
  }

  .log-message {
    flex: 1; /* Zapobiega przesuwaniu się na lewo */
    white-space: pre-wrap;
    word-wrap: break-word;
    max-width: 100%;
  }
}
</style>
