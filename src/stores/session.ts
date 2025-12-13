import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import axios from 'axios';

export const useSessionStore = defineStore('session', () => {
  const session = ref<any>(undefined);
  const sessionLoaded = ref<boolean>(false);

  const isAuthenticated = computed(() => !!session.value?.user);
  const isAdmin = computed(
    () =>
      isAuthenticated.value &&
      session.value.user.permissionLevel.includes('admin'),
  );
  const isWarehouse = computed(
    () =>
      isAuthenticated.value &&
      (session.value.user.permissionLevel.includes('warehouse') ||
        session.value.user.permissionLevel.includes('shop')),
  );
  const isProduction = computed(
    () => isAuthenticated.value && session.value.user.department,
  );
  const isShop = computed(
    () =>
      isAuthenticated.value &&
      session.value.user.permissionLevel.includes('shop'),
  );

  const fetchSession = async () => {
    try {
      const response = await axios.get('/users/me');
      session.value = response.data.currentSession;
      sessionLoaded.value = true;
    } catch (e) {
      sessionLoaded.value = false;
      return;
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
