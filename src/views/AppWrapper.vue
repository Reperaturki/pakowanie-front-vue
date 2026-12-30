<script setup lang="ts">
import { RouterView, useRouter } from 'vue-router';
import { useLoadingBar, NBackTop, useNotification, NButton } from 'naive-ui';
import { useUtilsStore } from '../stores/utils';
import Navbar from '../components/navbar.vue';
import { h, onMounted, onBeforeUnmount } from 'vue';
import { useSessionStore } from '../stores/session';
import socket from '../socket';

const loadingBar = useLoadingBar();

const utilsStore = useUtilsStore();

const notification = useNotification();

const sessionStore = useSessionStore();

const router = useRouter();

utilsStore.$subscribe((_mutation, state) => {
  switch (state.navigationStatus) {
    case 'inProgress':
      loadingBar.start();
      break;
    case 'success':
      loadingBar.finish();
      break;
    case 'failed':
      loadingBar.error();
      break;
    default:
      loadingBar.error();
      break;
  }
});

let timer: ReturnType<typeof setTimeout>;
let unsubscribe: (() => void) | undefined;

onBeforeUnmount(() => {
  clearTimeout(timer);
  unsubscribe?.();
});

onMounted(() => {
  timer = setTimeout(() => {
    if (sessionStore.isWarehouse) {
      const notifyOrder = () => {
        playNofiticationSound();
        const n = notification.create({
          title: 'Nowe zamówienie!',
          content: 'Pojawiło się nowe zamówienie do spakowania!',
          closable: true,
          type: 'warning',
          action: () =>
            h(
              NButton,
              {
                type: 'primary',
                onClick: () => {
                  n.destroy();
                  router.push('/to-pack');
                },
              },
              {
                default: 'Przejdź do listy zamówień',
              },
            ),
        });
      };
      socket.on('newOrder', notifyOrder);
      unsubscribe = () => socket.off('newOrder', notifyOrder);
    }
  }, 2000);
});

const playNofiticationSound = () => {
  const notificationSound = new Audio('/notification.mp3');
  notificationSound.play();
};
</script>

<template>
  <div class="app-wrapper-view">
    <nav>
      <Navbar />
    </nav>
    <router-view class="page-wrapper" />
    <n-back-top :right="10" :bottom="10" />
  </div>
</template>

<style lang="scss" scoped>
nav {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  z-index: 1000;
  background-color: #242424;
  height: 5rem;
  @media (prefers-color-scheme: light) {
    background-color: #ffffff;
  }
}
.page-wrapper {
  padding-top: 5rem;
}
</style>
