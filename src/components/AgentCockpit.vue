<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Settings2, RotateCcw, LoaderCircle, PanelsTopLeft, PlugZap } from 'lucide-vue-next'
import AgentKey from './AgentKey.vue'
import SalesDesk from './SalesDesk.vue'
import PosterDesk from './PosterDesk.vue'
import DailyDesk from './DailyDesk.vue'
import PlanningDesk from './PlanningDesk.vue'
import type { Agent } from '../data/agents'
import { api } from '../data/wedding'

type Config={version:string;endpoint:string;model:string;prompt:string;hasKey:boolean}
const props=defineProps<{agent:Agent;number:string;configured:boolean}>()
const emit=defineEmits<{sessionExpired:[];configured:[value:boolean]}>()
const slug=props.agent.slug, endpoint='admin/agents/'+slug
const poster=slug==='poster-designer'
const desk=poster?PosterDesk:slug==='sales-advisor'?SalesDesk:slug==='daily-publisher'?DailyDesk:PlanningDesk
const config=ref<Config>(), saved=ref<Config>()
const online=computed(()=>!!(saved.value?.hasKey && saved.value.endpoint && saved.value.model && saved.value.prompt))
const key=ref(''),clearKey=ref(false),settings=ref(false),busy=ref(false),error=ref(''),status=ref(''),session=ref(0)
async function sync(save=false){
  busy.value=true;error.value='';status.value=''
  try{
    const result=await api<Config>(endpoint,save?{...config.value,key:key.value,clearKey:clearKey.value}:undefined)
    saved.value=result;config.value={...result}
    key.value='';clearKey.value=false
    emit('configured',online.value)
    if(save) status.value=online.value?'已保存。返回工作台后，新任务会使用这份配置。':'提示词已保存。补全接口、模型和密钥后可在线生成。'
  }catch(e){
    error.value=(e as Error).message
    if(error.value==='请先登录管理后台') emit('sessionExpired')
  }finally{busy.value=false}
}
onMounted(()=>sync())
function restart(){
  if(window.confirm('要清空当前工作台的内容，重新开始吗？')) session.value++
}
</script>
<template>
  <section class="motor-cab motor-width desk-cab" :class="'finish-'+slug">
    <aside class="motor-side">
      <div class="motor-meta"><span>KEY &nbsp;/&nbsp; {{number}}</span><span><i :class="{ready:online}"/>{{online?'API 已配置':'待接入 API'}}</span></div>
      <AgentKey :agent="agent" aria-hidden="true"/>
      <div class="motor-bio">
        <div class="motor-kicker">{{agent.category}}</div>
        <h1 id="cockpit-title" tabindex="-1">{{agent.name}}</h1>
        <p>{{agent.intro}}</p>
        <div class="motor-skills"><span v-for="skill in agent.skills" :key="skill">{{skill}}</span></div>
      </div>
    </aside>
    <div class="motor-console">
      <div class="motor-tabs">
        <button :aria-pressed="!settings" @click="settings=false"><PanelsTopLeft :size="17"/>工作台</button>
        <button :aria-pressed="settings" @click="settings=true"><Settings2 :size="17"/>智能体配置</button>
        <button v-if="!settings" aria-label="重新开始" @click="restart"><RotateCcw :size="15"/><span>重新开始</span></button>
      </div>
      <div v-if="!saved" class="motor-loading" role="status">
        <template v-if="busy">正在加载工作台…</template>
        <template v-else>{{error}} <button @click="sync()">重试</button></template>
      </div>
      <template v-else>
        <div v-show="!settings" class="desk">
          <div class="desk-mode">
            <span v-if="online">在线模式 · {{saved.model}} · 提交内容将发送至已配置的服务商</span>
            <span v-else>本地预览 · {{poster?'可选模板和校对信息，接入后可出图':'示例仅供体验流程，未调用 AI'}}</span>
            <button @click="settings=true"><PlugZap :size="15"/>{{online?'查看配置':'接入 API'}}</button>
          </div>
          <component :is="desk" :key="session+'-'+saved.version" :slug="slug" :online="online" :version="saved.version"/>
        </div>
        <div v-if="settings && config" class="motor-settings">
          <h2>{{agent.name}} · 专属配置</h2>
          <p>{{poster?'填写兼容 Images API 的基础地址。照片定制需要支持图片编辑。':slug==='sales-advisor'?'请选择能看图、支持 JSON 输出的对话模型。':'请选择支持 JSON 输出的对话模型。'}} 修改配置会重置当前工作台，请先复制需要保留的结果。</p>
          <form @submit.prevent="sync(true)" @input="status='';error=''">
            <fieldset :disabled="busy">
              <label>API {{poster?'基础':'接口'}}地址<input v-model.trim="config.endpoint" type="url" maxlength="500" placeholder="https://api.openai.com/v1"></label>
              <div>
                <label>模型名称<input v-model.trim="config.model" maxlength="150" :placeholder="poster?'图像模型 ID':'对话模型 ID'"></label>
                <label>API 密钥<input v-model.trim="key" type="password" autocomplete="new-password" maxlength="512"
                  @input="clearKey=false" :placeholder="config.hasKey?'已保存，留空保留':'输入服务商提供的密钥'"></label>
              </div>
              <label v-if="config.hasKey" class="admin-checkbox"><input v-model="clearKey" type="checkbox" :disabled="!!key">清除已保存密钥</label>
              <label>系统提示词 · {{config.prompt.length.toLocaleString()}} 字符<textarea v-model="config.prompt" required maxlength="32000" rows="12"/></label>
            </fieldset>
            <p v-if="error" class="admin-error" role="alert">{{error}}</p>
            <p v-if="status" class="admin-notice" role="status">{{status}}</p>
            <button class="motor-primary" :disabled="busy"><LoaderCircle v-if="busy" class="desk-spin" :size="16"/>保存配置</button>
          </form>
        </div>
      </template>
    </div>
  </section>
</template>
