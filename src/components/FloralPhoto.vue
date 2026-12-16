<script setup lang="ts">
import type { FloralLook } from '../../pricing/floral.mjs'

defineProps<{look:FloralLook; lazy?:boolean}>()
</script>

<template>
  <span class="floral-photo">
    <img :src="'/assets/floral/'+look.id+'.jpg'" :alt="look.vehicle+'头车的'+look.name+'花艺效果图'"
      :loading="lazy?'lazy':undefined" decoding="async" width="1460" height="1078">
  </span>
</template>

<style scoped>
.floral-photo{
  display:block;position:relative;isolation:isolate;overflow:hidden;
  aspect-ratio:1.635;background:#211b19;
}
.floral-photo img{
  display:block;position:absolute;top:0;left:-41.25%;width:141.25%;height:auto;max-width:none;
  transition:transform .5s ease;
}
@media (hover:hover) and (prefers-reduced-motion:no-preference){
  button:hover .floral-photo img{transform:scale(1.025);transform-origin:69% 30%}
}
</style>
