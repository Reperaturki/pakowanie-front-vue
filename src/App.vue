<script setup lang="ts">
import { ref, onMounted, h } from 'vue';
import {
  NConfigProvider,
  NMessageProvider,
  NLoadingBarProvider,
  NDialogProvider,
  NNotificationProvider,
  GlobalThemeOverrides,
  darkTheme,
  lightTheme,
} from 'naive-ui';
import type { GlobalTheme, MessageProviderProps } from 'naive-ui';
import { usePreferredColorScheme } from '@vueuse/core';
import AppWrapper from './views/AppWrapper.vue';
import { useSessionStore } from './stores/session';

const sessionStore = useSessionStore();

onMounted(async () => {
  await sessionStore.fetchSession();
});

const preferedColorScheme = usePreferredColorScheme();

const theme = ref<GlobalTheme>(
  preferedColorScheme.value === 'dark' ? darkTheme : lightTheme,
);

const themeOverrides: GlobalThemeOverrides = {
  common: {
    baseColor: preferedColorScheme.value === 'dark' ? '#242424' : '#FFFFFFDE',
  },
  Drawer: {
    color: preferedColorScheme.value === 'dark' ? '#242424' : '#FFFFFFDE',
  },
  Dropdown: {
    color: preferedColorScheme.value === 'dark' ? '#242424' : '#FFFFFFDE',
  },
  Table: {
    tdColorStriped:
      preferedColorScheme.value === 'dark' ? '#242424' : '#FFFFFFDE',
    tdColor: preferedColorScheme.value === 'dark' ? '#282828' : '#EEEEEEDE',
    thColor: preferedColorScheme.value === 'dark' ? '#222222' : '#CFCFCFDE',
  },
};

const messagePlacement = ref<MessageProviderProps['placement']>('top');
</script>

<template>
  <div class="main">
    <n-config-provider :theme="theme" :theme-overrides="themeOverrides">
      <n-loading-bar-provider>
        <n-message-provider :placement="messagePlacement" :max="1">
          <n-dialog-provider>
            <n-notification-provider :max="1">
              <AppWrapper />
            </n-notification-provider>
          </n-dialog-provider>
        </n-message-provider>
      </n-loading-bar-provider>
    </n-config-provider>
  </div>
</template>

<style scoped lang="scss"></style>
