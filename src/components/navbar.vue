<script setup lang="ts">
import {
  NButton,
  useMessage,
  NAvatar,
  NDropdown,
  NText,
  NDrawer,
  NDrawerContent,
} from 'naive-ui';
import { useSessionStore } from '../stores/session';
import axios, { AxiosError } from 'axios';
import { useRouter } from 'vue-router';
import { useWindowSize } from '@vueuse/core';
import { h, ref } from 'vue';

const { width } = useWindowSize();

const sessionStore = useSessionStore();

const message = useMessage();

const router = useRouter();

const isDrawerOpen = ref<boolean>(false);

const toggleDrawer = () => {
  isDrawerOpen.value = !isDrawerOpen.value;
};

const renderProfileInfo = () => {
  return h(
    'div',
    {
      style:
        'display: flex; flex-direction: column; justify-content: center; padding: 8px 12px 10px 12px; font-size: 1.2rem;',
    },
    [
      h(NText, null, {
        default: () =>
          `Witaj, ${sessionStore.session.user.firstName} ${sessionStore.session.user.lastName}!`,
      }),
      h(NText, null, {
        default: () => `Twój login: ${sessionStore.session.user.login}`,
      }),
    ],
  );
};

const handleSelect = (key: string | number) => {
  if (key === 'logout') {
    logOut();
  }
  if (key === 'edit-profile') {
    router.push('/profile');
  }
};

const avatarOptions = [
  {
    key: 'header',
    type: 'render',
    render: renderProfileInfo,
  },
  {
    key: 'header-divider',
    type: 'divider',
  },
  {
    key: 'edit-profile',
    label: 'Edytuj profil',
  },
  {
    key: 'logout',
    label: 'Wyloguj się',
  },
];

const logOut = async () => {
  try {
    const response = await axios.post('auth/logout');
    if (response.status === 200) {
      message.success('Wylogowano pomyślnie!');
      sessionStore.$patch({
        session: undefined,
      });
      router.push('/');
    }
  } catch (e) {
    if (e instanceof AxiosError) {
      message.error(
        `Wystąpił błąd: ${e.response?.status}, ${e.response?.data}. Spróbuj ponownie później!`,
      );
    }
  }
};
</script>

