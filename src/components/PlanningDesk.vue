<script setup lang="ts">
import {computed,ref} from 'vue'
import {ArrowRight,ChevronLeft,LoaderCircle,Check,RotateCw} from 'lucide-vue-next'
import {useWork,type Card,type Work} from '../data/agentWork'
import {planSpecs,samplePlan} from '../data/deskPlans'
import DeskOutput from './DeskOutput.vue'
const props=defineProps<Work>()
const {busy,error,generate}=useWork(props)
const plan=planSpecs[props.slug as keyof typeof planSpecs]
const video=props.slug==='video-director'
const options:Record<number,string[]>=video?{2:['犀利','共情','励志','故事化'],3:['30 秒','60 秒','90 秒'],4:['吸引流量','提升信任','促进成交']}:props.slug==='topic-generator'?{4:['吸引关注','提升信任','带动成交']}:{}
const values=ref(plan.labels.map((_,i)=>options[i]?.[0]||''))
const history=ref<Card[][]>([]),note=ref(''),choice=ref(-1),filter=ref('全部'),finished=ref(false)
const n=computed(()=>history.value.length)
const current=computed(()=>plan.actions[n.value-1])
const canChoose=computed(()=>['profiles','scripts'].includes(current.value))
const cards=computed(()=>history.value.at(-1)??[])
const tags=computed(()=>['全部',...new Set(cards.value.map(c=>c.tag||'其他'))])
const visible=computed(()=>filter.value==='全部'?cards.value:cards.value.filter(c=>(c.tag||'其他')===filter.value))
async function next(redo=false){
  const previous=redo?history.value.slice(0,-1):history.value
  const action=plan.actions[previous.length]
  const inputs=Object.fromEntries(plan.labels.map((q,i)=>[q,values.value[i]]))
  const response=await generate(action,{输入:inputs,已确认步骤:previous,当前稿:redo?cards.value:undefined,
    偏好:choice.value<0?'未指定':'ABC'[choice.value],修改意见:note.value},()=>samplePlan(action,values.value,previous,choice.value))
  if(!response)return
  history.value=[...previous,response];note.value='';filter.value='全部'
  if(canChoose.value)choice.value=-1
}
function back(){
  history.value.pop();error.value='';filter.value='全部';note.value=''
  if(n.value<2 && !canChoose.value)choice.value=-1
}
</script>
<template>
  <fieldset :disabled="busy">
    <div class="desk-steps"><span v-for="(s,i) in plan.steps" :key="s" :class="{active:i<=n}">{{i+1}} · {{s}}</span></div>
    <form v-if="!n" @submit.prevent="next()">
      <h2>{{plan.title}}</h2><p>{{plan.hint}}</p>
      <button type="button" class="desk-example" @click="values=[...plan.examples]">填入车队示例 ↗</button>
      <div class="desk-fields">
        <template v-for="(title,i) in plan.labels" :key="title">
          <div v-if="options[i]" class="desk-wide">
            <h3>{{title}}</h3><div class="desk-pills">
              <button v-for="option in options[i]" :key="option" type="button" :aria-pressed="values[i]===option" @click="values[i]=option">{{option}}</button>
            </div>
          </div>
          <label v-else :class="{'desk-wide':!i||video}">
            {{title}}
            <textarea v-if="!i" v-model.trim="values[i]" required maxlength="4000" rows="3" :placeholder="plan.examples[i]"/>
            <input v-else v-model.trim="values[i]" required maxlength="350" :placeholder="plan.examples[i]">
          </label>
        </template>
      </div>
      <button class="motor-primary" :disabled="values.some(v=>!v.trim())">确认资料，{{online?'生成':'预览'}}{{plan.steps[0]}} <ArrowRight :size="17"/></button>
    </form>
    <template v-else>
      <details v-if="finished"><summary>查看已确认的内容</summary>
        <DeskOutput v-for="(list,i) in history.slice(0,-1)" :key="i" :title="plan.steps[i]" :cards="list" :online="online"/>
      </details>
      <div v-if="current==='topics'" class="desk-pills">
        <button v-for="tag in tags" :key="tag" :aria-pressed="filter===tag" @click="filter=tag">{{tag}}</button>
      </div>
      <DeskOutput :key="current" :title="plan.steps[n-1]+(finished?' · 已确认':'')" :cards="visible" :online="online" :letters="canChoose||current==='review'"/>
      <template v-if="!finished">
        <div v-if="canChoose" class="desk-pills">
          <button v-for="(_,i) in cards" :key="i" :aria-pressed="choice===i" @click="choice=choice===i?-1:i">偏好方案 {{'ABC'[i]}}</button>
        </div>
        <template v-if="online">
          <label>有需要调整的地方吗？<textarea v-model.trim="note" rows="2" maxlength="2000" placeholder="补充修改意见，或直接确认下一步…"/></label>
          <button v-if="note" class="motor-primary" @click="next(true)"><RotateCw :size="16"/>按意见重写这一步</button>
        </template>
        <button v-if="!note && n<plan.steps.length" class="motor-primary" @click="next()">确认，查看{{plan.steps[n]}} <ArrowRight :size="16"/></button>
        <button v-if="!note && n===plan.steps.length" class="motor-primary" @click="finished=true"><Check :size="17"/>确认最终方案</button>
      </template>
      <button class="desk-back" @click="finished?finished=false:back()"><ChevronLeft :size="16"/>返回修改</button>
    </template>
  </fieldset>
  <p v-if="busy" class="desk-wait" role="status"><LoaderCircle class="desk-spin" :size="17"/>正在创作，请稍候…</p>
  <p v-if="error" class="admin-error" role="alert">{{error}}</p>
</template>
