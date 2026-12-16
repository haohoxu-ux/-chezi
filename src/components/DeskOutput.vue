<script setup lang="ts">
import {ref,onMounted} from 'vue'
import {Copy,Check,Printer} from 'lucide-vue-next'
import type { Card } from '../data/agentWork'
const props=defineProps<{title:string;cards:Card[];online:boolean;printable?:boolean;letters?:boolean}>()
const panel=ref<HTMLElement>()
onMounted(()=>{
  if(panel.value && panel.value.getBoundingClientRect().top<0 && !panel.value.closest('details')) panel.value.scrollIntoView({block:'start'})
})
const copied=ref(-2),error=ref('')
async function copy(i=-1){
  const body=i===-1?[props.title,...props.cards.map(c=>c.title+'\n'+c.body)].join('\n\n'):props.cards[i].body
  try{
    await navigator.clipboard.writeText(body)
    copied.value=i;error.value=''
    setTimeout(()=>copied.value=-2,1800)
  }catch{error.value='当前浏览器未允许复制，请选中文字复制。'}
}
function printReport(){window.print()}
</script>
<template>
  <div ref="panel" class="desk-output" :class="{'desk-print':printable}">
    <div class="desk-row"><h2>{{title}}</h2>
      <div class="desk-tools">
        <button type="button" @click="copy()"><component :is="copied===-1?Check:Copy" :size="15"/>{{copied===-1?'已复制':'复制全部'}}</button>
        <button v-if="printable" type="button" @click="printReport"><Printer :size="15"/>打印 / 存为 PDF</button>
      </div>
    </div>
    <small v-if="!online">本地示例 · 未调用 AI，内容仅供预览</small>
    <p v-if="error" role="alert">{{error}}</p>
    <article v-for="(c,i) in cards" :key="i">
      <div class="desk-row"><h3><b>{{letters?'ABC'[i]:String(i+1).padStart(2,'0')}}</b>{{c.title}}</h3>
        <button type="button" :aria-label="'复制'+c.title" @click="copy(i)"><component :is="copied===i?Check:Copy" :size="15"/></button></div>
      <small v-if="c.tag">{{c.tag}}</small>
      <p>{{c.body}}</p>
    </article>
  </div>
</template>
