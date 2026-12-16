<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { api } from '../data/wedding'
import { posterThemes, type PosterTemplate } from '../data/weddingPoster'
import { domestic302Endpoint } from '../../pricing/model-compatibility.mjs'

type PosterConfig={version:string;enabled:boolean;apiBase:string;model:string;prompt:string;hasKey:boolean}
const config=ref<PosterConfig>()
const domesticEndpoint=computed(()=>domestic302Endpoint(config.value?.apiBase))
const key=ref(''), clearKey=ref(false)
const busy=ref(false), error=ref(''), status=ref('')
const testing=ref<'connection'|'generation'|''>('')
const previewTemplate=ref<PosterTemplate>('convoy')
const result=ref<{ok:boolean;message:string;preview?:string}>()
watch([()=>config.value?.apiBase,()=>config.value?.model,()=>config.value?.prompt,key,clearKey,previewTemplate],()=>{result.value=undefined})

async function load(){
  busy.value=true;error.value='';status.value=''
  try{
    config.value=await api<PosterConfig>('admin/wedding-poster')
    key.value='';clearKey.value=false
  }catch(e){error.value=(e as Error).message}
  finally{busy.value=false}
}
async function save(){
  if(!config.value || busy.value || testing.value) return
  busy.value=true;error.value='';status.value=''
  try{
    config.value=await api<PosterConfig>('admin/wedding-poster',{...config.value,key:key.value,clearKey:clearKey.value})
    key.value='';clearKey.value=false
    status.value='婚礼海报设置已保存。'
  }catch(e){error.value=(e as Error).message}
  finally{busy.value=false}
}
async function testConnection(generate=false){
  const current=config.value
  if(!current || busy.value || testing.value) return
  testing.value=generate?'generation':'connection';result.value=undefined;error.value='';status.value=''
  try{
    result.value=await api<{ok:boolean;message:string;preview?:string}>('admin/wedding-poster/test',{
      apiBase:current.apiBase,model:current.model,version:current.version,key:key.value,clearKey:clearKey.value,generate,
      ...(generate?{prompt:current.prompt,template:previewTemplate.value}:{})
    })
  }catch(e){result.value={ok:false,message:(e as Error).message}}
  finally{testing.value=''}
}
onMounted(load)
</script>

<template>
  <form class="admin-box poster-config" @submit.prevent="save">
    <h2>婚礼海报服务</h2>
    <p class="admin-help">配置 Image 2 或兼容 OpenAI Images API 的服务。使用照片定制时，服务需支持图片编辑。</p>
    <p v-if="error" class="admin-error" role="alert">{{error}}</p>
    <p v-if="status" class="admin-notice" role="status">{{status}}</p>
    <fieldset v-if="config" :disabled="busy || !!testing">
      <label class="admin-checkbox"><input v-model="config.enabled" type="checkbox"> 开放提交方案后的婚礼海报生成</label>
      <div class="admin-form-grid">
        <div class="admin-service-field">
          <label>API 基础地址<input v-model.trim="config.apiBase" type="url" required maxlength="500" placeholder="https://api.openai.com/v1"></label>
          <button v-if="domesticEndpoint" type="button" class="admin-secondary" @click="config.apiBase=domesticEndpoint">使用 302.AI 国内节点</button>
        </div>
        <label>图像模型<input v-model.trim="config.model" required maxlength="150" placeholder="gpt-image-2"></label>
        <label>API 密钥<input v-model.trim="key" type="password" autocomplete="new-password" maxlength="512"
          :placeholder="config.hasKey?'已保存，留空保留':'输入图像服务的 API Key'"></label>
        <label v-if="config.hasKey" class="admin-checkbox"><input v-model="clearKey" type="checkbox" :disabled="!!key"> 清除已保存密钥</label>
      </div>
      <p class="admin-help">密钥保存在服务端。生成时，用户确认的婚礼信息和授权上传的人像会发送到这个地址。</p>
      <label>海报提示词<textarea v-model="config.prompt" rows="12" required maxlength="24000"></textarea></label>
      <p class="admin-help">保存后，新海报的版式、风格和文案会使用这段提示词。</p>
      <label class="poster-preview-template">试生成模板
        <select v-model="previewTemplate">
          <option v-for="(theme,id) in posterThemes" :key="id" :value="id">{{theme.label}}</option>
        </select>
      </label>
      <div class="admin-service-actions">
        <button type="submit">保存海报设置</button>
        <button class="admin-secondary" type="button" @click="testConnection()">{{testing==='connection'?'正在测试…':'测试连接'}}</button>
        <button class="admin-secondary" type="button" @click="testConnection(true)">{{testing==='generation'?'正在试生成…':'试生成一张（可能扣费）'}}</button>
      </div>
      <p class="admin-help admin-service-help">连接测试只查模型列表。试生成用当前提示词和示例婚礼信息，可以先测再保存。</p>
    </fieldset>
    <p v-else-if="busy" role="status">正在加载海报设置…</p>
    <button v-else class="admin-secondary" type="button" @click="load">重新加载</button>
    <p v-if="result" :class="result.ok?'admin-notice':'admin-error'" :role="result.ok?'status':'alert'">{{result.message}}</p>
    <img v-if="result?.preview" class="poster-test-preview" :src="result.preview" alt="使用当前提示词生成的示例海报">
  </form>
</template>

<style scoped>
.poster-config fieldset{margin:0;padding:0;border:0;min-width:0}
.poster-config textarea{resize:vertical}
.poster-preview-template{max-width:280px;margin:12px 0}
.poster-test-preview{display:block;width:min(100%,320px);height:auto;border-radius:8px}
</style>
