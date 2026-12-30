<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import axios, { AxiosError } from 'axios';
import type {
  FormInst,
  FormItemRule,
  FormValidationError,
  FormRules,
} from 'naive-ui';
import {
  useMessage,
  NFormItem,
  NForm,
  NInput,
  NButton,
  NCheckbox,
} from 'naive-ui';
import { useSessionStore } from '../stores/session';
import { useWindowSize } from '@vueuse/core';

const { width } = useWindowSize();

const router = useRouter();

const formRef = ref<FormInst | null>(null);

const sessionStore = useSessionStore();

interface ModelType {
  login: string | null;
  password: string | null;
  rememberMe: boolean;
}

const logInData = ref<ModelType>({
  login: null,
  password: null,
  rememberMe: false,
});

const message = useMessage();

const logginInProgress = ref(false);

const login = async () => {
  if (!logginInProgress.value) {
    formRef.value?.validate(
      async (errors: Array<FormValidationError> | undefined) => {
        logginInProgress.value = true;
        if (!errors) {
          const logInMessage = message.create('Logowanie', {
            type: 'loading',
          });

          try {
            const response = await axios.post('/auth/login', logInData.value);

            if (response.status === 200) {
              sessionStore.$patch({
                session: response.data.user,
              });
              logInMessage.type = 'success';
              logInMessage.content = 'Pomyślnie zalogowano';
              console.log(response.data.user);
              if (sessionStore.isWarehouse) {
                router.push('/to-pack');
              } else if (sessionStore.isProduction) {
                router.push('/');
              } else if (sessionStore.isAdmin) {
                router.push('/admin-statistics');
              } else {
                router.push('/statistics');
              }
              logginInProgress.value = false;
            }
          } catch (e) {
            if (e instanceof AxiosError) {
              logInMessage.type = 'error';
              if (e.response?.status === 401) {
                logInMessage.content = `Niepoprawne dane logowania!`;
              } else if (e.response) {
                logInMessage.content = `Nie udało się zalogować (status: ${e.response.status}, ${e.response.data.message})!`;
              } else {
                logInMessage.content =
                  'Nie udało się zalogować, spróbuj ponownie później!';
              }
            }

            logginInProgress.value = false;
          }
        } else {
          message.error('Najpierw należy poprawnie uzupełnić formularz!');
          logginInProgress.value = false;
        }
      },
    );
  }
};

const rules: FormRules = {
  login: [
    {
      required: true,
      validator(_rule: FormItemRule, value: string) {
        if (!value) {
          return new Error('Login jest wymagany!');
        }
        return true;
      },
      trigger: ['input', 'blur'],
    },
  ],
  password: [
    {
      required: true,
      validator(_rule: FormItemRule, value: string) {
        if (!value) {
          return new Error('Hasło jest wymagane!');
        }
        return true;
      },
      trigger: ['input', 'blur'],
    },
  ],
};
</script>

<template>
  <h1>Zaloguj się</h1>
  <n-form
    :size="width < 720 ? 'medium' : 'large'"
    ref="formRef"
    :model="logInData"
    :rules="rules"
  >
    <n-form-item path="login" label="Login">
      <n-input
        v-model:value="logInData.login"
        type="text"
        placeholder="Login baselinker"
        @keydown.enter.prevent
        :input-props="{ autocomplete: 'login' }"
      ></n-input>
    </n-form-item>
    <n-form-item path="password" label="Hasło">
      <n-input
        v-model:value="logInData.password"
        type="password"
        placeholder="Hasło"
        show-password-on="click"
        @keydown.enter.prevent
        :input-props="{ autocomplete: 'password' }"
      ></n-input>
    </n-form-item>
    <n-checkbox v-model:checked="logInData.rememberMe"
      >Zapamiętaj mnie</n-checkbox
    >
    <div class="button-wrapper">
      <n-button round type="primary" @click.prevent="login"
        >Zaloguj się</n-button
      >
    </div>
  </n-form>
</template>

<style lang="scss" scoped>
.button-wrapper {
  padding-top: 1rem;
}
</style>
