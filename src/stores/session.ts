import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import axios, { type AxiosError } from 'axios';

export const useSessionStore = defineStore('session', () => {
  const session = ref<any>(undefined);
  const sessionLoaded = ref<boolean>(false);
  let latestRequestId = 0;

  const isAuthenticated = computed(() => !!session.value?.user);
  const isAdmin = computed(
    () =>
      isAuthenticated.value &&
      session.value.user.permissionLevel.includes('admin'),
  );
  const isShop = computed(
    () =>
      isAuthenticated.value &&
      session.value.user.permissionLevel.includes('shop'),
  );
  const isWarehouse = computed(
    () =>
      isAuthenticated.value &&
      (session.value.user.permissionLevel.includes('warehouse') || isShop.value),
  );
  const isProduction = computed(
    () => isAuthenticated.value && session.value.user.department,
  );

  const fetchSession = async () => {
    const requestId = ++latestRequestId;
    const previousSession = session.value;
    const isCurrent = () =>
      requestId === latestRequestId && session.value === previousSession;

    try {
      const response = await axios.get('/users/me');
      if (!isCurrent()) return;

      session.value = response.data.currentSession;
      sessionLoaded.value = true;
    } catch (e) {
      if (!isCurrent()) return;

      const status = (e as AxiosError)?.response?.status;
      if (status === 401 || status === 403) {
        session.value = undefined;
      }
      sessionLoaded.value = false;
    }
  };

  return {
    session,
    fetchSession,
    sessionLoaded,
    isAuthenticated,
    isAdmin,
    isWarehouse,
    isProduction,
    isShop,
  };
});
