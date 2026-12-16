<script lang="ts">
export type BriefTarget='pending'|'catalog'
export type Brief = {
  summary:string
  vehicles:{id:string;name:string;role:string;interested:number;quotes:number;leads:number}[]
  actions:{id:string;title:string;evidence:string;advice:string;target?:BriefTarget}[]
}
</script>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowRight, Sparkles } from 'lucide-vue-next'
import { api } from '../data/wedding'

type Analysis = {action:string;detail:string}
const props=defineProps<{
  brief:Brief; range:string; startDay:string; endDay:string; configured:boolean; busy:boolean
}>()
const emit=defineEmits<{action:[target:BriefTarget]}>()
const freshBrief=ref<Brief>()
const analysis=ref<Analysis>()
const message=ref('')
const generating=ref(false)
const brief=computed(()=>freshBrief.value ?? props.brief)
const hasData=computed(()=>brief.value.vehicles.length>0 || brief.value.actions.some(action=>action.id!=='collect'))
const actions=computed(()=>{
  const priority=analysis.value?.action
  const first=brief.value.actions.find(action=>action.id===priority)
  return first?[first,...brief.value.actions.filter(action=>action!==first)]:brief.value.actions
})

async function generate(){
  if(generating.value || props.busy) return
  generating.value=true
  message.value=''
  try{
    const result=await api<{analysis:Analysis|null;brief?:Brief;startDay?:string;endDay?:string;message?:string}>(
      'admin/operations-brief',{range:props.range}
    )
    if(result.brief && result.startDay===props.startDay && result.endDay===props.endDay){
      freshBrief.value=result.brief
      analysis.value=result.analysis ?? undefined
      message.value=result.message || ''
    }else{
      analysis.value=undefined
      message.value=result.message || '统计日期已变化，请刷新数据后重新分析。'
    }
  }catch(error){
    message.value=(error as Error).message
  }finally{generating.value=false}
}
</script>

<template>
  <section class="ops-card ops-brief" aria-labelledby="operations-brief-title">
    <header class="ops-card-head ops-brief-head">
      <div>
        <h3 id="operations-brief-title"><Sparkles :size="20" aria-hidden="true"/> AI 经营简报</h3>
        <p>{{startDay===endDay?endDay:startDay+' — '+endDay}} · {{analysis?'AI 已分析':'数据规则简报'}}</p>
      </div>
      <button v-if="configured && hasData" type="button" class="admin-secondary" :disabled="busy || generating" @click="generate">
        {{generating?'正在分析…':analysis?'重新分析':'生成 AI 分析'}}
      </button>
    </header>
    <p v-if="message" class="ops-brief-message" role="status">{{message}}</p>
    <p class="ops-brief-summary">{{brief.summary}}</p>
    <div class="ops-brief-layout" :class="{'ops-brief-with-vehicles':brief.vehicles.length>0}">
      <ol class="ops-brief-actions" aria-label="建议行动">
        <li v-for="(action,index) in actions" :key="action.id">
          <span v-if="index===0 && action.id!=='collect'" class="ops-brief-focus">{{analysis?'AI 推荐优先处理':'建议优先处理'}}</span>
          <h4>{{action.title}}</h4>
          <p>{{action.evidence}}</p>
          <p class="ops-brief-advice">{{action.advice}}</p>
          <p v-if="action.id===analysis?.action" class="ops-brief-ai">{{analysis.detail}}</p>
          <button v-if="action.target" type="button" class="ops-text-button" @click="emit('action',action.target)">
            {{action.target==='pending'?'查看待跟进':'打开车型目录'}}<ArrowRight :size="15" aria-hidden="true"/>
          </button>
        </li>
      </ol>
      <div v-if="brief.vehicles.length" class="ops-brief-signals">
        <h4>车型数据</h4>
        <div class="admin-table-scroll">
          <table aria-label="本期重点车型数据">
            <thead><tr><th scope="col">车型</th><th scope="col">关注</th><th scope="col">报价</th><th scope="col">留资</th></tr></thead>
            <tbody>
              <tr v-for="vehicle in brief.vehicles" :key="vehicle.id">
                <th scope="row">{{vehicle.name}}<small>{{vehicle.role}}</small></th>
                <td>{{vehicle.interested}}</td><td>{{vehicle.quotes}}</td><td>{{vehicle.leads}}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="ops-hint">关注从功能上线起统计，按点开车型大图或选中车型的浏览器去重。报价和留资按关联方案计数。</p>
      </div>
    </div>
    <p v-if="!configured" class="ops-hint ops-brief-model">启用「诊断顾问设置」中的模型后，可生成 AI 分析。</p>
  </section>
</template>
