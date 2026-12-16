<script setup lang="ts">
import {ref} from 'vue'
import {ImagePlus,X} from 'lucide-vue-next'
import {preparePortrait} from '../data/weddingPoster'
const photos=defineModel<string[]>({required:true})
const props=defineProps<{max:number;label:string}>()
const loading=ref(false),error=ref('')
async function upload(e:Event){
  const field=e.target as HTMLInputElement
  const files=Array.from(field.files??[])
  field.value=''
  if(!files.length) return
  error.value='';loading.value=true
  try{
    if(photos.value.length+files.length>props.max) throw new Error('最多选择 '+props.max+' 张图片')
    const result:string[]=[]
    for(const f of files){
      if(!['image/jpeg','image/png','image/webp'].includes(f.type) || f.size>15*1024*1024) throw new Error('请选择不超过 15 MB 的 JPG、PNG 或 WebP 图片')
      result.push(await preparePortrait(f))
    }
    photos.value=[...photos.value,...result]
  }catch(e){error.value=(e as Error).message}
  finally{loading.value=false}
}
</script>
<template>
  <div class="desk-pics">
    <figure v-for="(p,i) in photos" :key="i"><img :src="p" :alt="'参考图 '+(i+1)">
      <button type="button" :disabled="loading" :aria-label="'移除第 '+(i+1)+' 张'" @click="photos=photos.filter((_,n)=>n!==i);error=''"><X :size="16"/></button>
    </figure>
    <label v-if="photos.length<max" class="desk-upload">
      <ImagePlus :size="24"/><strong>{{loading?'正在处理图片…':label}}</strong>
      <small>JPG / PNG / WebP · 最多 {{max}} 张</small>
      <input type="file" accept="image/jpeg,image/png,image/webp" multiple :disabled="loading" :aria-label="label" @change="upload">
    </label>
  </div>
  <p v-if="error" class="admin-error" role="alert">{{error}}</p>
</template>
