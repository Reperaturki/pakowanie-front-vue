<script setup lang="ts">
import { NButton } from 'naive-ui';
</script>

<template>
  <div class="page-not-found-wrapper">
    <h1>404</h1>
    <h3>Strona którą próbujesz odwiedzić nie istnieje!</h3>
    <n-button @click="$router.push('/')" type="info" ghost
      >Wróć na stronę główną</n-button
    >
  </div>
</template>

<style lang="scss" scoped></style>
