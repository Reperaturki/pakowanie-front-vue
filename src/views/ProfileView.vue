<script setup lang="ts">
import { useSessionStore } from '../stores/session';
import {
  NInput,
  NForm,
  NFormItem,
  NRow,
  NCol,
  NButton,
  NModal,
  useMessage,
  NAlert,
} from 'naive-ui';
import type {
  FormInst,
  FormItemInst,
  FormItemRule,
  FormValidationError,
  FormRules,
} from 'naive-ui';
import { useWindowSize } from '@vueuse/core';
import { noSpaces } from '../helpers';
import { ref } from 'vue';
import moment from 'moment';
import axios, { AxiosError } from 'axios';

const { width } = useWindowSize();

const sessionStore = useSessionStore();

const message = useMessage();

const newPasswordFormRef = ref<FormInst | null>(null);
const rPasswordFormItemRef = ref<FormItemInst | null>(null);

const sudoModeActive = ref<boolean>(false);

const checkSudoMode = () => {
  const expires = sessionStore.session?.sudoModeExpires;
  sudoModeActive.value = !!expires && moment(expires).isAfter(moment());
};

const modalActive = ref<boolean>(false);

const password = ref<string | null>(null);

interface ModelType {
  password: string | null;
  rePassword: string | null;
}

const model = ref<ModelType>({
  password: null,
  rePassword: null,
});

const handlePasswordInput = () => {
  if (model.value.rePassword) {
    rPasswordFormItemRef.value?.validate({ trigger: 'password-input' });
  }
};

const validatePasswordStartsWith = (
  rule: FormItemRule,
  value: string,
): boolean => {
  return (
    !!model.value?.password &&
    model.value.password.startsWith(value) &&
    model.value.password.length >= value.length
  );
};

const validatePasswordSame = (rule: FormItemRule, value: string): boolean => {
  return value === model.value?.password;
};