<template>
  <div class="navbar-wrapper">
    <ul class="desktop-navigation" v-if="width >= 720">
      <li>
        <router-link to="/" class="router-link"> Strona główna</router-link>
      </li>
      <li
        v-if="
          !sessionStore.isAdmin &&
          sessionStore.isAuthenticated &&
          !sessionStore.isProduction
        "
      >
        <router-link to="/statistics" class="router-link"
          >Statystyki</router-link
        >
      </li>
      <li v-if="sessionStore.isAdmin">
        <router-link to="/admin-statistics" class="router-link"
          >Statystyki</router-link
        >
      </li>
      <li v-if="sessionStore.isWarehouse">
        <router-link to="/to-pack" class="router-link"
          >Do spakowania</router-link
        >
      </li>
      <li v-if="sessionStore.isAuthenticated">
        <router-link to="/shortages" class="router-link">Braki</router-link>
      </li>
      <li v-if="sessionStore.isAdmin">
        <router-link to="/logs" class="router-link">Logi</router-link>
      </li>
    </ul>
    <div>
      <div
        class="mobile-navigation-drawer-icon"
        v-if="width < 720"
        @click="toggleDrawer"
      >
        <div :class="{ line1: true, active: isDrawerOpen }"></div>
        <div :class="{ line2: true, active: isDrawerOpen }"></div>
        <div :class="{ line3: true, active: isDrawerOpen }"></div>
      </div>
      <n-drawer
        v-model:show="isDrawerOpen"
        placement="left"
        width="250"
        style="padding-top: 5rem"
      >
        <n-drawer-content>
          <div class="drawer-content-wrapper">
            <router-link to="/" class="router-link" @click="toggleDrawer">
              Strona główna</router-link
            >
            <!-- <router-link
              to="/statistics"
              class="router-link"
              v-if="!sessionStore.isAdmin && !sessionStore.isWarehouse"
              @click="toggleDrawer"
              >Statystyki</router-link
            >
            <router-link
              to="/admin-statistics"
              class="router-link"
              v-if="sessionStore.isAdmin || sessionStore.isWarehouse"
              @click="toggleDrawer"
              >Statystyki</router-link
            > -->
            <router-link
              :to="
                sessionStore.isAdmin || sessionStore.isWarehouse
                  ? '/admin-statistics'
                  : '/statistics'
              "
              v-if="!sessionStore.isProduction && sessionStore.isAuthenticated"
              :key="sessionStore.isAdmin || sessionStore.isWarehouse"
              class="router-link"
              @click="toggleDrawer"
              >Statystyki</router-link
            >
            <router-link
              to="/to-pack"
              class="router-link"
              @click="toggleDrawer"
              v-if="sessionStore.isWarehouse"
              >Do spakowania</router-link
            >
            <router-link
              to="/shortages"
              class="router-link"
              @click="toggleDrawer"
              v-if="sessionStore.isAuthenticated"
              >Braki</router-link
            >
            <router-link
              to="/logs"
              class="router-link"
              @click="toggleDrawer"
              v-if="sessionStore.isAdmin"
              >Logi</router-link
            >
          </div>
        </n-drawer-content>
      </n-drawer>
    </div>
    <div class="login-buttons" v-if="!sessionStore.isAuthenticated">
      <NButton
        :size="width < 720 ? 'medium' : 'large'"
        round
        @click="$router.push('/login')"
        >Zaloguj się</NButton
      >
      <NButton
        :size="width < 720 ? 'medium' : 'large'"
        secondary
        type="primary"
        round
        @click="$router.push('/sign-up')"
        >Zarejestruj się</NButton
      >
    </div>
    <div class="login-buttons" v-if="sessionStore.isAuthenticated">
      <!-- <NButton
        :size="width < 720 ? 'medium' : 'large'"
        ghost
        type="warning"
        round
        @click="logOut"
        >Wyloguj się</NButton
      > -->
      <n-dropdown
        :size="width < 720 ? 'medium' : 'huge'"
        placement="bottom-end"
        trigger="click"
        :options="avatarOptions"
        @select="handleSelect"
      >
        <n-avatar
          :size="width < 720 ? 'medium' : 52"
          round
          :style="{ color: '#63E2B7', backgroundColor: '#63E2B729' }"
          >{{ sessionStore.session.user.firstName[0]
          }}{{ sessionStore.session.user.lastName[0] }}</n-avatar
        >
      </n-dropdown>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.navbar-wrapper {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  .desktop-navigation {
    display: flex;
    gap: 2rem;
    align-items: center;
    justify-content: center;
    list-style: none;
    margin: 0;
    padding: 2rem;
    @media only screen and (max-width: 720px) {
      gap: 0.8rem;
      padding: 1.5rem 1rem;
    }
    li {
      font-size: 1.5rem;
      text-decoration: none;
      @media only screen and (max-width: 720px) {
        font-size: 1.2rem;
      }
    }
  }
  .mobile-navigation-drawer-icon {
    padding: 0 1rem;
    width: 30px;
    height: 20px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    cursor: pointer;
    div {
      height: 3px;
      background-color: rgba(255, 255, 255, 0.87);
      transition: all 0.3s ease;
      @media (prefers-color-scheme: light) {
        background-color: #242424;
      }
    }
    .line1.active {
      transform: rotate(45deg) translate(4px, 8px);
    }
    .line2.active {
      opacity: 0;
    }
    .line3.active {
      transform: rotate(-45deg) translate(4px, -8px);
    }
  }
  .login-buttons {
    height: 100%;
    padding: 0 2rem;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 1rem;
    @media only screen and (max-width: 720px) {
      padding: 1.5rem 1rem;
    }
  }
}
.drawer-content-wrapper {
  display: flex;
  flex-direction: column;
  align-items: start;
  gap: 1.2rem;
  .router-link {
    font-size: 1.5rem;
  }
}
.router-link.router-link-active.router-link-exact-active {
  color: #63e2b7;
}
.router-link {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  color: rgba(255, 255, 255, 0.87);
  text-decoration: none;
  @media (prefers-color-scheme: light) {
    color: #231547;
  }
  &:active {
    color: rgba(255, 255, 255, 0.87);
    @media (prefers-color-scheme: light) {
      color: #231547;
    }
  }
  &:visited {
    color: rgba(255, 255, 255, 0.87);
    @media (prefers-color-scheme: light) {
      color: #231547;
    }
  }
}
</style>
