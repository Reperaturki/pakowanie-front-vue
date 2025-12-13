import { createWebHistory, createRouter } from 'vue-router';
import { useUtilsStore, NavigationStatus } from '../stores/utils';
import { useSessionStore } from '../stores/session';

const routes = [
  {
    path: '/',
    name: 'Home',
    component: () => import('../views/HomeView.vue'),
  },
  {
    path: '/login',
    name: 'Login',
    component: () => import('../views/LoginView.vue'),
  },
  {
    path: '/statistics',
    name: 'Statistics',
    component: () => import('../views/StatisticsView.vue'),
  },
  {
    path: '/sign-up',
    name: 'SignUp',
    component: () => import('../views/SignUpView.vue'),
  },
  {
    path: '/admin-statistics',
    name: 'AdminStatistics',
    component: () => import('../views/AdminStatisticsView.vue'),
  },
  {
    path: '/profile',
    name: 'Profile',
    component: () => import('../views/ProfileView.vue'),
  },
  {
    path: '/to-pack',
    name: 'ToPack',
    component: () => import('../views/ToBePackedView.vue'),
  },
  {
    path: '/shortages',
    name: 'Shortages',
    component: () => import('../views/ShortagesView.vue'),
  },
  {
    path: '/logs',
    name: 'Logs',
    component: () => import('../views/LogsView.vue'),
  },
  {
    path: '/logs/:filename',
    name: 'LogDetails',
    component: () => import('../views/LogDetailsView.vue'),
  },
  {
    path: '/:pathmatch(.*)*',
    name: 'NotFound',
    component: () => import('../views/PageNotFoundView.vue'),
  },
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
});

router.beforeEach(async (_to, _from) => {
  const utilsStore = useUtilsStore();
  const sessionStore = useSessionStore();

  if (!sessionStore.sessionLoaded) {
    await sessionStore.fetchSession();
  }

  if (
    sessionStore.isAuthenticated &&
    (_to.name === 'Login' || _to.name === 'SignUp')
  ) {
    return { name: 'Home' };
  }

  if (!sessionStore.isAuthenticated && _to.name === 'Statistics') {
    return { name: 'Login' };
  }

  if (!sessionStore.isAuthenticated && _to.name === 'Profile') {
    return { name: 'Login' };
  }

  if (!sessionStore.isAuthenticated && _to.name === 'Shortages') {
    return { name: 'Login' };
  }

  if (
    sessionStore.isProduction &&
    (_to.name === 'Statistics' || _to.name === 'AdminStatistics')
  ) {
    return { name: 'Shortages' };
  }

  if (
    !sessionStore.isAdmin &&
    !sessionStore.isWarehouse &&
    _to.name === 'AdminStatistics'
  ) {
    return { name: 'Statistics' };
  }

  if (
    (sessionStore.isAdmin || sessionStore.isWarehouse) &&
    _to.name === 'Statistics'
  ) {
    return { name: 'AdminStatistics' };
  }

  if (!sessionStore.isWarehouse && _to.name === 'ToPack') {
    return { name: 'Home' };
  }

  if (
    !sessionStore.isAdmin &&
    (_to.name === 'Logs' || _to.name === 'LogDetails')
  ) {
    return { name: 'Home' };
  }

  utilsStore.$patch({
    navigationStatus: NavigationStatus.inProgress,
  });
});

router.afterEach((_to, _from, failure) => {
  const utilsStore = useUtilsStore();

  if (failure) {
    utilsStore.$patch({
      navigationStatus: NavigationStatus.failed,
    });
  } else {
    utilsStore.$patch({
      navigationStatus: NavigationStatus.success,
    });
  }
});

export default router;
