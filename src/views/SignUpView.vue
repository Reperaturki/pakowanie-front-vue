<script setup lang="ts">
import { ref } from 'vue';
import type {
  FormInst,
  FormItemRule,
  FormValidationError,
  FormRules,
  FormItemInst,
} from 'naive-ui';
import {
  useMessage,
  NFormItem,
  NForm,
  NInput,
  NButton,
  NRow,
  NCol,
} from 'naive-ui';
import { noSpaces } from '../helpers';
import axios, { AxiosError } from 'axios';
import { useRouter } from 'vue-router';
import { useWindowSize } from '@vueuse/core';

const { width } = useWindowSize();

const formRef = ref<FormInst | null>(null);
const rPasswordFormItemRef = ref<FormItemInst | null>(null);

interface ModelType {
  login: string | null;
  firstName: string | null;
  lastName: string | null;
  password: string | null;
  rePassword: string | null;
}

const model = ref<ModelType>({
  login: null,
  firstName: null,
  lastName: null,
  password: null,
  rePassword: null,
});

const message = useMessage();

const router = useRouter();

const handleSubmit = async () => {
  formRef.value?.validate(
    async (errors: Array<FormValidationError> | undefined) => {
      if (!errors) {
        const signUpMessage = message.create('Tworzenie konta', {
          type: 'loading',
        });
        try {
          const response = await axios.post('/auth/sign-up', model.value);

          if (response.status === 201) {
            signUpMessage.type = 'success';
            signUpMessage.content = 'Konto zostało utworzone';
            router.push('/login');
          }
        } catch (e) {
          if (e instanceof AxiosError) {
            signUpMessage.type = 'error';
            if (e.response?.status === 422) {
              signUpMessage.content = `Błędne dane rejestracji: ${e.response.data}`;
            } else if (e.response) {
              signUpMessage.content = `Nie udało się założyć konta: ${e.response.status}, ${e.response.data}`;
            } else {
              signUpMessage.content =
                'Nie udało się założyć konta, spróbuj ponownie później!';
            }
          }
        }
      } else {
        message.error('Najpierw należy poprawnie uzupełnić formularz!');
      }
    },
  );
};

const handlePasswordInput = () => {
  if (model.value?.rePassword) {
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
  login: [
    {
      required: true,
      validator(rule: FormItemRule, value: string) {
        if (!value) {
          return new Error('Login jest wymagany!');
        }
        return true;
      },
      trigger: ['input', 'blur'],
    },
  ],
  firstName: [
    {
      required: true,
      validator(rule: FormItemRule, value: string) {
        if (!value) {
          return new Error('Imię jest wymagane!');
        }
        return true;
      },
      trigger: ['input', 'blur'],
    },
  ],
  lastName: [
    {
      required: true,
      validator(rule: FormItemRule, value: string) {
        if (!value) {
          return new Error('Nazwisko jest wymagane!');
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
</script>

<template>
  <h1>Zarejestruj się</h1>
  <n-form
    :size="width < 720 ? 'medium' : 'large'"
    ref="formRef"
    :model="model"
    :rules="rules"
  >
    <n-form-item path="login" label="Login">
      <n-input
        v-model:value="model.login"
        @keydown.enter.prevent
        maxlength="50"
        placeholder="Login baselinker"
        :allow-input="noSpaces"
        :input-props="{ autocomplete: 'login' }"
      ></n-input>
    </n-form-item>
    <n-row :gutter="[0, 24]" justify-content="space-between">
      <n-col :span="11">
        <n-form-item path="firstName" label="Imię">
          <n-input
            v-model:value="model.firstName"
            @keydown.enter.prevent
            maxlength="50"
            placeholder="Imię"
            :allow-input="noSpaces"
            :input-props="{ autocomplete: 'given-name' }"
          ></n-input>
        </n-form-item>
      </n-col>
      <n-col :span="11">
        <n-form-item path="lastName" label="Nazwisko">
          <n-input
            v-model:value="model.lastName"
            @keydown.enter.prevent
            maxlength="50"
            placeholder="Nazwisko"
            :allow-input="noSpaces"
            :input-props="{ autocomplete: 'family-name' }"
          ></n-input>
        </n-form-item>
      </n-col>
    </n-row>
    <n-form-item path="password" label="Hasło">
      <n-input
        v-model:value="model.password"
        type="password"
        @keydown.enter.prevent
        @input="handlePasswordInput"
        minlength="8"
        maxlength="128"
        placeholder="Hasło"
        :allow-input="noSpaces"
        show-password-on="click"
        :input-props="{ autocomplete: 'new-password' }"
      >
      </n-input>
    </n-form-item>
    <n-form-item path="rePassword" first label="Powtórz hasło">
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
    <div class="submit-wrapper">
      <n-button round type="primary" large @click.prevent="handleSubmit">
        Zarejestruj się
      </n-button>
    </div>
  </n-form>
</template>

<style lang="scss" scoped>
.n-form-item.tos {
  grid-template-areas:
    'blank'
    'feedback';
}
</style>
