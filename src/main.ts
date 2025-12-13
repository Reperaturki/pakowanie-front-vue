import { createApp } from 'vue';
import './style.css';
import App from './App.vue';
import router from './router';
import { createPinia } from 'pinia';
import axios from 'axios';
import VueBarcode from '@chenfengyuan/vue-barcode';

const API_URL = import.meta.env.VITE_API_URL;

axios.defaults.baseURL = API_URL;
axios.defaults.withCredentials = true;

const app = createApp(App);

app.component(VueBarcode.name!, VueBarcode);

app.use(createPinia()).use(router).mount('#app');
