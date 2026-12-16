<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, ArrowRight, ArrowUpRight, Gauge, KeyRound, Pause, Play, X } from 'lucide-vue-next'
import AgentKey from './AgentKey.vue'
import AgentCockpit from './AgentCockpit.vue'
import { agents, categories, categoryIcons, type Agent } from '../data/agents'
import { api } from '../data/wedding'

type Entry = {slug:string;name:string;configured:boolean}
const emit=defineEmits<{sessionExpired:[];exit:[]}>()
const route=useRoute(), router=useRouter()
const catalog=ref<Entry[]>([])
const loading=ref(true), galleryError=ref('')
const dialog=ref<HTMLDialogElement>()
const preview=ref<Agent>()
const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
const paused=ref(reduced.matches)
function motionChange(){ paused.value=reduced.matches }
const collection=computed(()=>agents.flatMap((agent,i)=>{
  const entry=catalog.value.find(item=>item.slug===agent.slug)
  return entry?[{agent,entry,no:String(i+1).padStart(2,'0')}]:[]
}))
const current=computed(()=>collection.value.find(item=>item.agent.slug===route.query.agent))
const category=computed(()=>categories.find(item=>item===route.query.category)??categories[0])
const visible=computed(()=>collection.value.filter(({agent})=>category.value===categories[0]||agent.category===category.value))
const listing=(filter:string)=>({tab:'agents',category:filter===categories[0]?undefined:filter})
const filter=(value:string)=>router.replace({query:listing(value)})
async function load(){
  loading.value=true;galleryError.value=''
  try{
    catalog.value=(await api<{agents:Entry[]}>('admin/agents')).agents
  }catch(reason){
    galleryError.value=(reason as Error).message
    if(galleryError.value==='请先登录管理后台') emit('sessionExpired')
  }finally{loading.value=false}
}
onMounted(()=>{
  reduced.addEventListener('change',motionChange)
  void load()
})
onUnmounted(()=>reduced.removeEventListener('change',motionChange))

async function show(agent:Agent){
  preview.value=agent
  await nextTick()
  dialog.value?.showModal()
}
let cameFromGallery=false
function enter(agent:Agent){
  dialog.value?.close()
  cameFromGallery=true
  void router.push({query:{...listing(category.value),agent:agent.slug}})
}
function back(){
  if(cameFromGallery) router.back()
  else void router.replace({query:listing(category.value)})
}
watch(current,async (item,previous)=>{
  if(item) {
    window.scrollTo(0,0)
    await nextTick()
    document.getElementById('cockpit-title')?.focus({preventScroll:true})
  } else if(previous){
    const restore=cameFromGallery
    cameFromGallery=false
    await nextTick()
    const card=document.getElementById('key-'+previous.agent.slug)
    card?.focus({preventScroll:true})
    if(!restore) card?.scrollIntoView({block:'nearest'})
  }
})
</script>

<template>
  <div class="motor" :class="{'motion-off':paused,'at-wheel':current}">
    <nav class="motor-nav motor-width" aria-label="AI 超市导航">
      <button @click="current?back():emit('exit')"><ArrowLeft :size="17"/>{{current?'返回 AI 超市':'返回管理后台'}}</button>
      <span class="motor-brand"><Gauge :size="20"/> 喜元素 001 <i/> AI 超市</span>
      <button :aria-pressed="paused" @click="paused=!paused">
        <component :is="paused?Play:Pause" :size="14"/>{{paused?'开启动效':'暂停动效'}}
      </button>
    </nav>
    <AgentCockpit v-if="current" :key="current.agent.slug" :agent="current.agent" :number="current.no"
      :configured="current.entry.configured" @configured="current.entry.configured=$event" @session-expired="emit('sessionExpired')"/>
    <template v-else>
      <header class="motor-hero">
        <div class="motor-width">
          <div class="motor-kicker">QIN'AN &nbsp; / &nbsp; AI COCKPIT</div>
          <h1>车队 <em>AI</em> 驾驶舱</h1>
          <p>选一把车钥匙，启动你的智能军师。<br>从获客到签单，为你的车队保驾护航。</p>
        </div>
      </header>
      <section class="motor-width motor-hall" aria-label="车钥匙展厅">
        <div class="motor-bar">
          <div role="group" aria-label="智能体分类">
            <button v-for="name in categories" :key="name" :aria-pressed="category===name" @click="filter(name)">
              <component :is="categoryIcons[name]" :size="16"/>{{name}}
            </button>
          </div>
          <span role="status"><KeyRound :size="15"/> {{String(visible.length).padStart(2,'0')}} 把钥匙</span>
        </div>
        <p v-if="loading" role="status" class="motor-loading">正在读取车钥匙…</p>
        <div v-else-if="galleryError" class="admin-error" role="alert">{{galleryError}} <button @click="load">重新加载</button></div>
        <div v-else :key="category" class="motor-grid">
          <article v-for="({agent,entry,no},index) in visible" :key="agent.slug" class="motor-tile"
                   :class="'finish-'+agent.slug" :style="{'--order':index}">
            <div class="motor-meta"><span>KEY &nbsp;/&nbsp; {{no}}</span><span><i :class="{ready:entry.configured}"/>{{entry.configured?'API 已配置':'待接入 API'}}</span></div>
            <AgentKey :agent="agent" aria-hidden="true"/>
            <div class="motor-caption">
              <span>{{agent.category}}</span>
              <h2><button :id="'key-'+agent.slug" aria-haspopup="dialog" @click="show(agent)">
                {{agent.name}}<span><ArrowUpRight :size="18"/></span>
              </button></h2>
            </div>
          </article>
        </div>
      </section>
      <dialog ref="dialog" class="motor-profile" :class="preview?'finish-'+preview.slug:''" aria-labelledby="profile-name"
              @close="preview=undefined" @click.self="dialog?.close()">
        <div v-if="preview" class="motor-profile-body">
          <button class="motor-close" aria-label="关闭介绍" autofocus @click="dialog?.close()"><X :size="19"/></button>
          <div class="motor-art">
            <AgentKey :agent="preview" aria-hidden="true"/>
            <span>{{preview.en}}</span>
          </div>
          <div class="motor-info">
            <div class="motor-kicker">{{preview.category}}</div>
            <h2 id="profile-name">{{preview.name}}</h2>
            <p>{{preview.intro}}</p>
            <h3>使用场景</h3>
            <ul><li v-for="task in preview.tasks" :key="task">{{task}}</li></ul>
            <button class="motor-primary" @click="enter(preview)">进入驾驶舱 <ArrowRight :size="18"/></button>
          </div>
        </div>
      </dialog>
    </template>
  </div>
</template>