const rules: FormRules = {
  password: [
    {
      required: true,
      validator(_rule: FormItemRule, value: string) {
        if (!value) {
          return new Error('Hasło jest wymagane');
        } else if (!(value.length >= 8)) {
          return new Error('Hasło musi składać się z przynajmniej 8 znaków');
        } else if (!/[a-z]+/.test(value)) {
          return new Error('Hasło musi zawierać małą literę');
        } else if (!/[A-Z]+/.test(value)) {
          return new Error('Hasło musi zawierać dużą literę');
        } else if (!/[0-9]+/.test(value)) {
          return new Error('Hasło musi zawierać cyfrę');
        } else if (!/[`!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~]+/.test(value)) {
          return new Error('Hasło musi zawierać znak specjalny');
        }
        return true;
      },
      trigger: ['input', 'blur'],
    },
  ],
  rePassword: [
    {
      required: true,
      message: 'Powtórz hasło',
      trigger: ['input', 'blur'],
    },
    {
      validator: validatePasswordStartsWith,
      message: 'Podane hasła nie są takie same!',
      trigger: 'input',
    },
    {
      validator: validatePasswordSame,
      message: 'Podane hasła nie są takie same!',
      trigger: ['blur', 'password-input'],
    },
  ],
};

const activateSudoMode = async () => {
  if (!password.value) {
    message.error('Podaj obecne hasło!');
    return;
  }
  try {
    const response = await axios.post('/auth/activate-sudo-mode', {
      password: password.value,
    });

    if (response.status === 200) {
      password.value = null;
      await sessionStore.fetchSession();
      if (!sessionStore.sessionLoaded) {
        sudoModeActive.value = false;
        message.error('Nie udało się odświeżyć sesji.');
        return;
      }
      checkSudoMode();
      if (sudoModeActive.value) {
        message.success('Możesz teraz zmienić hasło!');
      }
    }
  } catch (e) {
    if (e instanceof AxiosError) {
      if (e.response?.status === 403) {
        message.error('Podane hasło nie jest poprawne!');
      } else if (e.response?.status === 422) {
        message.error('Należy podać hasło!');
      } else {
        message.error(
          `Wystąpił błąd, spróbuj ponownie później. Status: ${e.response?.status}, ${e.response?.data}`,
        );
      }
    }
  }
};

const handleSubmit = async () => {
  newPasswordFormRef.value?.validate(
    async (errors: Array<FormValidationError> | undefined) => {
      if (!errors) {
        try {
          const response = await axios.post(
            '/auth/change-password',
            model.value,
          );

          if (response.status === 200) {
            message.success('Hasło zostało zmienione!');
            modalActive.value = false;
            model.value = { password: null, rePassword: null };
          }
        } catch (e) {
          if (e instanceof AxiosError) {
            if (e.status === 409) {
              message.error('Tryb superużytkownika nie został aktywowany!');
            } else if (e.status === 422) {
              message.error('Należy poprawnie uzupełnić formularz');
            } else if (e.response) {
              message.error(
                `Wystąpił błąd: (Status: ${e.response.status}, ${e.response.data})`,
              );
            } else {
              message.error(
                'Wystąpił niezidentyfikowany błąd, spróbuj ponownie później!',
              );
            }
          }
        }
      } else {
        message.error('Najpierw należy uzupełnić wymagane pola!');
      }
    },
  );
};
</script>

<template>
  <div v-if="sessionStore.isAuthenticated" class="profile-page-wrapper">
    <h1>Witaj, {{ sessionStore.session.user.firstName }}!</h1>
    <n-form
      :size="width < 720 ? 'medium' : 'large'"
      :model="model"
    >
      <n-form-item label="Login">
        <n-input disabled :value="sessionStore.session.user.login"></n-input>
      </n-form-item>
      <n-row :gutter="[0, 24]" justify-content="space-between">
        <n-col :span="11">
          <n-form-item label="Imię">
            <n-input
              disabled
              :value="sessionStore.session.user.firstName"
            ></n-input>
          </n-form-item>
        </n-col>
        <n-col :span="11">
          <n-form-item label="Nazwisko">
            <n-input
              disabled
              :value="sessionStore.session.user.lastName"
            ></n-input>
          </n-form-item>
        </n-col>
      </n-row>
      <n-form-item label="Poziom uprawnień">
        <n-input
          disabled
          :value="
            sessionStore.session.user.permissionLevel.includes('admin')
              ? 'Administrator'
              : sessionStore.session.user.permissionLevel.includes('warehouse')
              ? 'Magazyn'
              : sessionStore.session.user.permissionLevel.includes('shop')
              ? 'Sklep'
              : 'Pracownik'
          "
        ></n-input>
      </n-form-item>
      <n-form-item label="Identyfikator konta">
        <n-input disabled :value="sessionStore.session.user.id"></n-input>
      </n-form-item>
    </n-form>
    <n-button @click="modalActive = true" type="warning" ghost
      >Zmień hasło</n-button
    >
    <n-modal v-model:show="modalActive" :mask-closable="false" preset="dialog">
      <template #header>Zmiana hasła</template>
      <div class="modal-content-wrapper">
        <div class="enter-sudo-mode" v-if="sudoModeActive === false">
          <p>Podaj obecne hasło</p>
          <n-input
            type="password"
            v-model:value="password"
            placeholder="Hasło"
            :input-props="{ autocomplete: 'password' }"
          ></n-input>
        </div>
        <div class="new-password-form-wrapper" v-else>
          <n-alert type="warning" title="Uwaga!">
            Zmiana hasła spowoduje wylogowanie ze wszystkich urządzeń!
          </n-alert>
          <h4>Podaj nowe hasło</h4>
          <n-form ref="newPasswordFormRef" :model="model" :rules="rules">
            <n-form-item path="password" label="Nowe hasło">
              <n-input
                v-model:value="model.password"
                type="password"
                @keydown.enter.prevent
                @input="handlePasswordInput"
                minlength="8"
                maxlength="128"
                placeholder="Nowe hasło"
                :allow-input="noSpaces"
                show-password-on="click"
                :input-props="{ autocomplete: 'new-password' }"
              ></n-input>
            </n-form-item>
            <n-form-item path="rePassword" label="Powtórz nowe hasło">
              <n-input
                v-model:value="model.rePassword"
                type="password"
                @keydown.enter.prevent
                minlength="8"
                maxlength="128"
                placeholder="Powtórz Hasło"
                show-password-on="click"
                :allow-input="noSpaces"
                :input-props="{ autocomplete: 'off' }"
              >
              </n-input>
            </n-form-item>
          </n-form>
        </div>
      </div>
      <template #action v-if="sudoModeActive === false">
        <n-button ghost @click="modalActive = false">Anuluj</n-button>
        <n-button type="primary" @click="activateSudoMode">
          Przejdź dalej
        </n-button>
      </template>
      <template #action v-else>
        <n-button ghost @click="modalActive = false">Anuluj</n-button>
        <n-button type="primary" ghost @click.prevent="handleSubmit"
          >Zmień hasło</n-button
        >
      </template>
    </n-modal>
  </div>
  <p v-else>Sesja wygasła. <router-link to="/login">Zaloguj się ponownie</router-link></p>
</template>

<style lang="scss" scoped></style>
